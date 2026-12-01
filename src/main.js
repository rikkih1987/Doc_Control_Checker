import { createOcr, extractPage, openPdf, previewViewport, readPageEvidence, renderPreview } from './extraction.js';
import { captureFields, checkRegister, defaultRules, fields, ocrSuggestion, parseRules, valueOf } from './checks.js';
import { download, matchTemplate, parseTemplate, storageKey, workspaceKey } from './templates.js';
import { exportRegister, importBaseline, parseSession, saveSession } from './register-files.js';

const ui = Object.fromEntries([...document.querySelectorAll('[id]')].map(element => [element.id, element]));
const resultsPanel = document.querySelector('.results');
const setupPanel = document.querySelector('.setup');

const newTemplate = () => ({ version: 2, name: 'HDR title block', boxes: {}, size: null, anchor: '', historyOrder: 'top' });
let template = newTemplate();
let templates = [];
let rules = parseRules(defaultRules);
let baseline = null;
let missing = [];
let inputs = [];
const documents = new Map();
let activeDocument;
let pageNumber = 1;
let zoom = 1;
let activeField = fields[0].id;
let selectedResult;
let drawing;
let previewRevision = 0;
let previewTask;
let previewPage;
let previewTimer;
let results = [];
let busy = false;
let step = 'files';
let filter = 'all';
let selectedRow;
let columnDraft = [];

function message(text) {
  ui.status.textContent = text;
}

function button(label, onClick, attributes = {}) {
  const control = document.createElement('button');
  control.type = 'button';
  control.textContent = label;
  for (const [key, value] of Object.entries(attributes)) control.setAttribute(key, value);
  control.addEventListener('click', onClick);
  return control;
}

function updateControls() {
  const mapped = Object.keys(template.boxes).length > 0;
  for (const control of document.querySelectorAll('.setup input, .setup select, .setup button, .workflow input, .workflow button')) {
    if (control.closest('#fields, #documents, #column-settings')) continue;
    control.disabled = busy;
  }
  ui['save-template'].disabled = ui['export-template'].disabled = busy || !mapped;
  ui['delete-template'].disabled = busy || !templates.some(item => item.name === ui['saved-templates'].value);
  ui['use-sheet-size'].disabled = busy || !activeDocument;
  ui['clear-sheet-size'].disabled = busy || !template.size;
  ui.scan.disabled = busy || !(mapped || templates.length) || !documents.size || pendingSheets() === 0;
  const reviewing = step === 'review' || step === 'sheet';
  const adjacent = offset => results.some(row => row.input === selectedRow?.input && row.number === pageNumber + offset);
  ui.prev.disabled = busy || (reviewing ? !adjacent(-1) : pageNumber <= 1 || !activeDocument);
  ui.next.disabled = busy || (reviewing ? !adjacent(1) : !activeDocument || pageNumber >= activeDocument.pdf.numPages);
  ui['zoom-out'].disabled = busy || !activeDocument || zoom <= 1;
  ui['zoom-in'].disabled = busy || !activeDocument || zoom >= 3;
  ui['save-session'].disabled = busy || (!inputs.length && !templates.length);
  ui['export-csv'].disabled = ui['export-excel'].disabled = busy || !results.length;
  ui['previous-register'].disabled = ui['clear-baseline'].disabled = busy;
  [...ui['column-settings'].children].forEach((row, index, columns) => {
    const [up, down] = row.querySelectorAll('button');
    row.querySelector('input').disabled = busy;
    up.disabled = busy || index === 0;
    down.disabled = busy || index === columns.length - 1;
  });
  ui.regions.classList.toggle('editing', Boolean(step === 'template' && activeField && !busy));
}

function drawSetup() {
  ui.documents.replaceChildren(...inputs.map(input => {
    const item = document.createElement('li');
    const entry = documents.get(input.key);
    const open = button(input.name + (entry ? '' : ' · Reconnect PDF'), () => {
      if (entry) void showPage(entry, 1);
      else ui.files.click();
    }, { 'aria-pressed': entry === activeDocument && !!entry });
    const remove = button('×', () => void removeDocument(input), { 'aria-label': `Remove ${input.name}` });
    open.disabled = remove.disabled = busy;
    item.append(open, remove);
    return item;
  }));
  ui.fields.replaceChildren(...captureFields.map(({ id, label }) => {
    const row = document.createElement('div');
    row.className = 'field';
    const select = button(template.boxes[id] ? `${label} ✓` : label, () => {
      activeField = id;
      drawSetup();
      drawRegions();
    }, { 'aria-pressed': id === activeField });
    const clear = button('×', () => {
      delete template.boxes[id];
      drawing = undefined;
      drawSetup();
      drawRegions();
    }, { 'aria-label': `Clear ${label} capture box` });
    select.disabled = busy;
    clear.disabled = busy || !template.boxes[id];
    row.append(select, clear);
    return row;
  }));
  ui['template-size'].textContent = template.size
    ? `Match size · ${Math.round(template.size.width * 25.4 / 72)} × ${Math.round(template.size.height * 25.4 / 72)} mm`
    : 'Match any sheet size';
  updateControls();
}

function focusRegion() {
  const region = ui.regions.querySelector('.active');
  if (!region || ui.sheet.hidden) return;
  const target = region.getBoundingClientRect();
  const frame = ui.preview.getBoundingClientRect();
  if (target.top < frame.top || target.bottom > frame.bottom) {
    ui.preview.scrollTop += target.top - frame.top - (frame.height - target.height) / 2;
  }
  if (target.left < frame.left || target.right > frame.right) {
    ui.preview.scrollLeft += target.left - frame.left - (frame.width - target.width) / 2;
  }
}

function drawRegions() {
  ui.regions.replaceChildren();
  const boxes = selectedResult ? selectedResult.row.template?.boxes ?? {} : template.boxes;
  for (const { id, label } of captureFields) {
    const box = drawing?.id === id ? drawing.box : boxes[id];
    if (!box) continue;
    const region = document.createElement('div');
    region.className = id === (selectedResult?.field ?? activeField) ? 'region active' : 'region';
    region.title = label;
    for (const [property, value] of Object.entries({
      left: box.x, top: box.y, width: box.width, height: box.height,
    })) region.style[property] = `${value * 100}%`;
    ui.regions.append(region);
  }
}

function resizeSheet() {
  ui.sheet.style.setProperty('--sheet-width', `${zoom * 100}%`);
  updateControls();
  schedulePreview();
}

function schedulePreview() {
  clearTimeout(previewTimer);
  if (previewPage) previewTimer = setTimeout(() => void refreshPreview(), 90);
}

new ResizeObserver(schedulePreview).observe(ui.preview);
window.addEventListener('resize', schedulePreview);

async function refreshPreview() {
  const page = previewPage;
  if (!page) return;

  const frameStyle = getComputedStyle(ui.preview);
  const contentWidth = ui.preview.clientWidth - parseFloat(frameStyle.paddingLeft) - parseFloat(frameStyle.paddingRight);
  const displayWidth = ui.sheet.hidden ? contentWidth * zoom : ui.sheet.getBoundingClientRect().width;
  const viewport = previewViewport(page, Math.max(1, displayWidth), window.devicePixelRatio);
  const width = Math.max(1, Math.floor(viewport.width));
  const height = Math.max(1, Math.floor(viewport.height));
  const currentCanvas = ui['page-canvas'];

  if (previewTask?.width === width && previewTask.height === height) return;
  previewTask?.render.cancel();
  previewTask = undefined;
  if (!ui.sheet.hidden && currentCanvas.width === width && currentCanvas.height === height) return;

  const canvas = document.createElement('canvas');
  canvas.id = currentCanvas.id;
  const request = { width, height };
  try {
    request.render = renderPreview(page, canvas, viewport);
    previewTask = request;
    await request.render.promise;
    if (previewTask !== request) return;

    const firstPaint = ui.sheet.hidden;
    currentCanvas.replaceWith(canvas);
    currentCanvas.width = currentCanvas.height = 0;
    ui['page-canvas'] = canvas;
    ui.sheet.hidden = false;
    ui['preview-empty'].hidden = true;
    if (firstPaint) {
      drawRegions();
      if (selectedResult?.field) focusRegion();
    }
  } catch {
    if (previewPage === page && ui.sheet.hidden && (!previewTask || previewTask === request)) {
      ui['preview-empty'].textContent = 'This sheet could not be rendered.';
    }
  } finally {
    if (previewTask === request) previewTask = undefined;
    if (ui['page-canvas'] !== canvas) canvas.width = canvas.height = 0;
  }
}

async function showPage(entry, number, result) {
  const revision = ++previewRevision;
  clearTimeout(previewTimer);
  previewTask?.render.cancel();
  previewTask = undefined;
  previewPage = undefined;
  drawing = undefined;
  activeDocument = entry;
  pageNumber = number;
  selectedResult = result;
  ui.sheet.hidden = true;
  ui['page-canvas'].width = ui['page-canvas'].height = 0;
  ui['preview-empty'].hidden = false;
  ui['preview-empty'].textContent = entry ? 'Rendering sheet…' : result ? 'Reconnect this PDF from Add PDFs to preview it.' : 'Open a PDF to preview its sheets.';
  ui['preview-name'].textContent = entry?.file.name ?? result?.row.input.name ?? '';
  ui['page-number'].textContent = entry ? `${number} / ${entry.pdf.numPages}` : '';
  drawSetup();
  resizeSheet();
  if (!entry) return;
  try {
    const page = await entry.pdf.getPage(number);
    if (revision !== previewRevision) return;
    previewPage = page;
    await refreshPreview();
  } catch {
    if (revision === previewRevision) ui['preview-empty'].textContent = 'This sheet could not be rendered.';
  }
}

async function addFiles(files) {
  if (busy || !files.length) return;
  busy = true;
  drawSetup();
  const failures = [];
  let connected = 0;
  try {
    for (const file of files) {
      if (!/\.pdf$/i.test(file.name)) {
        failures.push(`${file.name} is not a PDF.`);
        continue;
      }
      message(`Opening ${file.name}…`);
      try {
        const { pdf, hash } = await openPdf(file);
        const matches = inputs.filter(input => input.hash === hash && input.pages === pdf.numPages && !documents.has(input.key));
        const exact = matches.find(input => input.name === file.name);
        const input = exact ?? (matches.length === 1 ? matches[0] : null);
        if (!input && inputs.some(candidate => candidate.hash === hash && candidate.name === file.name)) {
          await pdf.destroy();
          continue;
        }
        const reference = input ?? { key: JSON.stringify([hash, file.name]), name: file.name, hash, pages: pdf.numPages };
        if (!input) inputs.push(reference);
        documents.set(reference.key, { input: reference, file, pdf });
        connected++;
      } catch (error) {
        failures.push(`${file.name} ${error.name === 'PasswordException' ? 'requires a password' : 'could not be opened'}.`);
      }
    }
  } finally {
    busy = false;
    if (!activeDocument && documents.size) void showPage(documents.values().next().value, 1);
    refresh();
    message([`${connected} PDF${connected === 1 ? '' : 's'} connected.`, ...failures].join(' '));
  }
}

async function removeDocument(input) {
  if (results.some(row => row.input === input) &&
      !window.confirm(`Remove ${input.name} and its register rows?`)) return;
  const entry = documents.get(input.key);
  inputs = inputs.filter(candidate => candidate !== input);
  documents.delete(input.key);
  results = results.filter(row => row.input !== input);
  if (selectedRow?.input === input) selectedRow = undefined;
  if (activeDocument === entry) void showPage(documents.values().next().value, 1);
  refresh();
  if (entry) await entry.pdf.destroy().catch(() => {});
}

function position(event) {
  const bounds = ui.regions.getBoundingClientRect();
  const clamp = value => Math.max(0, Math.min(1, value));
  return { x: clamp((event.clientX - bounds.left) / bounds.width),
    y: clamp((event.clientY - bounds.top) / bounds.height) };
}

ui.regions.addEventListener('pointerdown', event => {
  if (event.button !== 0 || !event.isPrimary || !activeField || busy || step !== 'template') return;
  ui.regions.setPointerCapture(event.pointerId);
  const start = position(event);
  drawing = { id: activeField, pointerId: event.pointerId, start, box: { ...start, width: 0, height: 0 } };
  drawRegions();
});

function moveBox(event) {
  if (!drawing || event.pointerId !== drawing.pointerId) return;
  const end = position(event);
  drawing.box = {
    x: Math.min(drawing.start.x, end.x),
    y: Math.min(drawing.start.y, end.y),
    width: Math.abs(drawing.start.x - end.x),
    height: Math.abs(drawing.start.y - end.y),
  };
  drawRegions();
}

ui.regions.addEventListener('pointermove', moveBox);
ui.regions.addEventListener('pointerup', event => {
  if (!drawing || event.pointerId !== drawing.pointerId) return;
  moveBox(event);
  if (drawing.box.width >= 0.001 && drawing.box.height >= 0.001) {
    template.boxes[drawing.id] = drawing.box;
    message(`Mapped ${captureFields.find(field => field.id === drawing.id).label.toLowerCase()}.`);
  }
  drawing = undefined;
  drawSetup();
  drawRegions();
});
ui.regions.addEventListener('pointercancel', () => {
  drawing = undefined;
  drawRegions();
});

function currentTemplate() {
  return parseTemplate({
    ...template, name: ui['template-name'].value, anchor: ui['template-anchor'].value,
    historyOrder: ui['history-order'].value,
  });
}

function updateTemplateList() {
  const selected = templates.find(item => item.name === template.name)?.name ?? '';
  ui['saved-templates'].replaceChildren(
    new Option('Choose a saved layout', ''),
    ...templates.map(item => new Option(item.name, item.name)),
  );
  ui['saved-templates'].value = selected;
}

function loadTemplate(loaded) {
  template = structuredClone(loaded);
  ui['template-name'].value = loaded.name;
  ui['template-anchor'].value = loaded.anchor;
  ui['history-order'].value = loaded.historyOrder;
  updateTemplateList();
  drawSetup();
  drawRegions();
}

function storeSettings() {
  try {
    localStorage.setItem(workspaceKey, JSON.stringify({ templates, rules }));
    return true;
  } catch {
    return false;
  }
}

function rememberTemplate(saved) {
  const index = templates.findIndex(item => item.name === saved.name);
  if (index >= 0) templates[index] = saved;
  else templates.push(saved);
  loadTemplate(saved);
  return storeSettings();
}

ui['saved-templates'].addEventListener('change', event => {
  const saved = templates.find(item => item.name === event.target.value);
  if (saved) loadTemplate(saved);
});
ui['new-template'].addEventListener('click', () => loadTemplate(newTemplate()));
ui['delete-template'].addEventListener('click', () => {
  const name = ui['saved-templates'].value;
  if (!name || !window.confirm(`Remove the saved template “${name}”?`)) return;
  templates = templates.filter(item => item.name !== name);
  loadTemplate(newTemplate());
  storeSettings();
});
ui['use-sheet-size'].addEventListener('click', async () => {
  const entry = activeDocument;
  const number = pageNumber;
  const editing = template;
  try {
    const page = await entry.pdf.getPage(number);
    if (editing !== template || entry !== activeDocument || number !== pageNumber) return;
    const { width, height } = page.getViewport({ scale: 1 });
    template.size = { width, height };
    drawSetup();
  } catch {
    message('Could not read the preview sheet dimensions.');
  }
});
ui['clear-sheet-size'].addEventListener('click', () => { template.size = null; drawSetup(); });
ui['save-template'].addEventListener('click', () => {
  try {
    const saved = currentTemplate();
    const persistent = rememberTemplate(saved);
    message(persistent ? `Saved “${saved.name}”.` : 'Template is available for this session. Export its JSON to keep it.');
  } catch (error) { message(error.message); }
});
ui['export-template'].addEventListener('click', () => {
  try { download('title-block-template.json', JSON.stringify(currentTemplate(), null, 2), 'application/json'); }
  catch (error) { message(error.message); }
});

function onFile(id, handler) {
  ui[id].addEventListener('change', async event => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file || busy) return;
    try { await handler(file); }
    catch (error) { message(error.message); }
  });
}

onFile('import-template', async file => {
  const parsed = parseTemplate(JSON.parse(await file.text()));
  if (busy) return;
  if (templates.some(item => item.name === parsed.name) &&
      !window.confirm(`Replace saved template “${parsed.name}” with the imported version?`)) return;
  rememberTemplate(parsed);
  message(`Loaded “${parsed.name}”.`);
});
ui.files.addEventListener('change', event => {
  const files = [...event.target.files];
  event.target.value = '';
  void addFiles(files);
});
for (const type of ['dragover', 'dragleave', 'drop']) {
  ui['drop-zone'].addEventListener(type, event => {
    event.preventDefault();
    ui['drop-zone'].classList.toggle('dragging', type === 'dragover' && !busy);
    if (type === 'drop') void addFiles([...event.dataTransfer.files]);
  });
}

function navigatePage(offset) {
  if (step === 'sheet' || step === 'review') {
    const next = results.find(row => row.input === selectedRow?.input && row.number === pageNumber + offset);
    if (next) pickRow(next);
  } else if (activeDocument) {
    void showPage(activeDocument, pageNumber + offset);
  }
}

ui.prev.addEventListener('click', () => navigatePage(-1));
ui.next.addEventListener('click', () => navigatePage(1));
ui['zoom-out'].addEventListener('click', () => { zoom = Math.max(1, zoom - .5); resizeSheet(); focusRegion(); });
ui['zoom-in'].addEventListener('click', () => { zoom = Math.min(3, zoom + .5); resizeSheet(); focusRegion(); });

function drawRuleColumns() {
  ui['column-settings'].replaceChildren(...columnDraft.map(({ id, label }, index) => {
    const row = document.createElement('div');
    row.className = 'column-option';
    const title = document.createElement('label');
    title.textContent = fields.find(field => field.id === id).label;
    const input = document.createElement('input');
    input.value = label;
    input.maxLength = 80;
    input.addEventListener('input', () => { columnDraft[index].label = input.value; });
    title.append(input);
    const move = offset => {
      const other = index + offset;
      [columnDraft[index], columnDraft[other]] = [columnDraft[other], columnDraft[index]];
      drawRuleColumns();
      ui['column-settings'].children[other]?.querySelector('input').focus();
    };
    const up = button('↑', () => move(-1), { 'aria-label': `Move ${title.firstChild.textContent} up` });
    const down = button('↓', () => move(1), { 'aria-label': `Move ${title.firstChild.textContent} down` });
    up.disabled = index === 0;
    down.disabled = index === columnDraft.length - 1;
    row.append(title, up, down);
    return row;
  }));
}

function drawRuleForm() {
  const form = ui['project-form'];
  for (const name of ['masks', 'revisions', 'statuses']) form.elements[name].value = rules[name].join(', ');
  form.elements.filename.value = rules.filename;
  ui['required-fields'].replaceChildren(...fields.map(({ id, label }) => {
    const item = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.name = 'required';
    input.value = id;
    input.checked = rules.required.includes(id);
    item.append(input, ' ' + label);
    return item;
  }));
  columnDraft = structuredClone(rules.columns);
  drawRuleColumns();
}

ui['project-form'].addEventListener('submit', event => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  const split = name => String(data.get(name)).split(',');
  try {
    rules = parseRules({
      required: data.getAll('required'), masks: split('masks'), revisions: split('revisions'),
      statuses: split('statuses'), filename: data.get('filename'), columns: columnDraft,
    });
    const persistent = storeSettings();
    refresh();
    message(persistent ? 'Project rules applied and saved.' : 'Project rules applied. Save a session to retain them.');
  } catch (error) { message(error.message); }
});

function rowsPending() {
  const existing = new Map();
  for (const row of results) {
    if (!existing.has(row.input.key)) existing.set(row.input.key, new Set());
    existing.get(row.input.key).add(row.number);
  }
  return [...documents.values()].flatMap(entry => Array.from({ length: entry.input.pages }, (_, index) => ({
    input: entry.input, number: index + 1,
  })).filter(row => !existing.get(row.input.key)?.has(row.number)));
}

function pendingSheets() {
  return [...documents.values()].reduce((count, entry) => count + entry.input.pages, 0) -
    results.filter(row => documents.has(row.input.key)).length;
}

async function runExtraction(queue, candidates, chosen) {
  if (busy || !queue.length) return;
  busy = true;
  refresh();
  ui.progress.hidden = false;
  ui.progress.max = queue.length;
  ui.progress.value = 0;
  let worker;
  try {
    for (const [index, target] of queue.entries()) {
      const { input, number } = target;
      const entry = documents.get(input.key);
      if (!entry) continue;
      message(`Extracting sheet ${index + 1} of ${queue.length} · ${input.name}`);
      const row = { input, number, template: null, values: {}, history: null, confirmed: null };
      let page;
      try {
        page = await entry.pdf.getPage(number);
        const evidence = await readPageEvidence(page);
        const matched = chosen ? { template: chosen } : matchTemplate(candidates, evidence);
        row.template = matched.template ?? null;
        row.templateWarning = matched.warning ?? '';
        if (row.template) {
          Object.assign(row, await extractPage(page, evidence, row.template, rules, () => worker ??= createOcr()));
          for (const { id } of fields) {
            const override = target.values?.[id]?.override;
            if (override !== undefined) {
              row.values[id] ??= { value: '', source: 'Not mapped' };
              if (override !== row.values[id].value) row.values[id].override = override;
            }
          }
        }
      } catch {
        row.error = 'Could not read this sheet.';
      } finally {
        page?.cleanup();
      }
      if (results.includes(target)) {
        results[results.indexOf(target)] = row;
        if (selectedRow === target) selectedRow = row;
      } else {
        results.push(row);
      }
      ui.progress.value = index + 1;
    }
  } finally {
    if (worker) await worker.then(instance => instance.terminate()).catch(() => {});
    busy = false;
    ui.progress.hidden = true;
    refresh();
    if (step !== 'sheet') setStep('review');
    else if (selectedRow) pickRow(selectedRow);
    refresh();
    message(`${queue.length} sheet${queue.length === 1 ? '' : 's'} processed. ${results.filter(isFlagged).length} need review.`);
  }
}

ui.scan.addEventListener('click', () => {
  let candidates = templates;
  try {
    if (Object.keys(template.boxes).length) {
      const draft = currentTemplate();
      candidates = [...templates.filter(item => item.name !== draft.name), draft];
    }
    void runExtraction(rowsPending(), candidates);
  } catch (error) { message(error.message); }
});

const isFlagged = row => row.issues?.length > 0 && !row.confirmed;
const cell = (tag, label, className) => {
  const item = document.createElement(tag);
  item.textContent = label ?? '';
  if (className) item.className = className;
  return item;
};

function setStep(next) {
  step = next;
  ui.workspace.dataset.step = next;
  setupPanel.hidden = next === 'review' || next === 'sheet';
  ui['files-panel'].hidden = next !== 'files';
  ui['template-panel'].hidden = next !== 'template';
  resultsPanel.hidden = next !== 'review';
  ui.inspector.hidden = next !== 'sheet';
  for (const id of ['files', 'template', 'review']) {
    if (next === id || (next === 'sheet' && id === 'review')) ui[`step-${id}`].setAttribute('aria-current', 'step');
    else ui[`step-${id}`].removeAttribute('aria-current');
  }
  if (next === 'review' || next === 'sheet') {
    if (selectedRow || results.length) pickRow(selectedRow ?? results[0]);
    else void showPage(undefined, 1);
  } else {
    void showPage(activeDocument ?? documents.values().next().value, activeDocument ? pageNumber : 1);
  }
  refresh();
}

function pickRow(row, field) {
  selectedRow = row;
  const entry = documents.get(row.input.key);
  if (selectedResult?.row === row && entry === activeDocument && !ui.sheet.hidden) {
    selectedResult = { row, field };
    drawRegions();
    if (field) focusRegion();
  } else {
    zoom = 1;
    void showPage(entry, row.number, { row, field });
  }
  drawRegister();
  if (step === 'sheet') drawInspector();
  updateControls();
}

for (const id of ['files', 'template', 'review']) ui[`step-${id}`].addEventListener('click', () => setStep(id));
ui['next-template'].addEventListener('click', () => setStep('template'));
ui['close-inspector'].addEventListener('click', () => setStep('review'));

function drawRegister() {
  const activeRows = results.filter(row => filter === 'flagged' ? isFlagged(row)
    : filter === 'reviewed' ? row.confirmed : true);
  const flagged = results.filter(isFlagged).length;
  const reviewed = results.filter(row => row.confirmed).length;
  for (const [id, text] of [['all', `All ${results.length}`], ['flagged', `Needs review ${flagged}`], ['reviewed', `Reviewed ${reviewed}`]]) {
    const control = ui[`filter-${id}`];
    control.textContent = text;
    control.setAttribute('aria-pressed', String(filter === id));
    control.disabled = busy;
  }
  const disconnected = inputs.filter(input => !documents.has(input.key)).length;
  ui['results-summary'].textContent = `${results.length} sheets` + (disconnected ? ` · ${disconnected} PDFs to reconnect` : '');
  ui['results-table'].hidden = !activeRows.length;
  ui['register-empty'].hidden = !!activeRows.length;
  ui['register-empty'].textContent = results.length ? 'No sheets match this filter.' : 'Add PDFs and extract drawing data to start the register.';
  ui['result-headers'].replaceChildren(...['Drawing number', 'Title', 'Rev.', 'Status', 'Review', ...(baseline ? ['Change'] : [])].map(label => cell('th', label)));
  ui['result-rows'].replaceChildren(...activeRows.map(row => {
    const tr = document.createElement('tr');
    if (row === selectedRow) tr.className = 'result-selected';
    const link = button(valueOf(row, 'number') || 'Unidentified sheet', () => pickRow(row),
      { 'aria-pressed': String(row === selectedRow), class: 'sheet-link' });
    link.disabled = busy;
    const reference = cell('td');
    reference.append(link, cell('p', `Page ${row.number} · ${row.input.name}`, 'hint'));
    tr.append(reference, cell('td', valueOf(row, 'title'), 'title-cell'),
      cell('td', valueOf(row, 'revision')), cell('td', valueOf(row, 'status')),
      cell('td', row.confirmed ? 'Reviewed' : isFlagged(row) ? 'Needs review' : 'No flags', isFlagged(row) ? 'review' : ''));
    if (baseline) tr.append(cell('td', row.comparison));
    return tr;
  }));
  ui['clear-baseline'].hidden = !baseline;
  const previous = ui['missing-previous'];
  previous.hidden = !missing.length;
  if (missing.length) {
    const details = document.createElement('details');
    details.append(cell('summary', `${missing.length} drawing${missing.length === 1 ? '' : 's'} absent from the current register`));
    const list = document.createElement('ul');
    for (const row of missing) list.append(cell('li', [row.number, row.title].filter(Boolean).join(' · ')));
    details.append(list);
    previous.replaceChildren(details);
  }
  const checks = ui['selected-checks'];
  checks.hidden = !selectedRow;
  checks.classList.toggle('check-warning', isFlagged(selectedRow ?? {}));
  if (selectedRow) {
    const row = selectedRow;
    const open = button('Open sheet review', () => setStep('sheet'));
    open.disabled = busy;
    const actions = cell('div', '', 'actions');
    actions.append(open);
    for (const { id, label } of captureFields) {
      if (!row.template?.boxes[id]) continue;
      const source = button(label, () => pickRow(row, id));
      source.disabled = busy || !documents.has(row.input.key);
      actions.append(source);
    }
    checks.replaceChildren(cell('p', row.issues?.[0]?.text ?? 'No checks flagged for the selected sheet.'), actions);
  }
}

for (const id of ['all', 'flagged', 'reviewed']) ui[`filter-${id}`].addEventListener('click', () => {
  filter = id;
  drawRegister();
});

function fillInspectionChecks(container, row) {
  container.replaceChildren();
  if (row.confirmed) container.append(cell('p', `Reviewed · ${new Date(row.confirmed.at).toLocaleString('en-GB')}`, 'hint'));
  if (!row.issues.length) return;
  const list = document.createElement('ul');
  list.className = 'inspection-checks';
  for (const issue of row.issues) {
    const item = cell('li');
    if (row.template?.boxes[issue.field] && documents.has(row.input.key)) {
      item.append(button(issue.text, () => showEvidence(row, issue.field)));
    } else {
      item.textContent = issue.text;
    }
    list.append(item);
  }
  container.append(list);
}

function showEvidence(row, id) {
  if (!documents.has(row.input.key)) return;
  if (step === 'sheet' && zoom < 1.5) { zoom = 1.5; resizeSheet(); }
  if (selectedResult?.row === row && !ui.sheet.hidden) {
    selectedResult = { row, field: id };
    drawRegions();
    focusRegion();
  } else {
    void showPage(documents.get(row.input.key), row.number, { row, field: id });
  }
}

function drawInspector() {
  const row = selectedRow;
  if (!row) return;
  ui['inspection-title'].textContent = `Sheet ${row.number} of ${row.input.pages}`;
  const body = ui['inspection-body'];
  const checks = cell('div');
  const actions = cell('div', '', 'actions inspection-actions');
  const confirm = button(row.confirmed ? 'Reopen review' : 'Confirm sheet', () => {
    row.confirmed = row.confirmed ? null : { at: new Date().toISOString(), issueKey: row.issueKey };
    refresh();
  }, { class: 'primary' });
  const next = button('Next flagged', () => {
    const index = results.indexOf(row);
    const flagged = [...results.slice(index + 1), ...results.slice(0, index)].find(isFlagged);
    if (flagged) pickRow(flagged);
  });
  confirm.disabled = busy;
  actions.append(confirm, next);
  function updateInspectorChecks() {
    fillInspectionChecks(checks, row);
    next.disabled = busy || !results.some(candidate => candidate !== row && isFlagged(candidate));
    confirm.textContent = row.confirmed ? 'Reopen review' : 'Confirm sheet';
  }
  updateInspectorChecks();
  const selectorLabel = cell('label', 'Title-block template', 'stack');
  const selector = document.createElement('select');
  const candidates = [...templates];
  if (row.template && !candidates.some(item => item.name === row.template.name)) candidates.push(row.template);
  selector.replaceChildren(new Option('Choose a template', ''), ...candidates.map(item => new Option(item.name, item.name)));
  selector.value = row.template?.name ?? '';
  const extract = button('Re-extract this sheet', () => {
    const chosen = candidates.find(item => item.name === selector.value);
    if (chosen && documents.has(row.input.key)) void runExtraction([row], [], chosen);
  });
  selector.disabled = busy;
  const updateExtract = () => { extract.disabled = busy || !selector.value || !documents.has(row.input.key); };
  selector.addEventListener('change', updateExtract);
  updateExtract();
  selectorLabel.append(selector);
  const elements = [cell('p', row.input.name, 'hint'), checks, selectorLabel, extract];
  if (row.comparison) {
    const previous = row.previous && fields.filter(({ id }) => id !== 'number' && row.previous[id] !== undefined)
      .map(({ label, id }) => `${label}: ${row.previous[id] || 'blank'}`).join(' · ');
    elements.push(cell('p', [`Previous issue · ${row.comparison}`, previous].filter(Boolean).join(' · '), 'hint'));
  }
  const connected = documents.has(row.input.key);
  if (!connected) elements.push(cell('p', 'Reconnect the original PDF from Add PDFs to see the evidence.', 'hint'));
  for (const { id, label } of fields) {
    const section = cell('div', '', 'inspection-field');
    const input = document.createElement('input');
    input.value = valueOf(row, id);
    input.maxLength = 4000;
    input.disabled = busy;
    const caption = cell('label', label);
    caption.append(input);
    const source = button('', () => showEvidence(row, id), { class: 'source' });
    source.disabled = busy || !connected || !row.template?.boxes[id];
    const original = cell('p', '', 'hint');
    const suggestion = button('', () => applyEdit(suggested));
    suggestion.disabled = busy;
    let suggested;
    function updateEvidence() {
      const value = row.values[id];
      source.textContent = value?.source ?? 'Not mapped';
      original.hidden = value?.override === undefined;
      original.textContent = `Extracted value: ${value?.value || 'blank'}`;
      suggested = value?.review && value.override === undefined ? ocrSuggestion(value.value, id, rules) : '';
      suggestion.hidden = !suggested;
      suggestion.textContent = suggested ? `Use suggested ${suggested}` : '';
    }
    function applyEdit(text) {
      row.values[id] ??= { value: '', source: 'Not mapped' };
      const value = row.values[id];
      const override = text === value.value ? undefined : text;
      if (override === value.override) return;
      value.override = override;
      row.confirmed = null;
      input.value = text;
      refresh(false);
      updateEvidence();
      updateInspectorChecks();
    }
    input.addEventListener('input', () => applyEdit(input.value));
    updateEvidence();
    section.append(caption, source, original, suggestion);
    elements.push(section);
  }
  if (row.history) {
    const section = cell('div', '', 'inspection-field');
    const history = row.history;
    section.append(cell('h2', 'Latest revision history row'),
      cell('p', [history.revision, history.date, history.description].filter(Boolean).join(' · ') || 'No row read', 'hint'));
    const source = button(history.source, () => showEvidence(row, 'history'), { class: 'source' });
    source.disabled = busy || !connected;
    section.append(source);
    elements.push(section);
  }
  elements.push(actions);
  body.replaceChildren(...elements);
}

function refresh(inspect = true) {
  missing = checkRegister(results, rules, baseline);
  drawSetup();
  drawRegister();
  if (inspect && step === 'sheet') drawInspector();
}

onFile('previous-register', async file => {
  busy = true;
  refresh();
  try {
    baseline = await importBaseline(file, rules);
    message(`Comparing with ${baseline.length} drawings from the previous issue.`);
  } finally {
    busy = false;
    refresh();
  }
});
ui['clear-baseline'].addEventListener('click', () => { baseline = null; refresh(); message('Previous issue comparison cleared.'); });

for (const [id, format] of [['export-csv', 'csv'], ['export-excel', 'xlsx']]) ui[id].addEventListener('click', async () => {
  busy = true;
  refresh();
  try { await exportRegister(format, results, rules, missing); }
  catch (error) { message(`Could not export the register. ${error.message}`); }
  finally { busy = false; refresh(); }
});

ui['save-session'].addEventListener('click', () => {
  let layouts = templates;
  try {
    if (Object.keys(template.boxes).length) {
      const draft = currentTemplate();
      layouts = [...templates.filter(item => item.name !== draft.name), draft];
    }
    const data = saveSession({ inputs, rows: results, rules, templates: layouts, baseline });
    download('drawing-review-session.json', JSON.stringify(data, null, 2), 'application/json');
    message('Session saved. Keep the original PDFs to reconnect them later.');
  } catch (error) { message(error.message); }
});

onFile('open-session', async file => {
  const saved = parseSession(JSON.parse(await file.text()));
  if (busy || ((inputs.length || results.length) && !window.confirm('Replace the open workspace with this saved session?'))) return;
  const loaded = [...documents.values()];
  documents.clear();
  inputs = saved.inputs;
  results = saved.rows;
  templates = saved.templates;
  rules = saved.rules;
  baseline = saved.baseline;
  selectedRow = undefined;
  activeDocument = undefined;
  pageNumber = 1;
  filter = 'all';
  loadTemplate(templates[0] ?? newTemplate());
  drawRuleForm();
  setStep(results.length ? 'review' : 'files');
  message('Session restored. Reconnect its PDFs from Add PDFs to preview or extract sheets.');
  await Promise.allSettled(loaded.map(entry => entry.pdf.destroy()));
});

try {
  const saved = localStorage.getItem(workspaceKey);
  if (saved) {
    const settings = JSON.parse(saved);
    rules = parseRules(settings.rules);
    templates = settings.templates.map(parseTemplate);
  } else {
    const legacy = localStorage.getItem(storageKey);
    if (legacy) templates = [parseTemplate(JSON.parse(legacy))];
  }
} catch {
  message('Saved settings could not be read. Import a template or create a new one.');
}
loadTemplate(templates[0] ?? newTemplate());
drawRuleForm();
setStep('files');
