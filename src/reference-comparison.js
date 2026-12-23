import { drawingNumberKey } from './drawing-identity.js';
import { uncertainReading } from './ocr-review.js';
import { canonical, fields, reviewFields, ruleFieldKey, valueOf } from './checks.js';

export const drawingOutcomes = {
  complete: { label: 'Complete match', group: 'matches' },
  partial: { label: 'Partial match', group: 'inconsistent' },
  review: { label: 'Needs review', group: 'review' },
  pdfOnly: { label: 'PDF only', group: 'not-found' },
  provisional: { label: 'Not yet verified', group: 'review' },
  referenceOnly: { label: 'Reference only', group: 'not-found' },
  outOfScope: { label: 'Outside scope', group: 'review' },
};

export const fieldOutcomes = {
  match: { label: 'Match', group: 'matches' },
  differs: { label: 'Values differ', group: 'inconsistent' },
  pdfBlank: { label: 'Blank in PDF', group: 'not-found' },
  referenceBlank: { label: 'Blank in reference', group: 'not-found' },
  blank: { label: 'Both blank', group: 'review' },
  unchecked: { label: 'Not compared', group: 'review' },
};

export { drawingNumberKey } from './drawing-identity.js';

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
  if (a.startsWith(b + '-') || b.startsWith(a + '-')) return true;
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
  const captured = row ? new Map(reviewFields(row.template).map(field => [ruleFieldKey(field), field.id])) : null;
  return mapped.map(({ id, label, mode }) => {
    const expected = reference?.[id] ?? '';
    const evidenceField = captured?.get(id);
    const extracted = evidenceField ? valueOf(row, evidenceField) : '';
    const normalise = id === 'number' ? drawingNumberKey :
      mode === 'exact' ? String : mode === 'compact' ? value => canonical(value).replace(/\s/g, '') : canonical;
    const a = normalise(expected);
    const b = normalise(extracted);
    const uncertain=Boolean(evidenceField&&(uncertainReading(row,evidenceField)||row.pendingOcr?.includes(evidenceField)));
    let kind = 'unchecked';
    if (compare && reference[id] !== undefined && !uncertain) {
      if (!a && !b) kind = 'blank';
      else if (!a) kind = 'referenceBlank';
      else if (!b) kind = 'pdfBlank';
      else kind = a === b ? 'match' : 'differs';
    }
    return { id, label, kind, expected, extracted, evidenceField, ...(uncertain?{uncertain:true}:{}) };
  });
}

// Compare against the reviewed value, but keep the PDF's original reading visible.
export function comparisonFieldDisplay(item, check) {
  const reading = check.evidenceField ? item.row?.values[check.evidenceField] : undefined;
  const corrected = reading?.override != null;
  const referenceMissing = item.referenceAmbiguous ? 'No unique register row' :
    !item.reference ? (item.kind === 'outOfScope' ? 'Outside selected register scope' :
      item.kind === 'pdfOnly' ? 'No matching register row' : 'No register row paired') :
    item.reference[check.id] === undefined ? 'No value available' : 'Blank in register';
  const pdfMissing = !item.row ? (item.kind === 'provisional' ? 'PDF match not yet verified' : 'No matching PDF sheet') :
    item.row.error ? 'Extraction failed' : !check.evidenceField ? 'Field not mapped on this layout' :
    'No value read from PDF';
  return {
    reference: item.referenceAmbiguous ? '' : check.expected,
    referenceMissing,
    pdf: reading?.value ?? (corrected ? '' : check.extracted),
    pdfMissing,
    corrected,
    reviewed: corrected ? check.extracted : '',
  };
}

export function compareAgainstReference(rows, baseline, pending = 0, mapping, excludedNumbers = [], incomplete = false) {
  const current = new Map();
  const expected = groupReferenceRows(baseline);
  const mapped = mapping ? Object.entries(mapping.columns).map(([id, column]) => ({
    id, label: column.label || fields.find(field => field.id === id)?.label || id.slice(7), mode: column.mode,
  })) : fields.filter(({ id }) => baseline?.some(row => row[id] !== undefined));
  const excluded = new Set(excludedNumbers);
  let unidentified = 0;
  let failed = 0;
  const drawings = [];
  const add = (kind, row, reference, detail = '', candidates = [], referenceAmbiguous = false) => {
    const checks = fieldEntries(row, reference, mapped, kind === 'paired');
    const matched = checks.filter(check => check.kind === 'match').length;
    if (kind === 'paired') {
      kind=checks.some(check=>check.uncertain)?'review':matched===checks.length?'complete':'partial';
      if(kind==='review')detail='One or more PDF readings require verification before comparison.';
    }
    drawings.push({ kind, row, reference, number: row ? valueOf(row, 'number') : reference?.number ?? '',
      checks, matched, detail, candidates, referenceAmbiguous });
  };
  for (const row of rows) {
    const number = drawingNumberKey(valueOf(row, 'number'));
    if (row.error) {
      failed++;
      add('review', row, null, `Extraction failed: ${row.error}`);
      continue;
    }
    if (!number || uncertainReading(row,'number') || row.pendingOcr?.includes('number')) {
      unidentified++;
      add('review', row, null, 'Drawing number unread or unverified. Check the drawing number in Step 4.');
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
    } else if (excluded.has(key)) {
      add('outOfScope', sheets[0], null, 'The drawing number exists in the register outside the selected reference register scope.');
    } else {
      const candidates = [];
      for (const [candidate, matches] of expected) {
        if (!nearbyNumber(key, candidate)) continue;
        candidates.push(matches[0]);
        if (candidates.length === 5) break;
      }
      add('pdfOnly', sheets[0], null, 'No matching drawing number in the selected register rows.', candidates);
    }
  }

  for (const [key, references] of expected) {
    if (references.length > 1) {
      const sourceRows = references.map(item => item.sourceRow).filter(Boolean);
      const locations = sourceRows.length ? `Reference rows ${sourceRows.join(', ')}` : `${references.length} reference rows`;
      for (const row of current.get(key) ?? [null]) {
        add('review', row, { number: references[0].number }, `Duplicate in reference register. ${locations} skipped.`, [], true);
      }
    } else if (!current.has(key)) {
      const provisional = incomplete || pending || unidentified || failed || !rows.length;
      add(provisional ? 'provisional' : 'referenceOnly', null, references[0], provisional
        ? 'PDF match is provisional while the drawing set or drawing identification is incomplete.'
        : 'Drawing number absent from the extracted drawing set.');
    }
  }
  drawings.sort((a, b) => Number(!a.row) - Number(!b.row) || a.number.localeCompare(b.number, undefined, { numeric: true }));
  return { drawings, unidentified, failed };
}

export function explainDrawingDifference(extracted, reference) {
  const actual = drawingNumberKey(extracted);
  const expected = drawingNumberKey(reference);
  if (expected.endsWith('-' + actual)) return `Reference has prefix “${expected.slice(0, -actual.length - 1)}”.`;
  if (actual.endsWith('-' + expected)) return `PDF has prefix “${actual.slice(0, -expected.length - 1)}”.`;
  let start = 0;
  let end = 0;
  while (start < Math.min(actual.length, expected.length) && actual[start] === expected[start]) start++;
  while (end < Math.min(actual.length, expected.length) - start &&
    actual[actual.length - 1 - end] === expected[expected.length - 1 - end]) end++;
  return `At character ${start + 1}, PDF has “${actual.slice(start, actual.length - end) || '—'}” and reference has “${expected.slice(start, expected.length - end) || '—'}”.`;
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
