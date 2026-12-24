import { packageKey } from './drawing-manager-model.js';
import { canonical, reviewFields, valueOf } from './checks.js';
import { decisionFor } from './review-decisions.js';

export const reviewPageSize = 50;
export const reviewUnpackaged = 'unpackaged';
export const reviewPackageValue = name => `package:${packageKey(name)}`;
export const reviewPackageLabel = name => canonical(name) === 'UNPACKAGED' ? `${name} (package)` : name;

export function reviewPackageNames(row) {
  const names = new Map();
  for (const raw of Array.isArray(row.packages) ? row.packages : []) {
    const name = typeof raw === 'string' ? raw.trim() : '';
    const key = packageKey(name);
    if (key && !names.has(key)) names.set(key, name);
  }
  return [...names.values()].sort(compareReviewText);
}

// The Issues list may show one issue in each of its package groups. The
// Drawings grid keeps each sheet once (using the combined, sorted label).
export function reviewDrawingGroup(meta, by, selectedPackage = '') {
  if (!by) return null;
  if (by !== 'package') return meta[by] || 'Not specified';
  const names = meta.packages ?? [];
  const selected = names.find(name => reviewPackageValue(name) === selectedPackage);
  if (selected) return reviewPackageLabel(selected);
  return names.length ? names.map(reviewPackageLabel).join(' + ') : 'Unpackaged';
}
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
  const packages = reviewPackageNames(row);
  return {
    packages, revision: valueOf(row, 'revision'), template: row.template?.name ?? 'Unassigned',
    discipline: discipline ? valueOf(row, discipline.id) : '',
    search: [valueOf(row, 'number'), valueOf(row, 'title'), row.input.name, row.input.path, row.template?.name ?? 'Unassigned', ...(packages.length ? packages : ['Unpackaged']),
      ...reviewFields(row.template).map(({ id }) => valueOf(row, id))].filter(Boolean).join(' '),
  };
}

export function reviewIssue(row, issue, evidence, connected, meta) {
  const decision = decisionFor(row, issue);
  const failed = Boolean(row.error || issue.group === 'PDF extraction');
  return { row, issue, evidence, meta, decision, state: decision?.outcome ?? 'open',
    severity: failed ? 'skipped' : decision?.outcome==='reject'?'blocking':issue.blocking === false ? 'warning' : 'blocking',
    actionable: connected && !failed,
    group: issue.group || issue.text,
    search: [meta.search, issue.group, issue.text, evidence.value, evidence.expected, decision?.reason].filter(Boolean).join(' '),
  };
}

export function matchesReviewFacets(meta, filters) {
  const names = meta.packages ?? [];
  return (!filters.package || (filters.package === reviewUnpackaged ? !names.length :
    names.some(name => reviewPackageValue(name) === filters.package))) &&
    ['revision', 'template', 'discipline'].every(field => !filters[field] || filters[field] === meta[field]);
}

const reviewKinds = ['blocking','warning','rejected','skipped','pending','pass'];
export function parseReviewKinds(value) {
  const kinds=new Set(String(value ?? '').split(','));
  return reviewKinds.filter(kind => kinds.has(kind));
}
export function toggleReviewKind(value, kind) {
  const kinds=new Set(parseReviewKinds(value));
  if (!kind) return '';
  if (kinds.has(kind)) kinds.delete(kind);
  else if (reviewKinds.includes(kind)) kinds.add(kind);
  return reviewKinds.filter(item=>kinds.has(item)).join(',');
}
export function matchesReviewKinds(active, kinds) {
  return !active.length || active.some(kind => kinds.has(kind));
}
export function filterReviewIssues(entries, filters) {
  const kinds=parseReviewKinds(filters.severity).filter(kind=>!['pending','pass'].includes(kind));
  return entries.filter(entry => matchesReviewFacets(entry.meta, filters) &&
    (!kinds.length || kinds.includes(entry.severity) || (kinds.includes('rejected') && entry.state==='reject')) &&
    (!filters.state || (filters.state === 'attention' ? ['open', 'reject', 'return'].includes(entry.state) : filters.state === entry.state)) &&
    matchesReviewSearch(filters.query, entry.search));
}

export function reviewGroups(entries, by, selectedPackage = '') {
  const groups = new Map();
  for (const entry of entries) {
    let groupsForEntry;
    if (by === 'package') {
      const packages = entry.meta.packages ?? [];
      groupsForEntry = packages.length ? packages
        .filter(name => !selectedPackage || reviewPackageValue(name) === selectedPackage)
        .map(name => [reviewPackageValue(name), reviewPackageLabel(name)]) : [[reviewUnpackaged, 'Unpackaged']];
    } else {
      const name = by === 'check' ? entry.group : by === 'severity' ?
        ({ skipped: 'Skipped', warning: 'Warning', blocking: 'Blocking' })[entry.severity] : entry.meta[by] || 'Not specified';
      groupsForEntry = [[name, name]];
    }
    for (const [key, name] of groupsForEntry) {
      if (!groups.has(key)) groups.set(key, [name, [], key]);
      groups.get(key)[1].push(entry);
    }
  }
  return [...groups.values()].sort(([a, aa], [b, bb]) => bb.length - aa.length || compareReviewText(a, b));
}

const isBatchCandidate = entry => entry.actionable && ['open', 'reject', 'return'].includes(entry.state);
const bulkEvidenceKey = ({ issue, group, evidence, severity }) => JSON.stringify([
  group, issue.field, issue.text, severity, evidence.value, evidence.expected, evidence.source,
]);
export const batchReviewSnapshot = entry => JSON.stringify([bulkEvidenceKey(entry), entry.state,
  entry.decision?.reason, entry.decision?.at, entry.decision?.actor]);

// A review pass may leave open warnings for later, but a rejected/returned
// warning is an explicit human decision and must stay in the available queue.
// Without a recognised layout, dependent field failures are still retained in
// the register, but reviewing them before the layout is assigned is misleading.
export const deferredForLayout = entry => Boolean(entry.row?.templateWarning && !entry.row.template && (entry.issue?.group ?? entry.group) !== 'Title block layout');
export const isQuickReviewCandidate = (entry, deferWarnings = false) => Boolean(entry.row) && !deferredForLayout(entry) &&
  ['open', 'reject', 'return'].includes(entry.state) && entry.severity !== 'skipped' &&
  !(deferWarnings && entry.severity === 'warning' && entry.state === 'open');

// An explicit selection narrows the current filtered view, never broadens it.
export function quickReviewScope(inView, isSelected, isAvailable, getKey) {
  const marked = inView.filter(isSelected);
  const unique = new Map();
  for (const item of (marked.length ? marked : inView)) {
    if (isAvailable(item) && !unique.has(getKey(item))) unique.set(getKey(item), item);
  }
  return { selected: marked.length > 0, items: [...unique.values()] };
}

export function equivalentReviewIssues(entries, anchor) {
  if (!anchor || !isBatchCandidate(anchor)) return [];
  const key = bulkEvidenceKey(anchor);
  return entries.filter(entry => isBatchCandidate(entry) && entry.state === anchor.state && bulkEvidenceKey(entry) === key);
}

export function qaFailureType(entry) {
  if (entry.state === 'reject') return entry.severity === 'blocking' ?
    'Blocking check failed and QA rejected' : 'QA rejected';
  if (entry.severity === 'blocking' && ['open', 'return'].includes(entry.state)) return 'Blocking check failed';
  return '';
}

export const allOpenWarnings = entries => entries.length>0 && entries.every(entry=>entry.severity==='warning'&&entry.state==='open'&&entry.actionable);
export function bulkReviewProblem(entries) {
  if (!entries.length) return 'Select issues first.';
  if (entries.some(entry => !isBatchCandidate(entry))) {
    return 'Only unresolved, connected issues can be batched. Retry skipped sheets separately.';
  }
  // Open warnings may differ; the reviewer sees the exact preview and
  // explicitly chooses a common disposition. Blocking/rejected findings
  // still require equivalent evidence.
  if (allOpenWarnings(entries)) return '';
  const first = bulkEvidenceKey(entries[0]);
  return entries.every(entry => bulkEvidenceKey(entry) === first) ? '' :
    'Batch decisions require the same check, severity, observed value and expected value.';
}
