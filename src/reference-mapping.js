// Browsers expose a file name, not the full path from the local picker. Keep only
// this display label in profiles and backups. Never persist a URL or link token.
export function referenceFileLabel(value) {
  if (typeof value !== 'string') return '';
  const name = value.trim();
  if (!name || name.length > 255 || /[\\/:\x00-\x1f\x7f]/u.test(name) || !/\.(xlsx|csv)$/iu.test(name)) return '';
  return name;
}

export const comparisonModes = {
  normalised: 'Ignore case and extra spacing',
  exact: 'Exact text',
  compact: 'Ignore all whitespace and case',
};

export const referenceFieldKey = key => referenceFields.includes(key) || /^custom:.{1,80}$/u.test(key);

export const referenceFields = ['number', 'title', 'revision', 'status'];

export function parseReferenceMapping(value) {
  if (value == null) return null;
  const row = number => Number.isSafeInteger(number) && number > 0 && number <= 1048576;
  const { sheet, header, first, last } = value;
  if (typeof sheet !== 'string' || sheet.length > 31 || !row(header) || !row(first) ||
      first <= header || (last != null && (!row(last) || last < first))) {
    throw new Error('Choose a header row followed by a valid first and last data row.');
  }
  const parseColumn = ({ index, heading } = {}) => {
    if (!Number.isSafeInteger(index) || index < 1 || index > 16384 || typeof heading !== 'string' || !heading.trim()) {
      throw new Error('Choose a reference column with a header.');
    }
    return { index, heading: heading.trim().slice(0, 300) };
  };
  const columns = Object.fromEntries(Object.entries(value.columns ?? {}).filter(([field]) => referenceFieldKey(field)).map(([field, column]) => {
    const parsed = parseColumn(column ?? undefined);
    if (field.startsWith('custom:') && typeof column.label === 'string') parsed.label = column.label.trim().slice(0, 80);
    if (field !== 'number' && Object.hasOwn(comparisonModes, column.mode)) parsed.mode = column.mode;
    return [field, parsed];
  }));
  if (!columns.number) throw new Error('Map a drawing number column to match sheets against the register.');
  if (new Set(Object.values(columns).map(column => column.index)).size !== Object.keys(columns).length) {
    throw new Error('Map each reference field to a different column.');
  }
  let scope = null;
  if (value.scope != null) {
    const allowed = [...new Set((Array.isArray(value.scope.values) ? value.scope.values : [])
      .filter(value => typeof value === 'string').map(value => value.trim().slice(0, 300)).filter(Boolean))].slice(0, 100);
    if (!allowed.length) throw new Error('Enter at least one value for the reference register scope.');
    scope = { ...parseColumn(value.scope), values: allowed };
  }
  const sourceFile = referenceFileLabel(value.sourceFile);
  return { sheet, header, first, last: last ?? null, columns, scope, ...(sourceFile ? { sourceFile } : {}) };
}
