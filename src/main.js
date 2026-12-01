import { createOcr, extractPage, fields, openPdf, renderPreview } from './extraction.js';
import { download, parseTemplate, storageKey, toCsv } from './templates.js';

const element = id => document.getElementById(id);
const ui = Object.fromEntries([
  'documents', 'drop-zone', 'files', 'fields', 'template-name', 'save-template', 'export-template',
  'import-template', 'scan', 'status', 'progress', 'preview-name', 'prev', 'next', 'page-number',
  'zoom-out', 'zoom-in', 'preview', 'preview-empty', 'sheet', 'page-canvas', 'regions', 'export-csv',
  'results-summary', 'results-table', 'result-headers', 'result-rows',
].map(id => [id, element(id)]));

let template = { version: 1, name: ui['template-name'].value, boxes: {} };
let documents = [];
let activeDocument;
let pageNumber = 1;
let zoom = 1;
let activeField = fields[0].id;
let selectedResult;
let drawing;
let previewRevision = 0;
let previewTask;
let results = [];
let busy = false;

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
  for (const control of [ui.files, ui['template-name'], ui['import-template']]) control.disabled = busy;
  ui['save-template'].disabled = ui['export-template'].disabled = busy || !mapped;
  ui.scan.disabled = busy || !mapped || !documents.length;
  ui.prev.disabled = busy || pageNumber <= 1;
  ui.next.disabled = busy || !activeDocument || pageNumber >= activeDocument.pdf.numPages;
  ui['zoom-out'].disabled = busy || !activeDocument || zoom <= 1;
  ui['zoom-in'].disabled = busy || !activeDocument || zoom >= 3;
  ui['export-csv'].disabled = busy || !results.length;
  ui.regions.classList.toggle('editing', Boolean(activeField && !selectedResult && !busy));
  for (const control of ui['result-rows'].querySelectorAll('button, input')) control.disabled = busy;
}

function drawSetup() {
  ui.documents.replaceChildren(...documents.map(entry => {
    const item = document.createElement('li');
    const open = button(entry.file.name, () => showPage(entry, 1), {
      'aria-pressed': entry === activeDocument,
    });
    const remove = button('×', () => void removeDocument(entry), {
      'aria-label': `Remove ${entry.file.name}`,
    });
    open.disabled = remove.disabled = busy;
    item.append(open, remove);
    return item;
  }));
  ui.fields.replaceChildren(...fields.map(({ id, label }) => {
    const row = document.createElement('div');
    row.className = 'field';
    const select = button(template.boxes[id] ? `${label} ✓` : label, () => {
      selectedResult = undefined;
      activeField = id;
      drawSetup();
      drawRegions();
    }, { 'aria-pressed': id === activeField && !selectedResult });
    const clear = button('×', () => {
      delete template.boxes[id];
      drawing = undefined;
      selectedResult = undefined;
      drawSetup();
      drawRegions();
    }, { 'aria-label': `Clear ${label} capture box` });
    select.disabled = busy;
    clear.disabled = busy || !template.boxes[id];
    row.append(select, clear);
    return row;
  }));
  updateControls();
}

function drawRegions() {
  ui.regions.replaceChildren();
  const boxes = selectedResult?.row.boxes ?? template.boxes;
  for (const { id, label } of fields) {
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
}

async function showPage(entry, number, result) {
  const revision = ++previewRevision;
  previewTask?.cancel();
  drawing = undefined;
  activeDocument = entry;
  pageNumber = number;
  selectedResult = result;
  ui.sheet.hidden = true;
  ui['preview-empty'].hidden = false;
  ui['preview-empty'].textContent = entry ? 'Rendering sheet…' : 'Open a PDF to preview its sheets.';
  ui['preview-name'].textContent = entry?.file.name ?? '';
  ui['page-number'].textContent = entry ? `${number} / ${entry.pdf.numPages}` : '';
  drawSetup();
  if (!entry) return;
  try {
    const page = await entry.pdf.getPage(number);
    if (revision !== previewRevision) return;
    const canvas = document.createElement('canvas');
    previewTask = renderPreview(page, canvas, 2400);
    await previewTask.promise;
    if (revision !== previewRevision) return;
    const target = ui['page-canvas'];
    target.width = canvas.width;
    target.height = canvas.height;
    target.getContext('2d').drawImage(canvas, 0, 0);
    canvas.width = canvas.height = 0;
    ui.sheet.hidden = false;
    ui['preview-empty'].hidden = true;
    resizeSheet();
    drawRegions();
    if (result) ui.regions.querySelector('.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  } catch {
    if (revision === previewRevision) ui['preview-empty'].textContent = 'This sheet could not be rendered.';
  } finally {
    if (revision === previewRevision) previewTask = undefined;
  }
}

async function addFiles(files) {
  if (busy || !files.length) return;
  busy = true;
  drawSetup();
  const failures = [];
  let added = 0;
  for (const file of files) {
    if (!/\.pdf$/i.test(file.name)) {
      failures.push(`${file.name} is not a PDF`);
      continue;
    }
    if (documents.some(entry => entry.file.name === file.name && entry.file.size === file.size &&
        entry.file.lastModified === file.lastModified)) continue;
    message(`Opening ${file.name}…`);
    try {
      const pdf = await openPdf(file);
      documents.push({ file, pdf });
      added++;
    } catch (error) {
      failures.push(`${file.name} ${error.name === 'PasswordException' ? 'requires a password' : 'could not be opened'}`);
    }
  }
  busy = false;
  if (!activeDocument && documents.length) void showPage(documents[0], 1);
  drawSetup();
  const count = added ? `Added ${added} PDF${added === 1 ? '' : 's'}.` : 'No new PDFs added.';
  message([count, ...failures].join(' '));
}

async function removeDocument(entry) {
  documents = documents.filter(candidate => candidate !== entry);
  results = results.filter(row => row.entry !== entry);
  if (activeDocument === entry) void showPage(documents[0], 1);
  drawSetup();
  drawResults();
  try {
    await entry.pdf.destroy();
  } catch {
    message('The PDF was removed, but the browser reported an error releasing it.');
  }
}

function position(event) {
  const bounds = ui.regions.getBoundingClientRect();
  const clamp = value => Math.max(0, Math.min(1, value));
  return { x: clamp((event.clientX - bounds.left) / bounds.width),
    y: clamp((event.clientY - bounds.top) / bounds.height) };
}

ui.regions.addEventListener('pointerdown', event => {
  if (event.button !== 0 || !event.isPrimary || !activeField || busy || selectedResult) return;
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
    message(`Mapped ${fields.find(field => field.id === drawing.id).label.toLowerCase()}.`);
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
  return parseTemplate({ ...template, name: ui['template-name'].value });
}

function loadTemplate(loaded) {
  template = loaded;
  ui['template-name'].value = loaded.name;
  selectedResult = undefined;
  drawSetup();
  drawRegions();
}

ui['save-template'].addEventListener('click', () => {
  try {
    const saved = currentTemplate();
    localStorage.setItem(storageKey, JSON.stringify(saved));
    message(`Saved “${saved.name}” in this browser.`);
  } catch (error) {
    message(error.message);
  }
});

ui['export-template'].addEventListener('click', () => {
  try {
    const saved = currentTemplate();
    download('title-block-template.json', JSON.stringify(saved, null, 2), 'application/json');
  } catch (error) {
    message(error.message);
  }
});

ui['import-template'].addEventListener('change', async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file || busy) return;
  try {
    const loaded = parseTemplate(JSON.parse(await file.text()));
    if (busy) return;
    loadTemplate(loaded);
    message(`Loaded “${loaded.name}”.`);
  } catch (error) {
    message(`Could not import the template. ${error.message}`);
  }
});

ui.files.addEventListener('change', event => {
  const files = [...event.target.files];
  event.target.value = '';
  void addFiles(files);
});
for (const eventName of ['dragover', 'dragleave', 'drop']) {
  ui['drop-zone'].addEventListener(eventName, event => {
    event.preventDefault();
    ui['drop-zone'].classList.toggle('dragging', eventName === 'dragover' && !busy);
    if (eventName === 'drop') void addFiles([...event.dataTransfer.files]);
  });
}
ui.prev.addEventListener('click', () => void showPage(activeDocument, pageNumber - 1));
ui.next.addEventListener('click', () => void showPage(activeDocument, pageNumber + 1));
ui['zoom-out'].addEventListener('click', () => { zoom -= 0.5; resizeSheet(); });
ui['zoom-in'].addEventListener('click', () => { zoom += 0.5; resizeSheet(); });

async function runExtraction() {
  if (busy) return;
  let profile;
  try {
    profile = currentTemplate();
  } catch (error) {
    message(error.message);
    return;
  }
  busy = true;
  drawSetup();
  const total = documents.reduce((sum, entry) => sum + entry.pdf.numPages, 0);
  const extracted = [];
  let worker;
  let complete = 0;
  ui.progress.hidden = false;
  ui.progress.max = total;
  ui.progress.value = 0;
  try {
    for (const entry of documents) {
      for (let number = 1; number <= entry.pdf.numPages; number++) {
        message(`Extracting sheet ${complete + 1} of ${total} · ${entry.file.name}`);
        const row = { entry, number, templateName: profile.name, boxes: profile.boxes, values: {} };
        let page;
        try {
          page = await entry.pdf.getPage(number);
          row.values = await extractPage(page, profile.boxes, () => worker ??= createOcr());
        } catch {
          row.error = 'Could not read this sheet';
        } finally {
          page?.cleanup();
        }
        extracted.push(row);
        ui.progress.value = ++complete;
      }
    }
  } finally {
    if (worker) await worker.then(instance => instance.terminate()).catch(() => {});
    results = extracted;
    selectedResult = undefined;
    busy = false;
    ui.progress.hidden = true;
    const issues = results.filter(row => row.error || Object.values(row.values).some(value => value.review)).length;
    message(`Processed ${complete} sheet${complete === 1 ? '' : 's'}. ${issues} flagged for review.`);
    drawSetup();
    drawRegions();
    drawResults();
  }
}

function cell(tag, value) {
  const item = document.createElement(tag);
  if (value !== undefined) item.textContent = value;
  return item;
}

function drawResults() {
  ui['results-table'].hidden = !results.length;
  ui['results-summary'].textContent = results.length
    ? `${results.length} sheet${results.length === 1 ? '' : 's'} · Select a source to locate the field on the sheet.`
    : 'Extract fields to review them here.';
  ui['result-headers'].replaceChildren(...['Source PDF', 'Page', 'Template', ...fields.map(field => field.label)]
    .map(label => cell('th', label)));
  ui['result-rows'].replaceChildren(...results.map(row => {
    const tr = document.createElement('tr');
    const file = cell('td');
    file.append(button(row.entry.file.name, () => void showPage(row.entry, row.number, { row })));
    tr.append(file, cell('td', row.number), cell('td', row.templateName));
    for (const { id, label } of fields) {
      const td = cell('td');
      td.className = 'field-value';
      const result = row.values[id];
      if (!result || result.source === 'Not mapped') {
        td.textContent = row.error ?? 'Not mapped';
      } else {
        const input = document.createElement('input');
        input.type = 'text';
        input.value = result.value;
        input.setAttribute('aria-label', `${label}, ${row.entry.file.name}, page ${row.number}`);
        const source = button('', () => void showPage(row.entry, row.number, { row, field: id }));
        function describeSource() {
          source.textContent = result.override === undefined
            ? result.source + (result.review ? ' · review' : '')
            : `Edited · was ${result.source}`;
          source.className = result.override === undefined && result.review ? 'source review' : 'source';
        }
        input.value = result.override ?? result.value;
        input.addEventListener('input', () => {
          result.override = input.value === result.value ? undefined : input.value;
          describeSource();
        });
        describeSource();
        td.append(input, source);
      }
      tr.append(td);
    }
    return tr;
  }));
  updateControls();
}

ui.scan.addEventListener('click', () => {
  if (results.length && !window.confirm('Run extraction again? This replaces the current register and any edits to it.')) return;
  void runExtraction();
});

ui['export-csv'].addEventListener('click', () => {
  const rows = [[
    'Source PDF', 'Page', 'Template', 'Page error',
    ...fields.flatMap(({ label }) => [label, `${label} source`]),
  ]];
  for (const row of results) {
    rows.push([row.entry.file.name, row.number, row.templateName, row.error,
      ...fields.flatMap(({ id }) => {
        const value = row.values[id];
        if (!value) return ['', ''];
        return [value.override ?? value.value, value.override === undefined
          ? value.source + (value.review ? ' · review' : '')
          : `Edited · was ${value.source}`];
      })]);
  }
  download('drawing-register.csv', toCsv(rows), 'text/csv;charset=utf-8');
});

try {
  const saved = localStorage.getItem(storageKey);
  if (saved) loadTemplate(parseTemplate(JSON.parse(saved)));
} catch {
  message('The saved template could not be loaded. Import a template or create a new one.');
}
drawSetup();
