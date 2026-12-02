import { canonical, fields, valueOf } from './checks.js';

export const comparisonOutcomes = {
  missing: { group: 'not-found', label: 'Drawing missing from PDFs' },
  unexpected: { group: 'not-found', label: 'Drawing missing from reference' },
  missingValue: { group: 'not-found', label: 'Value missing from PDF' },
  discrepancy: { group: 'inconsistent', label: 'Values differ' },
  pending: { group: 'review', label: 'Still to confirm' },
  duplicate: { group: 'review', label: 'Duplicate drawing number' },
  unidentified: { group: 'review', label: 'Drawing number unread' },
  matched: { group: 'matches', label: 'Match' },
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
      for (const { id, label } of fields) {
        if (reference[id] === undefined) continue;
        const expectedValue = reference[id];
        const extracted = valueOf(row, id);
        const referenceText = canonical(expectedValue);
        const extractedText = canonical(extracted);
        if (!referenceText && !extractedText) continue;
        const kind = referenceText === extractedText ? 'matched' : extractedText ? 'discrepancy' : 'missingValue';
        entries.push({ kind, row, number, field: id, label, expected: expectedValue, extracted });
      }
    }
  }

  for (const [key, reference] of expected) {
    if (current.has(key)) continue;
    entries.push({ kind: pending || unidentified ? 'pending' : 'missing', number: reference.number,
      field: 'number', label: 'Drawing number', expected: reference.number, extracted: '' });
  }
  const order = Object.keys(comparisonOutcomes);
  entries.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  return { entries, unidentified };
}
