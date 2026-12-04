let sequence = 0;
export function el(tag, text = '', className = '') {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}
export function action(text, handler, className) {
  const node = el('button', text, className);
  node.type = 'button';
  node.addEventListener('click', handler);
  return node;
}
export function group(...nodes) {
  const node = el('div', '', 'actions');
  node.append(...nodes);
  return node;
}
export function field(text, control) {
  const node = el('label', text, 'stack');
  node.append(control);
  return node;
}
export function createManagementDialog(title, description, id) {
  const dialog = el('dialog', '', 'management-dialog');
  if (id) dialog.id = id;
  const layout = el('div', '', 'management-layout');
  const head = el('header', '', 'management-header');
  const heading = el('h2', title);
  heading.id = `management-title-${++sequence}`;
  dialog.setAttribute('aria-labelledby', heading.id);
  const close = action('×', () => dialog.dispatchEvent(new Event('cancel', {cancelable:true})));
  close.setAttribute('aria-label', 'Close dialog');
  const intro = el('div');
  intro.append(heading, el('p', description, 'hint'));
  const body = el('div', '', 'management-body');
  const status = el('p', '', 'management-status');
  status.setAttribute('role', 'status');
  const footer = el('footer', '', 'management-footer');
  head.append(intro, close);
  layout.append(head, body, status, footer);
  dialog.append(layout);
  dialog.addEventListener('close', () => dialog.remove(), {once:true});
  return { dialog, body, footer, status, close, show() {
    document.body.append(dialog);
    dialog.showModal();
  } };
}

export function parseCsvRows(text) {
  const raw = String(text).replace(/^\uFEFF/, '');
  const sample = raw.split(/\r?\n/, 1)[0];
  const unquoted = sample.replace(/"(?:[^"]|"")*"/g, '');
  const delimiter = unquoted.includes('\t') ? '\t' : unquoted.includes(';') && !unquoted.includes(',') ? ';' : ',';
  const rows = [];
  let row = [], value = '', quoted = false, closed = false;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (quoted) {
      if (ch !== '"') value += ch;
      else if (raw[i + 1] === '"') { value += '"'; i++; }
      else { quoted = false; closed = true; }
    } else if (ch === delimiter || ch === '\n' || ch === '\r') {
      row.push(value.trim()); value = ''; closed = false;
      if (ch !== delimiter) {
        if (ch === '\r' && raw[i + 1] === '\n') i++;
        if (row.some(Boolean)) rows.push(row);
        row = [];
      }
    } else if (closed) {
      if (!/\s/.test(ch)) throw new Error('Check the CSV: unexpected text after a quoted field.');
    } else if (ch === '"' && !value.trim()) { quoted = true; value = ''; }
    else value += ch;
  }
  if (quoted) throw new Error('Check the CSV: a quoted field was not closed.');
  row.push(value.trim());
  if (row.some(Boolean)) rows.push(row);
  return rows;
}

export function previewList(values, existing, {key, validate, limit = Infinity}) {
  const original = new Set(existing.map(key)), accepted = new Set();
  return values.map(raw => {
    const value = raw.trim();
    if (!value) return {value, note:'Blank'};
    const error = validate(value);
    if (error) return {value, note:error};
    const id = key(value);
    if (original.has(id)) return {value, note:'Already listed'};
    if (accepted.has(id)) return {value, note:'Duplicate in this import'};
    if (accepted.size + existing.length >= limit) return {value, note:`Limit of ${limit} reached`};
    accepted.add(id);
    return {value, note:''};
  });
}

export function openListDialog({
  id, title, description, initial, item, inputLabel = item, addEntryLabel = 'Add entry', columns = [item], display = value => [value],
  textOf = value => value, makeEntry = value => value, key, validate,
  reservedKeys = () => [], limit = Infinity, saveLabel, onSave, onClose,
  getRowAction, hiddenRow, showHiddenLabel = 'Show inactive', setup, additionalDirty = () => false, readOnly = false, csv = false,
}) {
  const {dialog, body, footer, status, close, show} = createManagementDialog(title, description, id);
  let rows = initial.map(value => typeof value === 'object' ? {...value} : value);
  let mode = '', index = -1, page = 0, saving = false, pasted = false, includeHidden = false;
  const keyOf = typeof key === 'function' ? key : value => value.toLowerCase();
  const keysExcept = exclude => rows.filter((_, i) => i !== exclude).map(textOf).concat(reservedKeys());
  const dirty = () => JSON.stringify(rows) !== JSON.stringify(initial) || pasted || additionalDirty();
  const requestClose = () => {
    if (!saving && (!dirty() || window.confirm('Discard the unsaved list changes?'))) dialog.close();
  };
  dialog.addEventListener('cancel', event => { event.preventDefault(); requestClose(); });
  if (onClose) dialog.addEventListener('close', onClose, {once:true});
  function resetEdit() { mode = ''; index = -1; pasted = false; editor.replaceChildren(); }
  const search = el('input'); search.type = 'search'; search.placeholder = 'Search…'; search.setAttribute('aria-label', `Search ${title.toLowerCase()}`);
  const editor = el('div', '', 'management-editor');
  const results = el('div');
  const count = el('span', '', 'hint');
  count.setAttribute('aria-live', 'polite');
  const add = action(`+ Add ${item.toLowerCase()}`, () => edit(-1), 'primary');
  const paste = action('Paste list', () => bulk(), '');
  const file = el('input'); file.type = 'file'; file.accept = '.csv,text/csv'; file.hidden = true;
  const importer = action('Import CSV', () => file.click());
  const bar = el('div', '', 'management-toolbar');
  const showHidden = action(showHiddenLabel, () => { includeHidden = !includeHidden; page = 0; draw(); });
  bar.append(search, group(...(hiddenRow ? [showHidden] : []), ...(readOnly ? [] : [...(csv ? [importer] : []), paste, add]), file));
  const optional = setup?.({change() { draw(); }});
  body.append(...(optional ? [optional] : []), bar, editor, results);
  const save = action(saveLabel, async () => {
    if (saving || mode) return;
    saving = true; close.disabled = cancel.disabled = save.disabled = true;
    body.inert = true;
    status.textContent = 'Saving…';
    try {
      if (await onSave(rows) === false) { status.textContent = 'Changes not saved. Refresh the shared review before retrying.'; return; }
      dialog.close();
    } catch (error) { status.textContent = error.message; }
    finally {
      saving = false; body.inert = false;
      close.disabled = cancel.disabled = save.disabled = false;
    }
  }, 'primary');
  const cancel = action(readOnly ? 'Done' : 'Cancel', requestClose);
  footer.append(count, group(cancel, ...(readOnly ? [] : [save])));

  function draw() {
    add.disabled = rows.length >= limit;
    save.disabled = Boolean(mode) || saving;
    const term = search.value.toLowerCase().trim();
    const matching = rows.map((row, i) => ({row,i})).filter(({row}) =>
      (includeHidden || !hiddenRow?.(row)) && display(row).join(' ').toLowerCase().includes(term));
    showHidden.setAttribute('aria-pressed',String(includeHidden));
    const pages = Math.max(1, Math.ceil(matching.length / 30));
    page = Math.min(page, pages - 1);
    count.textContent = term || matching.length !== rows.length ? `${matching.length} shown · ${rows.length} entries` : `${rows.length} ${rows.length === 1 ? 'entry' : 'entries'}`;
    const table = el('table');
    const head = el('thead'), tr = el('tr'), tbody = el('tbody');
    tr.append(...columns.map(s => el('th', s)), ...(!readOnly ? [el('th','Actions')] : []));
    head.append(tr); table.append(head, tbody);
    for (const {row,i} of matching.slice(page * 30, (page + 1) * 30)) {
      const line = el('tr');
      line.append(...display(row).map(s => el('td', s)));
      if (!readOnly) {
        const actions = el('td');
        const custom = getRowAction?.(row, next => { rows[i] = next; draw(); });
        actions.append(group(action('Edit', () => edit(i)), custom ?? action('Remove', () => {
          if (index === i) resetEdit();
          else if (index > i) index--;
          rows.splice(i,1); draw(); search.focus();
        })));
        line.append(actions);
      }
      tbody.append(line);
    }
    const wrap = el('div', '', 'management-table'); wrap.append(table);
    const prev = action('Previous', () => { page--; draw(); search.focus(); }); prev.disabled = !page;
    const next = action('Next', () => { page++; draw(); search.focus(); }); next.disabled = page + 1 >= pages;
    results.replaceChildren(matching.length ? wrap : el('p', term ? 'No matching entries.' : 'No entries yet.', 'hint'),
      ...(pages > 1 ? [group(prev, el('span', `Page ${page + 1} of ${pages}`, 'hint'), next)] : []));
  }
  search.addEventListener('input', () => { page = 0; draw(); });
  function edit(i) {
    if (pasted && !window.confirm('Discard the current entry or paste preview?')) return;
    resetEdit();
    mode = 'edit'; index = i;
    const input = el('input'); input.value = i < 0 ? '' : textOf(rows[i]);
    const warning = el('p', '', 'review'); warning.setAttribute('role','status');
    const apply = () => {
      const value = input.value.trim();
      const error = !value ? `Enter a ${item.toLowerCase()}.` : validate(value) ||
        (keysExcept(i).some(existing => keyOf(existing) === keyOf(value)) ? 'This entry is already listed.' : '');
      if (error) { warning.textContent = error; input.focus(); return; }
      try {
        if (i < 0) rows.unshift(makeEntry(value)); else rows[i] = makeEntry(value, rows[i]);
      } catch (error) {
        warning.textContent = error.message || 'This entry could not be added.';
        input.focus();
        return;
      }
      resetEdit(); search.value = ''; page = 0; draw(); add.focus();
    };
    input.addEventListener('input', () => { pasted = true; warning.textContent = ''; });
    input.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); apply(); } });
    editor.append(field(inputLabel, input), warning, group(action('Cancel entry', () => {resetEdit(); draw(); add.focus();}),
      action(i < 0 ? addEntryLabel : 'Apply edit', apply, 'primary')));
    draw(); input.focus(); input.select();
  }

  function bulk(content, csvMode = false) {
    if (pasted && !window.confirm('Discard the current entry or paste preview?')) return;
    resetEdit(); mode = 'paste';
    const input = el('textarea'); input.rows = 4; input.placeholder = 'Paste a column or list here';
    input.value = content ?? '';
    pasted = Boolean(input.value.trim());
    const warning = el('p', '', 'hint'); warning.setAttribute('role', 'status');
    const preview = el('div', '', 'management-preview');
    const column = el('select'); column.setAttribute('aria-label', 'CSV column');
    const header = el('input'); header.type = 'checkbox';
    const csvOptions = group(field('CSV column', column), field('Skip header row', header));
    csvOptions.hidden = !csvMode;
    let entries = [];
    function update(reset = false) {
      entries = [];
      try {
        if (input.value.length > 1_000_000) throw new Error('Use a list smaller than 1 MB, or split it into batches.');
        let values;
        if (csvMode) {
          const data = parseCsvRows(input.value);
          const width = data.reduce((max, row) => Math.max(max, row.length), 1);
          if (width > 100) throw new Error('Choose a CSV with at most 100 columns.');
          if (reset) {
            column.replaceChildren(...Array.from({length:width}, (_, i) => new Option(`Column ${i + 1}${data[0]?.[i] ? ' · ' + data[0][i].slice(0,60) : ''}`, i)));
            header.checked = /^(pdf( file)? ?name|file ?name|drawing( file)? ?name|expected (drawing|pdf))$/i.test(data[0]?.[0] ?? '');
          }
          values = data.slice(header.checked ? 1 : 0).map(row => row[Number(column.value)] ?? '');
        } else values = input.value.split(/\r\n|\r|\n/).map(line => line.split('\t')[0]).filter(line => line.trim());
        const checked = previewList(values, keysExcept(-1), {key:keyOf, validate, limit:limit + reservedKeys().length});
        entries = checked.filter(row => !row.note).map(row => row.value);
        warning.textContent = `${entries.length} ready · ${checked.length - entries.length} skipped` + (checked.length > 12 ? ' · Preview shows the first 12 entries' : '');
        const table = el('table'), tbody = el('tbody');
        for (const {value,note} of checked.slice(0,12)) {
          const row = el('tr'); row.append(el('td', value || 'Blank'), el('td', note || 'Ready to add', note ? 'review' : '')); tbody.append(row);
        }
        table.append(tbody);
        preview.replaceChildren(...(checked.length ? [table] : []));
      } catch (error) { warning.textContent = error.message; preview.replaceChildren(); }
      accept.textContent = `Add ${entries.length} valid ${entries.length === 1 ? 'entry' : 'entries'}`;
      accept.disabled = !entries.length;
    }
    const accept = action('', () => {
      try { rows.unshift(...entries.map(value => makeEntry(value))); }
      catch (error) {
        warning.textContent = error.message || 'The list could not be added.';
        return;
      }
      resetEdit(); search.value = ''; page = 0; draw(); paste.focus();
    }, 'primary');
    input.addEventListener('input', () => { pasted = Boolean(input.value.trim()); update(true); });
    column.addEventListener('change', () => update());
    header.addEventListener('change', () => update());
    editor.append(field(csvMode ? 'Preview CSV import' : 'Paste a column or list', input), csvOptions, warning, preview,
      group(action('Cancel preview', () => {resetEdit(); draw(); paste.focus();}), accept));
    update(true); draw(); input.focus();
  }
  file.addEventListener('change', async () => {
    const value = file.files[0]; file.value = '';
    if (!value) return;
    try {
      if (value.size > 1_000_000) throw new Error('Choose a CSV smaller than 1 MB, or split it into batches.');
      const content = await value.text();
      if (dialog.open) bulk(content, true);
    } catch (error) { status.textContent = error.message; }
  });
  draw(); show(); search.focus();
  return dialog;
}
