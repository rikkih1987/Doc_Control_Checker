import { canonical, fields, valueOf } from './checks.js';

export const comparisonOutcomes = {
  missing: { group: 'not-found', label: 'Drawing missing from PDFs' },
  unexpected: { group: 'not-found', label: 'Drawing missing from reference' },
  missingValue: { group: 'not-found', label: 'Value missing from PDF' },
  discrepancy: { group: 'inconsistent', label: 'Values differ' },
  pending: { group: 'review', label: 'Still to confirm' },
  duplicateReference: { group: 'review', label: 'Duplicate in reference register' },
  duplicate: { group: 'review', label: 'Duplicate drawing number' },
  unidentified: { group: 'review', label: 'Drawing number unread' },
  matched: { group: 'matches', label: 'Match' },
};

export function groupReferenceRows(baseline) {
  const groups = new Map();
  for (const row of baseline ?? []) {
    const key = canonical(row.number);
    const group = groups.get(key) ?? [];
    group.push(row);
    groups.set(key, group);
  }
  return groups;
}

export function compareAgainstReference(rows, baseline, pending = 0) {
  const current = new Map();
  const expected = groupReferenceRows(baseline);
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
    const references = expected.get(key);
    const reference = references?.length === 1 ? references[0] : undefined;
    const row = sheets[0];
    const number = valueOf(row, 'number');
    if (sheets.length > 1) {
      for (const duplicate of sheets) {
        entries.push({ kind: 'duplicate', row: duplicate, number, field: 'number', label: 'Drawing number',
          expected: reference?.number ?? '', extracted: `${sheets.length} sheets use this number` });
      }
    } else if (!references) {
      entries.push({ kind: 'unexpected', row, number, field: 'number', label: 'Drawing number', expected: '', extracted: number });
    } else if (reference) {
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

  for (const [key, references] of expected) {
    const [reference] = references;
    if (references.length > 1) {
      const row = current.get(key)?.[0];
      const sourceRows = references.map(item => item.sourceRow).filter(Boolean);
      const locations = sourceRows.length ? `Reference rows ${sourceRows.join(', ')}` : `${references.length} reference rows`;
      entries.push({ kind: 'duplicateReference', row, number: reference.number, field: 'number', label: 'Drawing number',
        expected: reference.number, extracted: row ? valueOf(row, 'number') : '', detail: `${locations} skipped` });
    } else if (rows.length && !current.has(key)) {
      entries.push({ kind: pending || unidentified ? 'pending' : 'missing', number: reference.number,
        field: 'number', label: 'Drawing number', expected: reference.number, extracted: '' });
    }
  }
  const order = Object.keys(comparisonOutcomes);
  entries.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  return { entries, unidentified };
}
