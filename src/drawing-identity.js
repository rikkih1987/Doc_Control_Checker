export const canonical = value => String(value ?? '').normalize('NFKC').trim().replace(/[–—]/g, '-').replace(/\s+/g, ' ').toUpperCase();

export function drawingNumberKey(value) {
  return canonical(String(value ?? '').replace(/[\u00AD\u200B-\u200D\u2060\uFEFF]/g, ''))
    .replace(/[\u2010-\u2015\u2212]/g, '-').replace(/\s*([-_.\/])\s*/g, '$1');
}
