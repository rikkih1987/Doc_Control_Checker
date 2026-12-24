export const issueKey = (row, issue) => JSON.stringify([
  issue.field, issue.text, row.input.name, row.values[issue.field]?.override ?? row.values[issue.field]?.value ?? '',
]);

export function decisionFor(row, issue) {
  const decision = row.decisions?.[issueKey(row, issue)];
  if (decision?.outcome === 'ignore' && !decision.reason?.trim()) return undefined;
  if (issue.blocking !== false && decision?.outcome === 'approve' && !decision.reason?.trim()) return undefined;
  return decision;
}
export const openIssues = row => (row.issues ?? []).filter(issue => !['approve', 'ignore'].includes(decisionFor(row, issue)?.outcome));
export const blockingIssues = row => openIssues(row).filter(issue =>
  issue.blocking !== false || decisionFor(row, issue)?.outcome === 'reject');

export function saveDecision(row, issue, outcome, reason, actor='') {
  const key = issueKey(row, issue);
  if (!outcome) {
    delete row.decisions?.[key];
  } else {
    (row.decisions ??= {})[key] = { outcome, reason, at: new Date().toISOString(), ...(actor?{actor,identity:'self-declared'}:{}) };
  }
  row.confirmed = null;
}
