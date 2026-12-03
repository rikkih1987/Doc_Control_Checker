import { canonical, fields, valueOf } from './checks.js';

export const drawingOutcomes = {
  complete: { label: 'Complete match', group: 'matches' },
  partial: { label: 'Partial match', group: 'inconsistent' },
  review: { label: 'Needs review', group: 'review' },
  pdfOnly: { label: 'PDF only', group: 'not-found' },
  referenceOnly: { label: 'Reference only', group: 'not-found' },
};

export const fieldOutcomes = {
  match: { label: 'Match', group: 'matches' },
  differs: { label: 'Values differ', group: 'inconsistent' },
  pdfBlank: { label: 'Blank in PDF', group: 'not-found' },
  referenceBlank: { label: 'Blank in reference', group: 'not-found' },
  blank: { label: 'Both blank', group: 'review' },
  unchecked: { label: 'Not compared', group: 'review' },
};

export function drawingNumberKey(value) {
  return canonical(String(value ?? '').replace(/[\u00AD\u200B-\u200D\u2060\uFEFF]/g, ''))
    .replace(/[\u2010-\u2015\u2212]/g, '-').replace(/\s*([-_.\/])\s*/g, '$1');
}

export function groupReferenceRows(baseline) {
  const groups = new Map();
  for (const row of baseline ?? []) {
    const key = drawingNumberKey(row.number);
    if (!key) continue;
    const group = groups.get(key) ?? [];
    group.push(row);
    groups.set(key, group);
  }
  return groups;
}

function nearbyNumber(a, b) {
  if (a.length < 6 || b.length < 6) return false;
  if (a.endsWith('-' + b) || b.endsWith('-' + a)) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  const index = [...a].findIndex((char, i) => char !== b[i]);
  if (index < 0) return b.length === a.length + 1;
  if (a.length === b.length) {
    return a.slice(index + 1) === b.slice(index + 1) ||
      (a[index] === b[index + 1] && a[index + 1] === b[index] && a.slice(index + 2) === b.slice(index + 2));
  }
  return a.length > b.length ? a.slice(index + 1) === b.slice(index) : a.slice(index) === b.slice(index + 1);
}

function fieldEntries(row, reference, mapped, compare) {
  return fields.filter(({ id }) => mapped.has(id)).map(({ id, label }) => {
    const expected = reference?.[id] ?? '';
    const extracted = row ? valueOf(row, id) : '';
    const normalise = id === 'number' ? drawingNumberKey : canonical;
    const a = normalise(expected);
    const b = normalise(extracted);
    let kind = 'unchecked';
    if (compare && reference[id] !== undefined) {
      if (!a && !b) kind = 'blank';
      else if (!a) kind = 'referenceBlank';
      else if (!b) kind = 'pdfBlank';
      else kind = a === b ? 'match' : 'differs';
    }
    return { id, label, kind, expected, extracted };
  });
}

export function compareAgainstReference(rows, baseline, pending = 0) {
  const current = new Map();
  const expected = groupReferenceRows(baseline);
  const mapped = new Set(fields.filter(({ id }) => baseline?.some(row => row[id] !== undefined)).map(({ id }) => id));
  let unidentified = 0;
  const drawings = [];
  const add = (kind, row, reference, detail = '', candidates = []) => {
    const checks = fieldEntries(row, reference, mapped, kind === 'paired');
    const matched = checks.filter(check => check.kind === 'match').length;
    if (kind === 'paired') kind = matched === checks.length ? 'complete' : 'partial';
    drawings.push({ kind, row, reference, number: row ? valueOf(row, 'number') : reference?.number ?? '',
      checks, matched, detail, candidates });
  };
  for (const row of rows) {
    const number = drawingNumberKey(valueOf(row, 'number'));
    if (!number) {
      unidentified++;
      add('review', row, null, 'Drawing number unread. Check the drawing number in Step 4.');
      continue;
    }
    const group = current.get(number) ?? [];
    group.push(row);
    current.set(number, group);
  }

  for (const [key, sheets] of current) {
    const references = expected.get(key);
    if (references?.length > 1) continue;
    const reference = references?.[0];
    if (sheets.length > 1) {
      for (const row of sheets) add('review', row, reference, `${sheets.length} PDF sheets use this drawing number.`);
    } else if (reference) {
      add('paired', sheets[0], reference);
    } else {
      const candidates = [];
      for (const [candidate, matches] of expected) {
        if (!nearbyNumber(key, candidate)) continue;
        candidates.push(matches[0]);
        if (candidates.length === 5) break;
      }
      add('pdfOnly', sheets[0], null, 'Drawing number absent from the mapped reference rows.', candidates);
    }
  }

  for (const [key, references] of expected) {
    if (references.length > 1) {
      const sourceRows = references.map(item => item.sourceRow).filter(Boolean);
      const locations = sourceRows.length ? `Reference rows ${sourceRows.join(', ')}` : `${references.length} reference rows`;
      for (const row of current.get(key) ?? [null]) {
        add('review', row, { number: references[0].number }, `Duplicate in reference register. ${locations} skipped.`);
      }
    } else if (!current.has(key)) {
      const detail = pending || unidentified || !rows.length ?
        'PDF match is provisional while extraction or drawing identification is incomplete.' : 'Drawing number absent from the extracted PDF pack.';
      add('referenceOnly', null, references[0], detail);
    }
  }
  drawings.sort((a, b) => Number(!a.row) - Number(!b.row) || a.number.localeCompare(b.number, undefined, { numeric: true }));
  return { drawings, unidentified };
}

export function searchComparison(drawings, query) {
  const terms = drawingNumberKey(query).split(' ').filter(Boolean);
  if (!terms.length) return drawings;
  return drawings.filter(drawing => {
    const text = drawingNumberKey([
      drawing.number, drawing.row?.input?.name, drawing.row ? valueOf(drawing.row, 'title') : '',
      ...drawing.checks.flatMap(check => [check.expected, check.extracted]),
    ].filter(Boolean).join(' '));
    return terms.every(term => text.includes(term));
  });
}
