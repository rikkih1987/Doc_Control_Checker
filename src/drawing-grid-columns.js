// Grid preferences are browser-local and never change the register export schema.
export function drawingColumnLayout(columns, order = [], hidden = new Set(), legacyHidden = new Set()) {
  const ranked = new Map();
  for (const key of order) if (!ranked.has(key)) ranked.set(key, ranked.size);
  return columns.map((column, index) => ({ ...column, index, visible: column.fixed ||
    !(hidden.has(column.key) || (column.legacy && legacyHidden.has(column.legacy))) }))
    .sort((a, b) => Number(Boolean(b.fixed)) - Number(Boolean(a.fixed)) ||
      (a.fixed ? a.index - b.index : (ranked.get(a.key) ?? Infinity) - (ranked.get(b.key) ?? Infinity) || a.index - b.index));
}

export function moveDrawingColumn(columns, order, key, offset) {
  if (offset !== -1 && offset !== 1) return order;
  const current = drawingColumnLayout(columns, order).filter(column => !column.fixed).map(column => column.key);
  const index = current.indexOf(key);
  const next = index + offset;
  if (index < 0 || next < 0 || next >= current.length) return order;
  [current[index], current[next]] = [current[next], current[index]];
  const active = new Set(current);
  // Retain preferences for fields unavailable in the currently loaded drawing set.
  return [...current, ...order.filter(item => !active.has(item))].slice(0, 512);
}
