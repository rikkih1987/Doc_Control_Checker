import { isAdvancedFieldKind, advancedFieldAllFields } from './advanced-field-checks.js';
import { editAdvancedFieldCheck } from './advanced-field-editor.js';
import { advancedSetKinds } from './advanced-set-checks.js';
import { renderAdvancedSetEditor } from './advanced-set-editor.js';
import { checkDependencies } from './ocr-review.js';
import { canonical, checkOptions, isRuleField, metadataFields, parseDrawingCheck, testDrawingCheck, valueOf } from './checks.js';
import { checkFormatPreview, checkRuleSummary, drawingCheckKey, drawingCheckSetup, evaluateDraftCheck, newDrawingCheck, sampleCheckKinds } from './check-builder-model.js';
import { draftFromExamples, exampleFields, exampleLines, maxExampleCount } from './check-examples.js';
import { revisionFormats, revisionFormatResult, revisionSequenceResult } from './revision-rules.js';
import { editNumberSegments } from './number-format-editor.js';

export function makeDrawingCheckBuilder({ ui, cell, button, getChecks, getFields, getRows, getLayouts, getCheckContext=()=>({fullScope:true}), isBusy, changed, openMapping, canTestSetup, readSetup, standardsMode = false }) {
  const byId = id => ui[`drawing-check-${id}`];
  const dialog = byId('dialog');
  const list = ui['extra-checks'];
  let maskHelp;
  function makeMaskHelp() {
    const panel = cell('details', '', 'check-mapping-note');
    panel.append(
    cell('summary', 'Help: masks and drawing codes'),
    cell('p', 'A mask describes the shape of a code. Each symbol stands for one character unless noted.'),
    cell('p', '# = one digit (0–9) · @ = one letter (A–Z) · ? = one letter or digit.'),
    cell('p', 'Fixed letters and digits stay as written. For a whole-value mask, keep separators such as hyphens, dots or spaces as shown on the drawing. Use commas between alternative masks, not between parts of one code.'),
    cell('p', 'Example: S-####-@@ accepts S-0200-AB. It rejects S-200-AB (missing digit), S-0200-A1 (expected a letter) and A-0200-AB (expected the fixed S). Leading zeros count as digits.'),
    cell('p', 'Whole-value masks only: a final * accepts any remaining text, or none. Use it only when you don’t need to check the ending. For example, S-####* also accepts S-0200XYZ. Filename masks ignore .pdf.'),
    cell('p', 'Choose “Equals an allowed value” for a fixed list, such as P01, P02, P03. A mask like P## also accepts P99.'),
    cell('p', 'Choose “Matches a segmented format” for ranges or rules that depend on an earlier part. For S-2000A, set the first segment to allow S, add a hyphen before the four-digit segment, set its range to 1000–2000, and put A in that segment’s allowed suffixes. For a segment mask, put the separator in its own box. Do not use * inside a segment.'),
    cell('p', 'Not sure where to start? Use Build from examples where offered. Paste a known-good value, check which parts should stay fixed, then test one value that should pass and one that should fail before saving.'));
    return panel;
  }
  const testNotes = new Map();
  let draft, original, index, restore, restoreIndex, samples, pack, packType, packPage, sessionTest;
  let exampleText = '', observed = new WeakMap(), editorVersion = 0;
  const labels = () => new Map([...getFields(), ...metadataFields.map(({ id, label }) => [id, label])]);
  const fieldName = check => labels().get(check.field) ?? (check.field.startsWith('custom:') ? check.field.slice(7) : check.field);
  const key = check => { try { return drawingCheckKey(check); } catch { return ''; } };
  function showError(text = '') {
    byId('error').textContent = text;
    byId('error').hidden = !text;
  }

  function draw() {
    const checks = getChecks();
    const search = canonical(byId('search').value);
    const fields = labels();
    ui['no-drawing-checks'].hidden = Boolean(checks.length);
    byId('search').disabled = isBusy() || !checks.length;
    ui['add-check'].disabled = isBusy() || checks.length >= 100;
    const visible = checks.map((check, index) => ({ check, index })).filter(({ check }) =>
      canonical(`${fields.get(check.field) ?? check.field} ${checkRuleSummary(check)}`).includes(search));
    if (!visible.length) {
      list.replaceChildren(...(checks.length ? [cell('p', 'No checks match your search.', 'hint')] : []));
      return;
    }
    const table = cell('table', '', 'check-list-table');
    const header = table.createTHead().insertRow();
    for (const label of ['Field', 'Rule summary', 'Test status', 'Actions']) {
      const item = cell('th', label);
      item.scope = 'col';
      header.append(item);
    }
    const body = table.createTBody();
    for (const { check, index } of visible) {
      const name = fields.get(check.field) ?? `${fieldName(check)} (unavailable)`;
      const setup = !fields.has(check.field) ? 'Field unavailable' : standardsMode ? '' : drawingCheckSetup(check, getLayouts());
      const note = testNotes.get(key(check));
      const status = cell('span', setup || note || 'Not tested', 'check-test-badge');
      status.dataset.kind = setup ? 'attention' : note ? 'tested' : 'neutral';
      if (note) status.title = 'Tested in this editing session. Rerun on a new or changed drawing set.';
      const edit = button('Edit', event => open(index, false, event.currentTarget),
        { 'aria-label': `Edit ${name} check`, 'data-check-edit': String(index) });
      const duplicate = button('Duplicate', event => open(index, true, event.currentTarget),
        { 'aria-label': `Duplicate ${name} check`, 'data-check-duplicate': '' });
      const remove = button('Remove', () => {
        if (isBusy() || !window.confirm(`Remove the ${name} check from the draft list? Active rules are unchanged until applied.`)) return;
        checks.splice(index, 1);
        draw();
        changed();
        (list.querySelector(`[data-check-edit="${index}"]`) ?? ui['add-check']).focus();
      }, { 'aria-label': `Remove ${name} check`, class: 'destructive-action' });
      edit.disabled = remove.disabled = isBusy();
      duplicate.disabled = isBusy() || checks.length >= 100;
      const actions = cell('div', '', 'actions');
      actions.append(edit, duplicate, remove);
      const row = body.insertRow();
      row.append(cell('td', name), cell('td', checkRuleSummary(check)));
      row.insertCell().append(status);
      row.insertCell().append(actions);
    }
    const scroll = cell('div', '', 'check-list-scroll');
    scroll.append(table);
    list.replaceChildren(scroll);
  }

  function drawSampleResults() {
    const results = byId('samples');
    results.tabIndex = samples.length > 8 ? 0 : -1;
    results.replaceChildren(...samples.slice(0, maxExampleCount).map(({ text, issue, source }) => {
      const item = cell('li');
      const result = cell('strong', issue ? 'Fail' : 'Pass');
      result.dataset.result = issue ? 'fail' : 'pass';
      item.append(result, cell('code', text || '(blank)'), ...(source ? [cell('p', 'Setup PDF · ' + source, 'hint')] : []), ...(issue ? [cell('p', issue, 'hint')] : []));
      return item;
    }));
  }

  function drawPack() {
    const root = byId('pack-result');
    root.hidden = !pack;
    if (!pack) { root.replaceChildren(); return; }
    const warnings = draft.kind === 'revisionSequence';
    const counts = cell('p', `${pack.passed} passed · ${pack.failed.length} ${warnings ? 'warnings' : 'failed'} · ${pack.notEvaluated.length} not evaluated`, 'check-pack-counts');
    counts.setAttribute('role', 'status');
    const failures = button(`${warnings ? 'Warnings' : 'Failed'} (${pack.failed.length})`, () => choose('failed'), { 'aria-pressed': String(packType === 'failed') });
    const skipped = button(`Not evaluated (${pack.notEvaluated.length})`, () => choose('notEvaluated'),
      { 'aria-pressed': String(packType === 'notEvaluated') });
    failures.disabled = !pack.failed.length;
    skipped.disabled = !pack.notEvaluated.length;
    const tabs = cell('div', '', 'actions');
    tabs.append(failures, skipped);
    const pageSize = 15;
    const entries = pack[packType] ?? [];
    const details = cell('ul', '', 'check-pack-details');
    for (const { row, reason } of entries.slice(packPage * pageSize, (packPage + 1) * pageSize)) {
      const item = cell('li');
      item.append(cell('strong', valueOf(row, 'number') || row.input.name),
        cell('p', `${row.input.path || row.input.name} · Page ${row.number}`, 'hint'), cell('p', reason));
      details.append(item);
    }
    const nav = cell('div', '', 'actions');
    const prev = button('Previous', () => { packPage--; drawPack(); });
    const next = button('Next', () => { packPage++; drawPack(); });
    prev.disabled = packPage === 0;
    next.disabled = (packPage + 1) * pageSize >= entries.length;
    nav.append(prev, cell('span', `${packPage * pageSize + 1}–${Math.min((packPage + 1) * pageSize, entries.length)} of ${entries.length}`, 'hint'), next);
    root.replaceChildren(counts, ...(pack.failed.length || pack.notEvaluated.length ? [tabs, details] : []), ...(entries.length > pageSize ? [nav] : []));
    function choose(kind) { packType = kind; packPage = 0; drawPack(); }
  }

  function stale() {
    editorVersion++;
    samples = [];
    pack = null;
    sessionTest = '';
    byId('feedback').textContent = '';
    showError();
    drawSampleResults();
    drawPack();
  }
  function renderExampleControls() {
    const panel = cell('details', '', 'check-examples');
    const title = draft.field === 'title';
    const caption = cell('label', 'Correct examples (one per line)', 'stack');
    const input = document.createElement('textarea');
    const feedback = cell('p', '', 'hint');
    feedback.setAttribute('role', 'status');
    input.rows = 3;
    input.value = exampleText;
    input.placeholder = title ? 'Level 02 – General Arrangement\nLevel 03 – General Arrangement' : 'S-2000-A100.5.0\nA-1500-B240.2.1';
    input.addEventListener('input', () => { exampleText = input.value; feedback.textContent = ''; });
    caption.append(input);
    const build = button('Build draft', () => {
      try {
        const examples = [...new Set(exampleLines(input.value))];
        const proposal = draftFromExamples(draft.field, examples);
        parseDrawingCheck(proposal.check);
        if (draft.kind !== 'required' && !window.confirm('Replace the current draft rule with the one built from these examples?')) return;
        draft = proposal.check;
        observed = new WeakMap(draft.segments.flatMap((segment, i) => proposal.observed?.[i] ? [[segment, proposal.observed[i]]] : []));
        stale();
        drawEditor();
        const parsed = parseDrawingCheck(draft);
        samples = examples.map(text => ({ text, issue: testDrawingCheck(parsed, text) }));
        drawSampleResults();
        byId('feedback').textContent = title && parsed.kind === 'required' ?
          'No common title pattern was found. Drafted a non-empty title check. Choose Allowed values to require specific titles.' :
          'Draft built. Verify what is allowed before saving. Use Run sample test with a known bad value, or Test setup PDF.';
        byId('kind').focus();
      } catch (err) { feedback.textContent = err.message; }
    });
    panel.append(cell('summary', 'Build from examples'),
      cell('p', title ? 'Paste example titles to suggest a title pattern or a non-empty title check.' :
        'Paste valid drawing numbers. The draft detects letters, digits and separators; it does not guess ranges, suffixes or conditional rules.', 'hint'),
      cell('p', `Use up to ${maxExampleCount} distinct examples, one per line (300 characters per line).`, 'hint'),
      caption, build, feedback);
    return panel;
  }

  function renderTitlePattern() {
    const panel = cell('div', '', 'check-title-pattern');
    const prefixLabel = cell('label', 'Title prefix mask (# = digit)', 'stack');
    const prefix = document.createElement('input');
    prefix.value = draft.values[0] ?? '';
    prefix.placeholder = 'Level ## –';
    prefix.maxLength = 120;
    prefixLabel.append(prefix);
    const style = cell('label', 'Title description', 'stack');
    const choice = document.createElement('select');
    choice.add(new Option('Any non-empty description', 'any'));
    choice.add(new Option('Only the approved descriptions below', 'list'));
    choice.value = draft.titleEndingRequired || draft.values.length > 1 ? 'list' : 'any';
    style.append(choice);
    const endingsLabel = cell('label', 'Approved descriptions (one per line)', 'stack');
    const endings = document.createElement('textarea');
    endings.rows = 3;
    endings.value = draft.values.slice(1).join('\n');
    endingsLabel.append(endings);
    function update() {
      const useList = choice.value === 'list';
      endingsLabel.hidden = !useList;
      endings.disabled = !useList;
      draft.titleEndingRequired = useList;
      draft.values = [prefix.value, ...(useList ? exampleLines(endings.value) : [])];
      stale();
    }
    endingsLabel.hidden = choice.value !== 'list';
    endings.disabled = endingsLabel.hidden;
    prefix.addEventListener('input', update);
    choice.addEventListener('change', update);
    endings.addEventListener('input', update);
    panel.append(prefixLabel, style, endingsLabel);
    return panel;
  }

  function renderFilenameComposition() {
    draft.filenameParts ??= [{ field: 'number', separator: '' }, { field: 'title', separator: ' - ' }];
    const entries = [...labels()].filter(([id]) => isRuleField(id));
    const panel = cell('div', '', 'stack');
    const preview = cell('code', '', 'check-format-preview');
    const updatePreview = () => {
      preview.textContent = draft.filenameParts.map(({field, separator}, index) =>
        (index ? separator : '') + '[' + (labels().get(field) ?? (field ? field.slice(7) : 'Choose a field')) + ']').join('') + '.pdf';
    };
    const redraw = (focusIndex, buttonLabel) => {
      stale(); drawEditor();
      const cards = byId('inputs').querySelectorAll('[data-filename-part]');
      const card = cards[focusIndex];
      (buttonLabel && [...(card?.querySelectorAll('button') ?? [])].find(b => b.textContent === buttonLabel && !b.disabled) ||
        card?.querySelector('select'))?.focus();
    };
    draft.filenameParts.forEach((part, index, all) => {
      const card = cell('fieldset', '', 'number-segment');
      card.dataset.filenamePart = index;
      const legend = cell('legend', 'Field ' + (index + 1));
      const label = cell('label', 'Drawing field', 'stack');
      const select = document.createElement('select');
      select.replaceChildren(new Option('Choose a field', ''), ...entries.map(([id, name]) => new Option(name, id)));
      if (part.field && !labels().has(part.field)) select.add(new Option(part.field.slice(7) + ' (unavailable)', part.field));
      select.value = part.field;
      select.addEventListener('change', () => {part.field = select.value; stale(); updatePreview();});
      label.append(select);
      card.append(legend, label);
      if (index) {
        const gapLabel = cell('label', 'Separator before this field', 'stack');
        const gap = document.createElement('input');
        gap.value = part.separator;
        gap.maxLength = 20;
        gap.placeholder = 'e.g. - or _ (leave blank for none)';
        gap.addEventListener('input', () => {part.separator = gap.value; stale(); updatePreview();});
        gapLabel.append(gap);
        card.append(gapLabel);
      }
      const move = (step, label) => button(label, () => {
        const to = index + step;
        [all[index].field, all[to].field] = [all[to].field, all[index].field];
        redraw(to, label);
      });
      const up = move(-1, 'Move up'), down = move(1, 'Move down');
      const remove = button('Remove field', () => {
        all.splice(index, 1);
        all[0].separator = '';
        redraw(Math.min(index, all.length - 1), 'Remove field');
      });
      up.disabled = index === 0; down.disabled = index === all.length - 1; remove.disabled = all.length <= 2;
      const actions = cell('div', '', 'toolbar');
      actions.append(up, down, remove);
      card.append(actions); panel.append(card);
    });
    const add = button('Add field', () => {
      draft.filenameParts.push({field:'', separator:' - '});
      redraw(draft.filenameParts.length - 1);
    });
    add.disabled = draft.filenameParts.length >= 12;
    updatePreview();
    panel.prepend(cell('p', 'Expected filename', 'hint'), preview, cell('p',
      'Uses the extracted or manually corrected values from that PDF, not the rules for those fields. The .pdf extension is ignored when comparing. Use separators exactly as intended, including spaces.', 'hint'));
    panel.append(add);
    return panel;
  }

  function renderRevisionFormat() {
    const panel = cell('div', '', 'stack');
    const config = draft.revisionFormat ??= { mode:'field', source:'status', stages:{} };
    const customFormats = config.customFormats ?? {};
    const styles = () => ({...revisionFormats,...Object.fromEntries(Object.entries(customFormats).map(([id,style])=>[id,{label:style.name || 'New format',example:style.mask || 'Enter mask'}]))});
    const heading = cell('label', 'How to choose the revision format', 'stack');
    const mode = document.createElement('select');
    mode.add(new Option('Use a mapped milestone or issue status', 'field'));
    mode.add(new Option('Use one format for every drawing in this profile', 'fixed'));
    mode.value = config.mode;
    mode.addEventListener('change', () => {
      config.mode = mode.value;
      config.format ??= 'decimal'; config.source ??= 'status'; config.stages ??= {};
      stale(); drawEditor();
      byId('inputs').querySelector('[data-revision-mode]')?.focus();
    });
    mode.dataset.revisionMode = '';
    heading.append(mode); panel.append(heading);
    const custom = cell('details','','revision-format-builder');
    custom.open = Object.keys(customFormats).length > 0;
    custom.append(cell('summary','Build custom revision formats'),cell('p',
      'Name a format and enter its mask. # = digit, @ = letter, ? = either; {N} = positive number without leading zeros; {A} = one or more letters. Other characters stay fixed. P## accepts P01 and P12; @ accepts A–Z; P{N} accepts P1 and P123. P##.## checks both parts but has no single sequence.', 'hint'));
    const refreshLabels = () => {
      for (const [id,style] of Object.entries(styles())) {
        const option = panel.querySelector('option[data-format-id="'+id+'"]');
        if (option) option.textContent = style.label + ' (' + style.example + ')';
        const stage = panel.querySelector('[data-stage-id="'+id+'"]');
        if (stage) { stage.querySelector('span').textContent=style.label+' stage values'; stage.querySelector('small').textContent='Allows '+style.example; }
      }
    };
    for (const [id,style] of Object.entries(customFormats)) {
      const row=cell('div','','revision-format-row');
      for (const [property,caption,placeholder] of [['name','Format name','e.g. Preliminary'],['mask','Format mask','e.g. P##']]) {
        const label=cell('label',caption,'stack'), input=document.createElement('input');
        input.value=style[property]; input.placeholder=placeholder; input.maxLength=property==='name'?80:60;
        input.addEventListener('input',()=>{style[property]=input.value;refreshLabels();stale();});
        label.append(input); row.append(label);
      }
      row.append(button('Remove format',()=>{delete customFormats[id];delete config.stages?.[id];if(config.format===id)config.format='decimal';stale();drawEditor();}));
      custom.append(row);
    }
    const add=button('+ Add revision format',()=>{
      let n=1;while(Object.hasOwn(customFormats,'custom-'+n))n++;
      const id='custom-'+n;config.customFormats=customFormats;customFormats[id]={name:'Custom '+n,mask:'P##'};
      if(config.mode==='fixed')config.format=id;
      stale();drawEditor();
    });
    add.disabled=Object.keys(customFormats).length>=50;custom.append(add);panel.append(custom);
    if (config.mode === 'fixed') {
      const label = cell('label', 'Revision format to require', 'stack');
      const input = document.createElement('select');
      for (const [id, style] of Object.entries(styles())) {const option=new Option(style.label + ' (' + style.example + ')', id);option.dataset.formatId=id;input.add(option);}
      input.value = config.format;
      input.addEventListener('change', () => { config.format = input.value; stale(); });
      label.append(input); panel.append(label);
    } else {
      const label = cell('label', 'Mapped milestone or issue-status field', 'stack');
      const source = document.createElement('select');
      const entries = [...labels()].filter(([id]) => isRuleField(id) && id !== 'revision');
      source.add(new Option('Choose a drawing field', ''));
      for (const [id, label] of entries) source.add(new Option(label, id));
      if (config.source && !entries.some(([id]) => id === config.source)) source.add(new Option('Unavailable: ' + config.source, config.source));
      source.value = config.source;
      source.addEventListener('change', () => { config.source = source.value; stale(); });
      label.append(source); panel.append(label,
        cell('p', 'Enter the exact values printed on your drawings, separated by commas. A blank or unrecognised stage is flagged, not guessed.', 'hint'));
      config.stages ??= {};
      for (const [id, style] of Object.entries(styles())) {
        const label = cell('label', '', 'stack'); label.dataset.stageId=id; label.append(cell('span',style.label+' stage values'));
        const input = document.createElement('input');
        input.value = (config.stages[id] ?? []).join(', ');
        input.placeholder = id === 'whole' ? 'e.g. Final IFC, As built' : 'e.g. ' + style.label;
        input.addEventListener('input', () => { config.stages[id] = input.value.split(','); stale(); });
        label.append(input, cell('small', 'Allows ' + style.example, 'hint')); panel.append(label);
      }
    }
    panel.append(cell('p', 'The three built-in presets reject leading zeros; custom # masks allow them. Use a separate sequence check to flag gaps.', 'hint'));
    return panel;
  }

  function drawRevisionTestControls(controls) {
    const addSample = label => {
      const caption = cell('label', label, 'stack');
      const input = document.createElement('input');
      caption.append(input); controls.push(caption);
      return input;
    };
    const current = addSample('Sample revision');
    const sequence = draft.kind === 'revisionSequence';
    const context = sequence ? addSample('Previous revision') : null;
    const stage = draft.revisionFormat?.mode === 'field' ? addSample('Sample milestone or status') : null;
    const run = () => {
      try {
        const rule = parseDrawingCheck(draft);
        const result = sequence ? revisionSequenceResult(current.value, context.value, rule.revisionFormat, stage?.value) :
          revisionFormatResult(rule.revisionFormat, current.value, stage?.value);
        byId('feedback').textContent = result.reason ? 'Not checked. ' + result.reason :
          result.issue ? (sequence ? 'Warning. ' : 'Fail. ') + result.issue : 'Pass.';
        if (!result.reason) sessionTest ||= 'Sample tested';
      } catch (err) { byId('feedback').textContent = err.message; }
    };
    for (const input of [current, context, stage].filter(Boolean)) {
      input.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); run(); } });
    }
    controls.push(button('Run sample test', run));
  }

  function drawEditor() {
    const options = checkOptions(draft.field);
    byId('kind').replaceChildren(...options.map(([id, label]) => new Option(label, id)));
    byId('kind').value = draft.kind;
    byId('kind').disabled = !draft.field;
    byId('subtitle').textContent = (draft.field && `${fieldName(draft)} · ${options.find(([id]) => id === draft.kind)?.[1] || 'Choose a rule'}`) || 'Choose a field and a rule.';
    const parts = [maskHelp];
    if (exampleFields.has(draft.field)) parts.push(renderExampleControls());
    if(isAdvancedFieldKind(draft.kind)){
      const advanced=cell('div','','stack');editAdvancedFieldCheck(advanced,draft,[...labels()].filter(([id])=>isRuleField(id)),stale);parts.push(advanced);
    }
    if(Object.hasOwn(advancedSetKinds,draft.kind))parts.push(renderAdvancedSetEditor({draft,fields:[...labels()].filter(([id])=>isRuleField(id)),changed:stale,redraw:drawEditor,cell,button,getChecks}));
    if (draft.kind === 'filenameComposition') parts.push(renderFilenameComposition());
    if (draft.kind === 'titlePattern') parts.push(renderTitlePattern());
    if (draft.kind === 'revisionFormat') parts.push(renderRevisionFormat());
    if (draft.kind === 'revisionSequence') { parts.push(cell('p', 'Compares against the matching drawing from the previous drawing set, or the previous row in mapped revision history if the latest row agrees with the title block. A gap within the same format warns; it does not block. If no comparison is possible, the check is not evaluated.', 'hint'));
      const selection=cell('label','Sequence format','stack'), mode=document.createElement('select');
      mode.add(new Option('Automatic (built-in formats)','auto'));mode.add(new Option('Choose or build a format','configured'));
      mode.value=draft.revisionFormat?'configured':'auto';
      mode.addEventListener('change',()=>{if(mode.value==='auto')delete draft.revisionFormat;else draft.revisionFormat={mode:'fixed',format:'decimal'};stale();drawEditor();});
      selection.append(mode);parts.push(selection);
      const existing=getChecks().filter(check=>check.kind==='revisionFormat');
      if(existing.length){const copy=cell('label','Reuse an existing revision format check','stack'),options=document.createElement('select');
        options.add(new Option('Choose a check to copy',''));existing.forEach((check,i)=>options.add(new Option(checkRuleSummary(check),String(i))));
        options.addEventListener('change',()=>{if(options.value!==''){draft.revisionFormat=structuredClone(existing[Number(options.value)].revisionFormat);stale();drawEditor();}});copy.append(options);parts.push(copy);}
      if(draft.revisionFormat)parts.push(renderRevisionFormat(),cell('p','The sequence uses this saved format. If you change the separate format check later, copy it again here. Multiple changing parts or mixed letters/digits are format-only.', 'hint'));
    }
    const setup = standardsMode ? '' : drawingCheckSetup(draft, getLayouts());
    if (setup) {
      const hint = cell('div', '', 'check-mapping-note');
      hint.append(cell('strong', setup),
        cell('p', 'Map the area and capture a reference in Step 1, then re-extract the drawings.'),
        button('Open Step 1 mapping', () => { if (close()) openMapping(draft.field); }));
      parts.push(hint);
    }
    if(draft.field==='pdfFolder')parts.push(cell('p','Folder paths are relative to the folder selected in Add PDFs. Example: Submission/Structural. Individually chosen files do not expose their folder path. Absolute network locations cannot be checked by this standalone tool.', 'hint'));
    if (['mask', 'allowed'].includes(draft.kind)) {
      const label = cell('label', draft.kind === 'mask' ? 'Format masks, separated by commas' : 'Allowed values, separated by commas', 'stack');
      const input = document.createElement('input');
      input.value = draft.values.join(', ');
      input.placeholder = draft.kind === 'mask' ? 'e.g. S-####, S-####-@@' : 'e.g. P01, P02, P03';
      input.addEventListener('input', () => { draft.values = input.value.split(','); stale(); });
      label.append(input);
      parts.push(label);
      if (draft.kind === 'mask') parts.push(cell('p', '# = digit · @ = letter · ? = letter or digit · trailing * = any suffix', 'hint'));
    }
    if (draft.kind === 'segments') {
      const preview = cell('code', '', 'check-format-preview');
      const editor = cell('div');
      const add = button('Add segment', () => {});
      function updateFormat() { preview.textContent = checkFormatPreview(draft.segments) || 'Add the first segment to preview the format.'; }
      editNumberSegments(editor, add, draft.segments, () => { updateFormat(); stale(); }, observed);
      updateFormat();
      parts.push(cell('p', 'Format preview', 'hint'), preview,
        cell('p', 'Set the separator for each boundary (for example “-” then “.”). Conditions can use one or more earlier segment codes. Use alternative formats, numeric ranges with exclusions, or joined parts when a floor prefix is optional.', 'hint'),
        editor, add);
    }
    byId('inputs').replaceChildren(...parts);
    const testControls = [];
    if (['revisionFormat','revisionSequence'].includes(draft.kind)) drawRevisionTestControls(testControls);
    else if (draft.field && sampleCheckKinds.has(draft.kind)) {
      const input = document.createElement('input');
      input.type = 'text';
      const caption = cell('label', 'Sample value', 'stack');
      caption.append(input);
      const test = () => {
        try {
          const issue = testDrawingCheck(parseDrawingCheck(draft), input.value);
          samples = [{ text: input.value, issue }, ...samples.filter(sample => sample.text !== input.value)];
          sessionTest ||= 'Sample tested';
          byId('feedback').textContent = issue ? `Fail. ${issue}` : 'Pass.';
          drawSampleResults();
        } catch (err) { byId('feedback').textContent = err.message; }
      };
      input.addEventListener('keydown', event => {
        if (event.key === 'Enter') { event.preventDefault(); test(); }
      });
      testControls.push(caption, button('Run sample test', test));
    } else testControls.push(cell('p', 'This rule uses extracted drawings rather than a typed sample.', 'hint'));
    if (canTestSetup() && exampleFields.has(draft.field) && sampleCheckKinds.has(draft.kind)) {
      const runSetup = button('Test setup PDF', async () => {
        const version = editorVersion;
        try {
          const rule = parseDrawingCheck(draft);
          runSetup.disabled = true;
          byId('feedback').textContent = 'Reading the setup PDF…';
          const { text, source } = await readSetup(rule.field);
          if (!dialog.open || version !== editorVersion) return;
          const issue = testDrawingCheck(rule, text);
          samples = [{ text, issue, source }, ...samples.filter(sample => sample.text !== text)];
          sessionTest ||= 'Setup PDF tested';
          byId('feedback').textContent = issue ? 'Fail. ' + issue : 'Pass.';
          drawSampleResults();
        } catch (err) {
          if (dialog.open && version === editorVersion) byId('feedback').textContent = err.message;
        } finally { runSetup.disabled = false; }
      });
      testControls.push(runSetup);
    }
    const runPack = button('Test on extracted drawings', () => {
      try {
        pack = evaluateDraftCheck(draft, getRows(), getChecks().filter((_, i) => i !== index),getCheckContext());
        packPage = 0;
        packType = pack.failed.length ? 'failed' : 'notEvaluated';
        sessionTest = pack.passed || pack.failed.length ? 'Drawing set tested' : 'No sheets evaluated';
        byId('feedback').textContent = '';
        drawPack();
      } catch (err) { byId('feedback').textContent = err.message; }
    });
    runPack.disabled = !draft.field || !getRows().length;
    testControls.push(runPack);
    if (!getRows().length) testControls.push(cell('p', standardsMode ? 'Test the PDF-dependent rules after mapping fields in a project.' : 'Extract drawings in Step 3 to test this rule on the drawing set.', 'hint'));
    byId('test-controls').replaceChildren(...testControls);
  }

  function open(at, duplicate = false, trigger = document.activeElement, field = '') {
    if (isBusy() || dialog.open || ((at == null || duplicate) && getChecks().length >= 100)) return;
    const source = at == null ? null : getChecks()[at];
    index = duplicate ? null : at;
    draft = source ? structuredClone(source) : newDrawingCheck();
    if (!source && field && labels().has(field)) {draft.field=field; if (['keyPlanPresence','northArrow'].includes(field)) draft.kind='exists';}
    original = JSON.stringify(draft);
    exampleText = '';
    maskHelp = makeMaskHelp();
    observed = new WeakMap();
    restore = trigger;
    restoreIndex = null;
    byId('title').textContent = duplicate ? 'Duplicate drawing check' : at == null ? 'Add drawing check' : 'Edit drawing check';
    const fields = labels();
    byId('field').replaceChildren(new Option('Choose a field', ''), ...[...fields].map(([id, label]) => new Option(label, id)));
    if (draft.field && !fields.has(draft.field)) byId('field').add(new Option(`${fieldName(draft)} (unavailable)`, draft.field));
    byId('field').value = draft.field;
    stale();
    drawEditor();
    dialog.showModal();
    byId('field').focus();
  }
  function close() {
    if (JSON.stringify(draft) !== original && !window.confirm('Discard unsaved changes to this check?')) return false;
    dialog.close();
    return true;
  }
  byId('field').addEventListener('change', event => {
    if (draft.kind === 'titlePattern') { draft.values = []; delete draft.titleEndingRequired; }
    if(draft.field!==event.target.value){delete draft.advanced;delete draft.setRule;}
    draft.field = event.target.value;
    exampleText = '';
    observed = new WeakMap();
    if (['keyPlanPresence', 'northArrow'].includes(draft.field)) draft.kind = 'exists';
    else if (!checkOptions(draft.field).some(([id]) => id === draft.kind)) draft.kind = 'required';
    stale(); drawEditor();
  });
  byId('kind').addEventListener('change', event => {
    if (draft.kind === 'titlePattern' || event.target.value === 'titlePattern') {
      draft.values = []; delete draft.titleEndingRequired;
    }
    if (draft.kind !== event.target.value){delete draft.revisionFormat;delete draft.advanced;delete draft.setRule;}
    draft.kind = event.target.value; stale(); drawEditor();
  });
  byId('form').addEventListener('submit', event => {
    event.preventDefault();
    if (isBusy()) return;
    try {
      const rule = parseDrawingCheck(draft);
      if (rule.kind === 'filenameComposition' && rule.filenameParts.some(part => !labels().has(part.field))) {
        throw new Error('Choose drawing fields that are available in this profile.');
      }
      if (rule.revisionFormat?.mode === 'field' && !labels().has(rule.revisionFormat.source)) {
        throw new Error('Choose a mapped milestone or issue-status field that is available in this profile.');
      }
      if([...checkDependencies(rule),...advancedFieldAllFields(rule)].some(id=>!labels().has(id)))throw new Error('Choose fields available in this profile.');
      if (!labels().has(rule.field)) throw new Error('Choose a field that is available in this profile.');
      const signature = drawingCheckKey(rule);
      const checks = getChecks();
      if (checks.some((check, i) => i !== index && key(check) === signature)) {
        throw new Error('This exact check already exists. Change the field or rule before saving a duplicate.');
      }
      if (index == null && checks.length >= 100) throw new Error('This profile already has 100 checks.');
      restoreIndex = index ?? checks.length;
      if (index == null) checks.push(rule); else checks[index] = rule;
      if (sessionTest) testNotes.set(signature, sessionTest);
      if (index == null) byId('search').value = '';
      draw(); changed();
      dialog.close();
    } catch (err) { showError(err.message); }
  });
  ui['add-check'].addEventListener('click', event => open(null, false, event.currentTarget));
  byId('search').addEventListener('input', draw);
  byId('close').addEventListener('click', close);
  byId('cancel').addEventListener('click', close);
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
  dialog.addEventListener('close', () => {
    const edited = restoreIndex == null ? null : list.querySelector(`[data-check-edit="${restoreIndex}"]`);
    (edited ?? (restore?.isConnected ? restore : ui['add-check'])).focus();
  });
  return { draw, openForField: field => open(null,false,ui['add-check'],field), clearTestNotes: () => testNotes.clear() };
}

