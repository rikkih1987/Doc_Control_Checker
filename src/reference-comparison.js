import { canonical, fields, valueOf } from './checks.js';

export const comparisonLabels = {
  discrepancy: 'Field discrepancy',
  unexpected: 'Unexpected drawing',
  missing: 'Missing from pack',
  pending: 'Expected · not yet confirmed',
  duplicate: 'Duplicate drawing number',
  unidentified: 'Drawing number unread',
  matched: 'Matches register',
};

export function compareAgainstReference(rows, baseline, pending = 0) {
  const current = new Map();
  const expected = new Map((baseline ?? []).map(row => [canonical(row.number), row]));
  let unidentified = 0;
  const entries = [];
  for (const row of rows) {
    const number = canonical(valueOf(row, 'number'));
    if (!number) {
      unidentified++;
      entries.push({ kind: 'unidentified', row, number: '', field: 'number',
        label: 'Drawing number', expected: '', extracted: '' });
      continue;
    }
    const group = current.get(number) ?? [];
    group.push(row);
    current.set(number, group);
  }

  for (const [key, sheets] of current) {
    const reference = expected.get(key);
    const row = sheets[0];
    const number = valueOf(row, 'number');
    if (sheets.length > 1) {
      for (const duplicate of sheets) {
        entries.push({ kind: 'duplicate', row: duplicate, number, field: 'number', label: 'Drawing number',
          expected: reference?.number ?? '', extracted: `${sheets.length} sheets use this number` });
      }
    } else if (!reference) {
      entries.push({ kind: 'unexpected', row, number, field: 'number', label: 'Drawing number', expected: '', extracted: number });
    } else {
      const changes = fields.filter(({ id }) => id !== 'number' && reference[id] !== undefined &&
        canonical(reference[id]) !== canonical(valueOf(row, id)));
      if (!changes.length) entries.push({ kind: 'matched', row, number, field: 'number', label: '', expected: '', extracted: '' });
      for (const { id, label } of changes) {
        entries.push({ kind: 'discrepancy', row, number, field: id, label, expected: reference[id], extracted: valueOf(row, id) });
      }
    }
  }

  for (const [key, reference] of expected) {
    if (current.has(key)) continue;
    entries.push({ kind: pending || unidentified ? 'pending' : 'missing', number: reference.number,
      field: 'number', label: 'Drawing number', expected: reference.number, extracted: '' });
  }
  const order = Object.keys(comparisonLabels);
  entries.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  return { entries, unidentified };
}
