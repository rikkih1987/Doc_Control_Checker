import { canonical, checkOptions, metadataFields, parseDrawingCheck, testDrawingCheck, valueOf } from './checks.js';
import { checkFormatPreview, checkRuleSummary, drawingCheckKey, drawingCheckSetup, evaluateDraftCheck, newDrawingCheck, sampleCheckKinds } from './check-builder-model.js';
import { editNumberSegments } from './number-format-editor.js';

export function makeDrawingCheckBuilder({ ui, cell, button, getChecks, getFields, getRows, getLayouts, isBusy, changed, openMapping }) {
  const byId = id => ui[`drawing-check-${id}`];
  const dialog = byId('dialog');
  const list = ui['extra-checks'];
  const testNotes = new Map();
  let draft, original, index, restore, restoreIndex, samples, pack, packType, packPage, sessionTest;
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
      const setup = !fields.has(check.field) ? 'Field unavailable' : drawingCheckSetup(check, getLayouts());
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
    byId('samples').replaceChildren(...samples.slice(0, 8).map(({ text, issue }) => {
      const item = cell('li');
      const result = cell('strong', issue ? 'Fail' : 'Pass');
      result.dataset.result = issue ? 'fail' : 'pass';
      item.append(result, cell('code', text || '(blank)'), ...(issue ? [cell('p', issue, 'hint')] : []));
      return item;
    }));
  }

  function drawPack() {
    const root = byId('pack-result');
    root.hidden = !pack;
    if (!pack) { root.replaceChildren(); return; }
    const counts = cell('p', `${pack.passed} passed · ${pack.failed.length} failed · ${pack.notEvaluated.length} not evaluated`, 'check-pack-counts');
    counts.setAttribute('role', 'status');
    const failures = button(`Failed (${pack.failed.length})`, () => choose('failed'), { 'aria-pressed': String(packType === 'failed') });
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
    samples = [];
    pack = null;
    sessionTest = '';
    byId('feedback').textContent = '';
    showError();
    drawSampleResults();
    drawPack();
  }
  function drawEditor() {
    const options = checkOptions(draft.field);
    byId('kind').replaceChildren(...options.map(([id, label]) => new Option(label, id)));
    byId('kind').value = draft.kind;
    byId('kind').disabled = !draft.field;
    byId('subtitle').textContent = (draft.field && `${fieldName(draft)} · ${options.find(([id]) => id === draft.kind)?.[1] || 'Choose a rule'}`) || 'Choose a field and a rule.';
    const parts = [];
    const setup = drawingCheckSetup(draft, getLayouts());
    if (setup) {
      const hint = cell('div', '', 'check-mapping-note');
      hint.append(cell('strong', setup),
        cell('p', 'Map the area and capture a reference in Step 1, then re-extract the drawings.'),
        button('Open Step 1 mapping', () => { if (close()) openMapping(draft.field); }));
      parts.push(hint);
    }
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
      editNumberSegments(editor, add, draft.segments, () => { updateFormat(); stale(); });
      updateFormat();
      parts.push(cell('p', 'Format preview', 'hint'), preview,
        cell('p', 'Set the separator for each boundary (for example “-” then “.”). A conditional rule uses an earlier segment’s base code; otherwise the default rule applies.', 'hint'),
        editor, add);
    }
    byId('inputs').replaceChildren(...parts);
    const testControls = [];
    if (draft.field && sampleCheckKinds.has(draft.kind)) {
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
    const runPack = button('Test on extracted drawings', () => {
      try {
        pack = evaluateDraftCheck(draft, getRows(), getChecks().filter((_, i) => i !== index));
        packPage = 0;
        packType = pack.failed.length ? 'failed' : 'notEvaluated';
        sessionTest = pack.passed || pack.failed.length ? 'Drawing set tested' : 'No sheets evaluated';
        byId('feedback').textContent = '';
        drawPack();
      } catch (err) { byId('feedback').textContent = err.message; }
    });
    runPack.disabled = !draft.field || !getRows().length;
    testControls.push(runPack);
    if (!getRows().length) testControls.push(cell('p', 'Extract drawings in Step 3 to test this rule on the drawing set.', 'hint'));
    byId('test-controls').replaceChildren(...testControls);
  }

  function open(at, duplicate = false, trigger = document.activeElement) {
    if (isBusy() || dialog.open || ((at == null || duplicate) && getChecks().length >= 100)) return;
    const source = at == null ? null : getChecks()[at];
    index = duplicate ? null : at;
    draft = source ? structuredClone(source) : newDrawingCheck();
    original = JSON.stringify(draft);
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
    draft.field = event.target.value;
    if (['keyPlanPresence', 'northArrow'].includes(draft.field)) draft.kind = 'exists';
    else if (!checkOptions(draft.field).some(([id]) => id === draft.kind)) draft.kind = 'required';
    stale(); drawEditor();
  });
  byId('kind').addEventListener('change', event => { draft.kind = event.target.value; stale(); drawEditor(); });
  byId('form').addEventListener('submit', event => {
    event.preventDefault();
    if (isBusy()) return;
    try {
      const rule = parseDrawingCheck(draft);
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
  return { draw, clearTestNotes: () => testNotes.clear() };
}
