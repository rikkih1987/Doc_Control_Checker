import { parseRules } from './checks.js';

export function exportColumnDraft(settings, fields) {
  const columns = settings.columns.map(column => ({ ...column }));
  if (!settings.columnsConfigured) {
    for (const [id, label] of fields) {
      if (!columns.some(column => column.id === id)) columns.push({ id, label });
    }
  }
  return columns;
}

export function makeManageExports({ ui, getFields, getSettings, saveSettings, isBusy, isShared }) {
  const dialog = ui['manage-exports-dialog'];
  const list = ui['column-settings'];
  const picker = ui['column-field'];
  const add = ui['add-column'];
  const mode = ui['export-columns-mode'];
  const status = ui['export-columns-status'];
  let draft = [], original, changed = false, configured = false;
  const canEdit = () => !isBusy() && !isShared();
  const updatePicker = () => { add.disabled = !canEdit() || !picker.value; };

  function draw() {
    const fields = getFields();
    const editable = canEdit();
    list.replaceChildren(...draft.map(({ id, label }, index) => {
      const source = fields.get(id) ?? (id.startsWith('custom:') ? id.slice(7) : id);
      const row = document.createElement('div');
      row.className = 'column-option';
      const title = document.createElement('label');
      title.textContent = source;
      const input = document.createElement('input');
      input.value = label;
      input.maxLength = 80;
      input.disabled = !editable;
      input.setAttribute('aria-label', `Export heading for ${source}`);
      input.addEventListener('input', () => {
        if (!canEdit()) return;
        draft[index].label = input.value;
        configured = changed = true;
        status.textContent = '';
      });
      title.append(input);
      const control = (text, ariaLabel, callback, disabled = false) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = text;
        btn.setAttribute('aria-label', ariaLabel);
        btn.disabled = !editable || disabled;
        btn.addEventListener('click', () => {
          if (!canEdit()) return;
          configured = changed = true;
          status.textContent = '';
          callback();
        });
        return btn;
      };
      const move = offset => {
        const other = index + offset;
        [draft[index], draft[other]] = [draft[other], draft[index]];
        draw();
        list.children[other]?.querySelector('input')?.focus();
      };
      const up = control('↑', `Move ${source} up`, () => move(-1), index === 0);
      const down = control('↓', `Move ${source} down`, () => move(1), index === draft.length - 1);
      const remove = control('×', `Remove ${source} export column`, () => {
        draft.splice(index, 1);
        draw();
        (list.children[index] ?? list.lastElementChild)?.querySelector('input')?.focus();
      });
      remove.className = 'destructive-action';
      row.append(title, up, down, remove);
      return row;
    }));
    if (!draft.length) {
      const empty = document.createElement('p');
      empty.className = 'hint';
      empty.textContent = 'No drawing fields selected. The register metadata will still be exported.';
      list.append(empty);
    }
    picker.replaceChildren(new Option('Choose a field', ''), ...[...fields]
      .filter(([id]) => !draft.some(column => column.id === id)).map(([id, label]) => new Option(label, id)));
    picker.disabled = !editable || picker.options.length < 2;
    updatePicker();
    mode.textContent = !editable ? 'Shared review uses the published export columns. They cannot be changed here.' :
      configured ? 'Custom columns. Register metadata and check results are included separately.' :
        'Default columns include mapped custom fields automatically. Register metadata and check results are included separately.';
    ui['export-columns-options'].hidden = !editable;
    ui['save-export-columns'].hidden = !editable;
    ui['cancel-export-columns'].textContent = editable ? 'Cancel' : 'Close';
  }

  ui['manage-exports'].addEventListener('click', () => {
    if (isBusy() || dialog.open) return;
    const settings = getSettings();
    original = { columns: settings.columns.map(column => ({ ...column })), columnsConfigured: settings.columnsConfigured };
    configured = original.columnsConfigured;
    changed = false;
    draft = exportColumnDraft(original, getFields());
    status.textContent = '';
    draw();
    dialog.showModal();
  });
  picker.addEventListener('change', updatePicker);
  add.addEventListener('click', () => {
    if (!canEdit()) return;
    const id = picker.value, label = getFields().get(id);
    if (!label || draft.some(column => column.id === id)) return;
    draft.push({ id, label });
    configured = changed = true;
    status.textContent = '';
    draw();
    list.lastElementChild?.querySelector('input')?.focus();
  });
  ui['reset-export-columns'].addEventListener('click', () => {
    if (!canEdit()) return;
    draft = exportColumnDraft(parseRules(), getFields());
    configured = false;
    changed = true;
    status.textContent = '';
    draw();
  });
  ui['cancel-export-columns'].addEventListener('click', () => dialog.close());
  ui['manage-exports-form'].addEventListener('submit', event => {
    event.preventDefault();
    if (!canEdit()) return;
    try {
      const settings = !changed ? original : configured
        ? { columns: draft, columnsConfigured: true }
        : { columns: parseRules().columns, columnsConfigured: false };
      if (saveSettings(settings) !== false) dialog.close();
    } catch (error) { status.textContent = error.message; }
  });
  dialog.addEventListener('close', () => ui['manage-exports'].focus());
}
