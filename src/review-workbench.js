import { canonical, reviewFields, valueOf } from './checks.js';
import { decisionFor } from './review-decisions.js';

export const reviewPageSize = 50;
const fold = value => canonical(value).replace(/\s*([-_./])\s*/g, '$1');
const collator = new Intl.Collator(undefined, { numeric: true });
export const compareReviewText = (a, b) => collator.compare(String(a ?? ''), String(b ?? ''));
export function matchesReviewSearch(query, text) {
  const terms = fold(query).split(' ').filter(Boolean);
  if (!terms.length) return true;
  const source = fold(text);
  return terms.every(term => source.includes(term));
}

export function sheetReviewMeta(row) {
  const discipline = reviewFields(row.template).find(({ label }) => canonical(label) === 'DISCIPLINE');
  return {
    revision: valueOf(row, 'revision'), template: row.template?.name ?? '',
    discipline: discipline ? valueOf(row, discipline.id) : '',
    search: [valueOf(row, 'number'), valueOf(row, 'title'), row.input.name, row.input.path,
      ...reviewFields(row.template).map(({ id }) => valueOf(row, id))].filter(Boolean).join(' '),
  };
}

export function reviewIssue(row, issue, evidence, connected, meta) {
  const decision = decisionFor(row, issue);
  const failed = Boolean(row.error || issue.group === 'PDF extraction');
  return { row, issue, evidence, meta, decision, state: decision?.outcome ?? 'open',
    severity: failed ? 'skipped' : issue.blocking === false ? 'warning' : 'blocking',
    actionable: connected && !failed,
    group: issue.group || issue.text,
    search: [meta.search, issue.group, issue.text, evidence.value, evidence.expected, decision?.reason].filter(Boolean).join(' '),
  };
}

export function matchesReviewFacets(meta, filters) {
  return ['revision', 'template', 'discipline'].every(field => !filters[field] || filters[field] === meta[field]);
}

export function filterReviewIssues(entries, filters) {
  return entries.filter(entry => matchesReviewFacets(entry.meta, filters) &&
    (!filters.severity || filters.severity === entry.severity) &&
    (!filters.state || (filters.state === 'attention' ? ['open', 'reject'].includes(entry.state) : filters.state === entry.state)) &&
    matchesReviewSearch(filters.query, entry.search));
}

export function reviewGroups(entries, by) {
  const groups = new Map();
  for (const entry of entries) {
    const name = by === 'check' ? entry.group : by === 'severity' ?
      ({ skipped: 'Skipped', warning: 'Warning', blocking: 'Blocking' })[entry.severity] : entry.meta[by] || 'Not specified';
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(entry);
  }
  return [...groups].sort(([a, aa], [b, bb]) => bb.length - aa.length || compareReviewText(a, b));
}

export function bulkReviewProblem(entries) {
  if (!entries.length) return 'Select issues first.';
  if (entries.some(entry => !entry.actionable || !['open', 'reject'].includes(entry.state))) {
    return 'Only unresolved, connected issues can be batched. Retry skipped sheets separately.';
  }
  const key = ({ issue, group, evidence, severity }) => JSON.stringify([
    group, issue.field, issue.text, severity, evidence.value, evidence.expected, evidence.source,
  ]);
  const first = key(entries[0]);
  return entries.every(entry => key(entry) === first) ? '' :
    'Batch decisions require the same check, severity, observed value and expected value.';
}
