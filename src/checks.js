import { numberSegmentIssue, parseNumberSegments } from './number-format.js';
import { presenceFields } from './presence-fields.js';
import { parseReferenceMapping } from './reference-mapping.js';
import { sizeCheck } from './sheet-size.js';
import { fieldColour, isCustomField } from './layout-fields.js';

export const fields = [
  { id: 'number', label: 'Drawing number' },
  { id: 'title', label: 'Drawing title' },
  { id: 'revision', label: 'Revision' },
  { id: 'status', label: 'Status / suitability' },
];

export const captureFields = [...fields, { id: 'history', label: 'Revision history' }]
  .map((field, index) => ({ ...field, colour: fieldColour(index) }));

export const extractionFields = template => (template?.fields ?? captureFields).filter(field => field.id !== 'history');

export function reviewFields(template) {
  const configured = extractionFields(template);
  const ids = new Set(configured.map(field => field.id));
  return [...configured, ...fields.filter(field => !ids.has(field.id))];
}
export const canonical = value => String(value ?? '').normalize('NFKC').trim().replace(/[–—]/g, '-').replace(/\s+/g, ' ').toUpperCase();
export const ruleFieldKey = field => isCustomField(field.id) ? `custom:${canonical(field.label)}` : field.id;
export const isRuleField = id => typeof id === 'string' && (fields.some(field => field.id === id) ||
  /^custom:.{1,80}$/u.test(id));
export const checkKinds = { required: 'Required value', allowed: 'Allowed values', mask: 'Matches a format' };
const maskPattern = /^[A-Z0-9#@?_. /-]{1,100}\*?$/;
export const valueOf = (row, id) => row.values[id]?.override ?? row.values[id]?.value ?? '';
export const defaultRules = {
  required: fields.map(field => field.id), masks: [], filenameMasks: [], revisions: [], statuses: [],
  filename: 'number', columns: fields.map(field => ({ id: field.id, label: field.label })),
};
const list = value => [...new Set((Array.isArray(value) ? value : []).map(canonical).filter(Boolean))].slice(0, 200);

export function parseRules(value = {}) {
  const masks = list(value.masks);
  const filenameMasks = list(value.filenameMasks).map(mask => mask.replace(/\.PDF$/, ''));
  if ([...masks, ...filenameMasks].some(mask => !maskPattern.test(mask))) {
    throw new Error('Use letters, digits, separators, #, @, ?, and an optional trailing * in drawing number and filename masks.');
  }
  const columnsConfigured = value.columnsConfigured === true;
  const columns = (Array.isArray(value.columns) ? value.columns : defaultRules.columns)
    .filter(column => isRuleField(column?.id))
    .filter((column, index, all) => all.findIndex(item => item.id === column.id) === index)
    .map(column => ({ id: column.id, label: String(column.label ?? '').trim().slice(0, 80) ||
      fields.find(field => field.id === column.id)?.label || column.id.slice(7) }));
  if (!columnsConfigured) {
    for (const field of fields) if (!columns.some(column => column.id === field.id)) columns.push({ ...field });
  }
  if (new Set(columns.map(column => canonical(column.label))).size !== columns.length) {
    throw new Error('Use a different export heading for each field.');
  }
  const extraChecks = (Array.isArray(value.extraChecks) ? value.extraChecks : []).slice(0, 100).map(check => {
    const { field, kind } = check ?? {};
    if (!isRuleField(field) || !Object.hasOwn(checkKinds, kind)) throw new Error('Choose a drawing field and check type for every additional check.');
    const values = kind === 'required' ? [] : list(check.values);
    if (kind !== 'required' && !values.length) throw new Error('Enter values or masks for each configured check.');
    if (kind === 'mask' && values.some(mask => !maskPattern.test(mask))) throw new Error('Use #, @, ?, letters, digits and separators in format checks. A * is allowed at the end.');
    return { field, kind, values };
  });
  return {
    required: list(value.required ?? defaultRules.required).map(id => id.toLowerCase()).filter(id => fields.some(field => field.id === id)),
    masks, numberSegments: parseNumberSegments(value.numberSegments), filenameMasks, revisions: list(value.revisions), statuses: list(value.statuses),
    filename: ['off', 'number', 'both'].includes(value.filename) ? value.filename : defaultRules.filename,
    columns, columnsConfigured, extraChecks, referenceMapping: parseReferenceMapping(value.referenceMapping),
  };
}

function matchesMask(value, mask) {
  for (let index = 0; index < mask.length; index++) {
    const token = mask[index];
    if (token === '*') return true;
    const character = value[index] ?? '';
    if (token === '#' ? !/[0-9]/.test(character) : token === '@' ? !/[A-Z]/.test(character)
      : token === '?' ? !/[A-Z0-9]/.test(character) : token !== character) return false;
  }
  return value.length === mask.length;
}

export function validFormat(value, id, rules) {
  const text = canonical(value);
  if (id === 'number' && rules.numberSegments?.length) return !numberSegmentIssue(text, rules.numberSegments);
  if (id === 'number' && rules.masks.length) return rules.masks.some(mask => matchesMask(text, mask));
  if (id === 'revision' && rules.revisions.length) return rules.revisions.includes(text);
  if (id === 'status' && rules.statuses.length) return rules.statuses.includes(text);
  return true;
}

const confusable = { O: '0', '0': 'O', I: '1', L: '1', '1': 'IL', B: '8', '8': 'B', S: '5', '5': 'S', Z: '2', '2': 'Z' };

export function ocrSuggestion(text, id, rules) {
  const constraints = { number: rules.numberSegments?.length ? rules.numberSegments : rules.masks, revision: rules.revisions, status: rules.statuses }[id];
  const value = canonical(text);
  if (!constraints?.length || !value || value.length > 100 || validFormat(value, id, rules)) return '';
  const candidates = new Set();
  for (let index = 0; index < value.length; index++) {
    for (const replacement of confusable[value[index]] ?? '') {
      const candidate = value.slice(0, index) + replacement + value.slice(index + 1);
      if (validFormat(candidate, id, rules)) candidates.add(candidate);
    }
  }
  return candidates.size === 1 ? [...candidates][0] : '';
}

export function parseRevisionHistory(text, order) {
  const rows = String(text ?? '').split(/\r?\n/).flatMap(line => {
    const match = line.trim().match(/^([A-Z0-9][A-Z0-9.-]{0,11})(?:\s+|$)(.*)$/i);
    if (!match || /^(REV|REVISION|DATE|DESCRIPTION|ISSUED|FOR)$/i.test(match[1])) return [];
    // Require a digit in a code or a single-letter code to avoid treating table headings as revisions.
    if (!/\d/.test(match[1]) && match[1].length !== 1) return [];
    const date = match[2].match(/\b(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4})\b/)?.[0] ?? '';
    return [{ revision: match[1], date, description: match[2].replace(date || /^$/, '').trim() }];
  });
  return order === 'bottom' ? rows.at(-1) : rows[0];
}

export function filenameCheck(name, rules) {
  if (!rules.filenameMasks.length) return '';
  const stem = canonical(name).replace(/\.PDF$/, '');
  return rules.filenameMasks.some(mask => matchesMask(stem, mask)) ? '' :
    `Filename “${name}” does not match any configured filename mask.`;
}

function filenameIssues(row, rules) {
  const drawing = canonical(valueOf(row, 'number'));
  if (rules.filename === 'off' || row.input.pages !== 1 || !drawing) return [];
  const stem = canonical(row.input.name).replace(/\.PDF$/, '');
  if (stem !== drawing && !['_', '-', ' '].some(separator => stem.startsWith(drawing + separator))) {
    return [{ field: 'number', group: 'Filename drawing number', text: `Filename “${row.input.name}” differs from drawing number “${valueOf(row, 'number')}”.` }];
  }
  const suffix = stem.slice(drawing.length).replace(/^[-_ ]+/, '');
  const revision = canonical(valueOf(row, 'revision'));
  if (!revision) return [];
  const known = new Set([revision, ...rules.revisions]);
  const leading = suffix.split(/\s+[-–]\s+|_/)[0].trim();
  const candidate = known.has(leading) || /^[A-Z]{0,3}\d{1,3}(?:[.\-]\d+)?$/.test(leading) ? leading : '';
  if ((candidate || rules.filename === 'both') && candidate !== revision) {
    return [{ field: 'revision', group: 'Filename revision',
      text: `Filename revision ${candidate ? '“' + candidate + '”' : 'missing'}; title block “${valueOf(row, 'revision')}”.` }];
  }
  return [];
}

export function checkRegister(rows, rules, baseline, previousPack) {
  const counts = new Map();
  const prior = new Map((baseline ?? []).map(row => [canonical(row.number), row]));
  const seen = new Set();
  for (const row of rows) {
    const key = canonical(valueOf(row, 'number'));
    if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  for (const row of rows) {
    const issues = [];
    const flag = (field, text, group, blocking = true) => issues.push({ field, text, group, blocking });
    if (row.error) flag('', row.error, 'PDF extraction');
    const filenameFailure = filenameCheck(row.input.name, rules);
    if (filenameFailure) flag('filename', filenameFailure, 'Filename format');
    if (row.templateWarning) flag('', row.templateWarning, 'Template assignment');
    const sizeWarning = sizeCheck(row.sheetSize);
    if (sizeWarning) flag('sheetSize', sizeWarning, 'Printed sheet size');
    for (const { id, label, required } of row.template && !row.error ? reviewFields(row.template) : []) {
      const current = valueOf(row, id);
      const source = row.values[id];
      if (!current.trim() && (isCustomField(id) ? required : rules.required.includes(id))) flag(id, `${label} is required.`, `${label} required`);
      else if (current.trim() && !validFormat(current, id, rules)) flag(id,
        (id === 'number' && numberSegmentIssue(current, rules.numberSegments)) || `${label} does not match the project rules.`,
        `${label} project rules`);
      if (source?.review && source.override === undefined) flag(id, `Check ${label.toLowerCase()} from ${source.source}.`, `${label} extraction review`, false);
      for (const check of rules.extraChecks ?? []) {
        if (check.field !== ruleFieldKey({ id, label })) continue;
        const actual = canonical(current);
        if (check.kind === 'required' && !actual && !issues.some(issue => issue.field === id && issue.text === `${label} is required.`)) {
          flag(id, `${label} is required.`, `${label} required`);
        } else if (actual && (check.kind === 'allowed' && !check.values.includes(actual) ||
            check.kind === 'mask' && !check.values.some(mask => matchesMask(actual, mask)))) {
          const description = check.kind === 'allowed' ? 'allowed values' : 'format masks';
          flag(id, `${label} “${current}” does not match the ${description}: ${check.values.join(', ')}.`, `${label} · ${description}: ${check.values.join(', ')}`);
        }
      }
    }
    for (const result of row.matchingText ?? []) {
      const criterion = row.template?.criteria?.[result.index];
      if (!criterion?.required || result.status === 'found') continue;
      const text = result.status === 'unread' ? `Could not read text to verify “${criterion.text}”.` :
        `Required matching text “${criterion.text}” was not found.`;
      flag(result.field, text, `Matching text · ${criterion.text}`);
    }
    for (const { id, label } of presenceFields) {
      if (!row.template?.boxes?.[id] || row.error) continue;
      const result = row.presence?.[id];
      if (result?.status === 'present') continue;
      const text = result?.status === 'missing' ? `${label} is missing from the mapped area.` :
        !result ? `Re-extract to check for a ${label.toLowerCase()}.` :
          `Verify that the ${label.toLowerCase()} is present in the mapped area.`;
      flag(id, text, `${label} presence`);
    }
    const number = canonical(valueOf(row, 'number'));
    if (counts.get(number) > 1) flag('number', `Duplicate drawing number “${valueOf(row, 'number')}”.`, 'Duplicate drawing number');
    issues.push(...filenameIssues(row, rules));
    const history = row.history;
    if (history && !history.revision) flag('history', 'No revision row could be read from the mapped history.', 'Revision history missing');
    if (history?.revision && canonical(history.revision) !== canonical(valueOf(row, 'revision'))) {
      flag('history', `Revision history shows “${history.revision}”; title block shows “${valueOf(row, 'revision') || 'blank'}”.`, 'Revision history discrepancy');
    }
    if (history?.source?.startsWith('OCR ·')) flag('history', 'Check the revision history read by OCR.', 'Revision history extraction review', false);
    const previous = prior.get(number);
    const changes = previous ? ['revision', 'title', 'status'].filter(id => previous[id] !== undefined &&
      canonical(previous[id]) !== canonical(valueOf(row, id))) : [];
    row.comparison = !baseline || !number ? '' : !previous ? (previousPack?.ambiguous.has(number) || previousPack?.unread ? 'Prior match uncertain' : 'New') : changes.includes('revision') ? 'Revised'
      : changes.length ? (previous.revision === undefined ? 'Changed' : 'Changed without revision') : 'Unchanged';
    if (number) seen.add(number);
    if (row.comparison === 'Changed without revision') {
      for (const id of changes) flag(id, `${fields.find(field => field.id === id).label} changed without a revision change.`, `${fields.find(field => field.id === id).label} register discrepancy`);
    }
    row.previous = previous;
    row.issues = issues;
    // A confirmation covers the checks visible at the time, including any duplicates or baseline findings.
    row.issueKey = JSON.stringify(issues.map(({ field, text }) => ({ field, text })));
    if (row.confirmed && row.confirmed.issueKey !== row.issueKey) row.confirmed = null;
  }
  return [...prior].filter(([number]) => !seen.has(number)).map(([, row]) => row);
}
