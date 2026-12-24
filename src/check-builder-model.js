import { checkConfiguredDrawings, checkKinds, drawingCheckReadState, drawingRevisionSequence, fields, filenameComposition, parseDrawingCheck, reviewFields, ruleFieldKey, valueOf } from './checks.js';
import { configuredRevisionFormats } from './revision-rules.js';
import { presenceFields } from './presence-fields.js';

export const newDrawingCheck = () => ({ field: '', kind: 'required', values: [], segments: [] });
export const sampleCheckKinds = new Set(['required', 'allowed', 'mask', 'segments', 'titlePattern']);
export const drawingCheckKey = check => JSON.stringify(parseDrawingCheck(check));

export function checkFormatPreview(segments = []) {
  return segments.map(({ name, separator, rule, suffixes }, index) => {
    const token = rule?.kind === 'range' && Number(rule.digits) > 0 ?
      '0'.repeat(Math.min(15, Number(rule.digits))) : rule?.kind === 'mask' && rule.value ?
        rule.value.trim().toUpperCase() : String(name || `segment ${index + 1}`).trim().toUpperCase();
    const suffix = String(suffixes ?? '').split(',').map(code => code.trim().toUpperCase()).filter(Boolean);
    const tail = suffix.length ? `(${suffix.join('|')})?` : '';
    return (index ? (separator || '-').replace(/ /g, '␠') : '') + `[${token}]${tail}`;
  }).join('');
}
export function checkRuleSummary(check) {
  if (check.kind === 'revisionFormat') return check.revisionFormat.mode === 'fixed' ? configuredRevisionFormats(check.revisionFormat)[check.revisionFormat.format].label + ' revision format' : 'Revision format by milestone or status';
  if (check.kind === 'revisionSequence') return 'No skipped revisions (warning only)';
  if (check.kind === 'allowed') return `One of ${check.values.join(', ')}`;
  if (check.kind === 'filenameComposition') return check.filenameParts.map(({field, separator}) =>
    separator + '[' + (fields.find(item => item.id === field)?.label ?? field.slice(7)) + ']').join('') + '.pdf';
  if (check.kind === 'mask') return `Matches ${check.values.join(' or ')}`;
  if (check.kind === 'titlePattern') return check.values[0] + ' ' + (check.values.slice(1).join(' or ') || '[description]');
  if (check.kind === 'segments') return checkFormatPreview(check.segments);
  if (check.kind === 'exists') return 'Must be present';
  return checkKinds[check.kind] || 'Choose a rule';
}
export function drawingCheckSetup(check, layouts) {
  if (!presenceFields.some(({ id }) => id === check.field)) return '';
  const unique = new Map(layouts.filter(layout => Object.keys(layout.boxes ?? {}).length).map(layout => [layout.name, layout]));
  if (!unique.size || ![...unique.values()].some(layout => layout.boxes[check.field] && layout.presenceReferences?.[check.field])) {
    return 'Needs mapping';
  }
  return [...unique.values()].every(layout => layout.boxes[check.field] && layout.presenceReferences?.[check.field]) ? '' : 'Some layouts unmapped';
}

export function checkEvaluationBlocker(check, row) {
  if (check.field === 'pdfPages') return Number.isSafeInteger(row.input?.pages) && row.input.pages > 0 ? '' : 'The PDF page count is unavailable.';
  const filenameProperty = check.field === 'filename' && !check.kind.startsWith('filename');
  if (row.error && !filenameProperty) return 'Extraction failed. Retry this sheet in Review.';
  const readState = drawingCheckReadState(check,row);
  if (readState) return readState.reason;
  if (check.kind === 'revisionSequence') return drawingRevisionSequence(row,row.previous,check).reason ?? '';
  if (check.kind.startsWith('filename')) {
    if (row.input.pages !== 1) return 'This check only applies to single-sheet PDFs.';
    if (check.kind === 'filenameComposition') {
      const { missing } = filenameComposition(row, check);
      return missing.length ? 'Read these drawing fields first: ' + missing.join(', ') + '.' : '';
    }
    if (!valueOf(row, 'number')) return 'Drawing number was not read.';
    if (check.kind === 'filenameRevision' && !valueOf(row, 'revision')) return 'Revision was not read.';
    return '';
  }
  if (presenceFields.some(({ id }) => id === check.field)) {
    const state = row.presence?.[check.field]?.status;
    if (state === 'uncertain') return 'Presence could not be confirmed. Inspect the PDF crop.';
    if (!state || state === 'untested') return 'Map the area and capture a reference in Step 1, then re-extract.';
    return '';
  }
  if (check.field === 'pdfSize') return row.sheetSize?.pdf ? '' : 'Measured PDF size is unavailable.';
  if (check.field === 'filename') return '';
  if (check.field === 'sheetSize') {
    if (check.kind === 'printedSize' && !row.sheetSize?.pdf) return 'Measured PDF size is unavailable.';
    return row.sheetSize?.box || row.sheetSize?.printed || row.template?.boxes?.sheetSize ? '' : 'Printed sheet size is not mapped.';
  }
  if (check.field === 'history') return row.history || row.template?.boxes?.history ? '' : 'Revision history is not mapped.';
  const field = reviewFields(row.template).find(item => ruleFieldKey(item) === check.field);
  return field && (row.template?.boxes?.[field.id] || row.values?.[field.id] != null) ? '' : 'This field is not mapped for this sheet.';
}

export function evaluateDraftCheck(check, rows, otherChecks = []) {
  const rule = parseDrawingCheck(check);
  const reasons = rows.map(row => checkEvaluationBlocker(rule, row));
  const applicable = rows.filter((_, index) => !reasons[index]);
  // Filename revision recognition also uses the draft's allowed revision codes.
  const related = rule.kind === 'filenameRevision' ? otherChecks.flatMap(candidate => {
    try {
      const parsed = parseDrawingCheck(candidate);
      return parsed.field === 'revision' && parsed.kind === 'allowed' ? [parsed] : [];
    } catch { return []; }
  }) : [];
  const findings = checkConfiguredDrawings(applicable, { drawingChecks: [rule, ...related] },
    { only: rule });
  let cursor = 0, passed = 0;
  const failed = [], notEvaluatedRows = [];
  for (const [index, row] of rows.entries()) {
    if (reasons[index]) { notEvaluatedRows.push({ row, reason: reasons[index] }); continue; }
    const issues = findings[cursor++];
    if (issues.length) failed.push({ row, reason: issues.map(issue => issue.text).join(' ') });
    else passed++;
  }
  return { passed, failed, notEvaluated: notEvaluatedRows };
}

