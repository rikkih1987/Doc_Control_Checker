// Identity is a physical document/page, never the extracted drawing number.
export const issueDrawingKey = entry => entry.row
  ? JSON.stringify(['drawing', entry.row.input.key, entry.row.number])
  : JSON.stringify(['coverage', entry.key]);

export function groupIssuesByDrawing(entries) {
  const groups = new Map();
  for (const entry of entries) {
    const key = issueDrawingKey(entry);
    let item = groups.get(key);
    if (!item) groups.set(key, item = { key, entries: [], counts: {} });
    item.entries.push(entry);
    item.counts[entry.severity] = (item.counts[entry.severity] ?? 0) + 1;
  }
  return [...groups.values()];
}
