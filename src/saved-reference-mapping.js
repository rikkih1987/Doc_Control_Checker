import { comparisonModes } from './reference-mapping.js';

export function referenceColumnLetter(index) {
  let label = '';
  while (index > 0) {
    index--;
    label = String.fromCharCode(65 + index % 26) + label;
    index = Math.floor(index / 26);
  }
  return label;
}

function columnDescription(column) {
  return `${referenceColumnLetter(column.index)} · ${column.heading} (column ${column.index})`;
}

export function savedReferenceMappingDetails(mapping, fieldLabels) {
  const labels = new Map(fieldLabels);
  for (const [id, column] of Object.entries(mapping.columns)) {
    if (!labels.has(id)) labels.set(id, column.label || id.replace(/^custom:/u, ''));
  }
  return {
    setup: [
      ['Mapped file', mapping.sourceFile || 'Not recorded for this mapping'],
      ['Worksheet', mapping.sheet || 'Default worksheet'],
      ['Header row', String(mapping.header)],
      ['First data row', String(mapping.first)],
      ['Last data row', mapping.last === null ? 'End of worksheet' : String(mapping.last)],
    ],
    fields: [...labels].map(([id, label]) => {
      const column = mapping.columns[id];
      return [label, column ? columnDescription(column) : 'Skip this field',
        !column ? '—' : id === 'number' ? 'Drawing number match' : comparisonModes[column.mode] || comparisonModes.normalised];
    }),
    scope: mapping.scope ? columnDescription(mapping.scope) : 'All selected rows',
    values: mapping.scope?.values ?? [],
  };
}

export function drawSavedReferenceMapping(status, mapping, fieldLabels) {
  let details = status.nextElementSibling;
  if (!details?.matches('#saved-reference-mapping')) {
    if (!mapping) return;
    details = status.ownerDocument.createElement('details');
    details.id = 'saved-reference-mapping';
    details.className = 'section-card';
    const summary = status.ownerDocument.createElement('summary');
    summary.className = 'section-heading';
    summary.textContent = 'Saved mapping';
    details.append(summary, status.ownerDocument.createElement('div'));
    status.after(details);
  }
  details.hidden = !mapping;
  const body = details.lastElementChild;
  if (!mapping) {
    details.open = false;
    body.replaceChildren();
    delete details.dataset.mapping;
    return;
  }
  const saved = savedReferenceMappingDetails(mapping, fieldLabels);
  const key = JSON.stringify(saved);
  if (key === details.dataset.mapping) return;
  details.dataset.mapping = key;

  function el(tag, text, className) {
    const node = status.ownerDocument.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  const note = el('p', 'Saved project settings. Choose or reconnect a register to edit the mapping and preview its rows.', 'hint');
  const setup = el('dl');
  for (const [label, value] of saved.setup) {
    const item = el('div', undefined, 'reference-field');
    item.append(el('dt', label), el('dd', value));
    setup.append(item);
  }
  const table = el('table');
  const header = el('tr');
  for (const label of ['Drawing field', 'Reference column', 'Comparison mode']) {
    const heading = el('th', label);
    heading.scope = 'col';
    header.append(heading);
  }
  const thead = el('thead');
  thead.append(header);
  const fields = el('tbody');
  for (const row of saved.fields) {
    const tr = el('tr');
    const heading = el('th', row[0]);
    heading.scope = 'row';
    tr.append(heading, ...row.slice(1).map(value => el('td', value)));
    fields.append(tr);
  }
  table.append(thead, fields);

  const scope = el('fieldset');
  scope.append(el('legend', 'Reference register scope'));
  const settings = el('dl');
  const scopeColumn = el('div', undefined, 'reference-field');
  scopeColumn.append(el('dt', 'Scope column'), el('dd', saved.scope));
  const included = el('div', undefined, 'reference-field');
  included.append(el('dt', 'Include these values'));
  const values = el('dd');
  if (saved.values.length) {
    const list = el('ul');
    for (const value of saved.values) list.append(el('li', value));
    values.append(list);
  } else {
    values.textContent = 'No filter';
  }
  included.append(values);
  settings.append(scopeColumn, included);
  scope.append(settings);
  body.replaceChildren(note, setup, table, scope);
}
