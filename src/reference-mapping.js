export const referenceFields = ['number', 'title', 'revision', 'status'];

export function parseReferenceMapping(value) {
  if (value == null) return null;
  const row = number => Number.isSafeInteger(number) && number > 0 && number <= 1048576;
  const { sheet, header, first, last } = value;
  if (typeof sheet !== 'string' || sheet.length > 31 || !row(header) || !row(first) ||
      first <= header || (last != null && (!row(last) || last < first))) {
    throw new Error('Choose a header row followed by a valid first and last data row.');
  }
  const columns = {};
  for (const field of referenceFields) {
    if (value.columns?.[field] == null) continue;
    const { index, heading } = value.columns[field];
    if (!Number.isSafeInteger(index) || index < 1 || index > 16384 || typeof heading !== 'string' || !heading.trim()) {
      throw new Error('Map each reference field to a column with a header.');
    }
    columns[field] = { index, heading: heading.trim().slice(0, 300) };
  }
  if (!columns.number) throw new Error('Map a drawing number column to match sheets against the register.');
  if (new Set(Object.values(columns).map(column => column.index)).size !== Object.keys(columns).length) {
    throw new Error('Map each reference field to a different column.');
  }
  return { sheet, header, first, last: last ?? null, columns };
}
