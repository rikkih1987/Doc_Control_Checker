import { blockingIssues } from './review-decisions.js';
import { canonical, fields, valueOf } from './checks.js';

export function expectedPdfNames(text) {
  const entries = new Map();
  for (const line of String(text ?? '').split(/\r?\n/)) {
    const name = line.trim();
    if (!name) continue;
    if (!/^[^\\/]+\.pdf$/i.test(name)) throw new Error('Enter one PDF filename per line, including .pdf.');
    entries.set(canonical(name), name);
  }
  return [...entries.values()];
}

export function issueReadiness(inputs, rows, connected, expected) {
  const names = new Set(inputs.map(input => canonical(input.name)));
  const missingPdfs = expected.filter(name => !names.has(canonical(name)));
  const disconnected = inputs.filter(input => !connected.has(input.key)).length;
  const pending = inputs.reduce((count, input) => count + input.pages, 0) - rows.length;
  const unassigned = rows.filter(row => !row.template || (row.templateWarning &&
    blockingIssues(row).some(issue => issue.text === row.templateWarning))).length;
  const blocked = rows.filter(row => blockingIssues(row).length).length;
  const unreviewed = rows.filter(row => !row.confirmed).length;
  return { missingPdfs, disconnected, pending, unassigned, blocked, unreviewed,
    ready: rows.length > 0 && !missingPdfs.length && !disconnected && !pending && !unassigned && !blocked && !unreviewed };
}

export function indexPreviousPack(rows, unreadableFiles = 0) {
  const matches = new Map();
  const ambiguous = new Set();
  let unread = unreadableFiles;
  for (const row of rows) {
    const key = canonical(valueOf(row, 'number'));
    if (!key || row.error || row.templateWarning || row.values.number?.review) {
      unread++;
      continue;
    }
    if (matches.has(key)) ambiguous.add(key);
    else matches.set(key, row);
  }
  for (const key of ambiguous) matches.delete(key);
  const baseline = [...matches.values()].map(row => Object.fromEntries(
    fields.filter(({ id }) => id === 'number' || Boolean(valueOf(row, id)) && !row.values[id]?.review)
      .map(({ id }) => [id, valueOf(row, id)]),
  ));
  return { matches, ambiguous, unread, baseline };
}

export function titleBlockBounds(boxes) {
  if (boxes?.titleBlock) return boxes.titleBlock;
  const regions = fields.map(({ id }) => boxes?.[id]).filter(Boolean);
  if (!regions.length) return null;
  const padding = .013;
  const x = Math.max(0, Math.min(...regions.map(box => box.x)) - padding);
  const y = Math.max(0, Math.min(...regions.map(box => box.y)) - padding);
  const right = Math.min(1, Math.max(...regions.map(box => box.x + box.width)) + padding);
  const bottom = Math.min(1, Math.max(...regions.map(box => box.y + box.height)) + padding);
  return { x, y, width: right - x, height: bottom - y };
}
