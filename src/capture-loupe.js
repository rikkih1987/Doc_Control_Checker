// The pointer can approach a sheet edge. Clip the PDF read without shifting
// the centre of the magnifier; uncovered pixels remain white.
export function loupeCrop(width, height, x, y, span) {
  if (![width, height, x, y, span].every(Number.isFinite) || width <= 0 || height <= 0 || span <= 0) return null;
  const left = x - span / 2, top = y - span / 2;
  const x0 = Math.max(0, left), y0 = Math.max(0, top);
  const x1 = Math.min(width, left + span), y1 = Math.min(height, top + span);
  if (x1 <= x0 || y1 <= y0) return null;
  return {
    box: { x: x0 / width, y: y0 / height, width: (x1 - x0) / width, height: (y1 - y0) / height },
    target: { x: (x0 - left) / span, y: (y0 - top) / span, width: (x1 - x0) / span, height: (y1 - y0) / span },
  };
}
