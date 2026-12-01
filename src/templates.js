import { fields } from './extraction.js';

export const storageKey = 'hdr.doc-control.template.v1';

export function parseTemplate(value) {
  if (value?.version !== 1 || typeof value.name !== 'string' ||
      !value.name.trim() || value.name.trim().length > 80 || !value.boxes || typeof value.boxes !== 'object') {
    throw new Error('This file is not a version 1 title-block template.');
  }
  const boxes = {};
  for (const { id } of fields) {
    const box = value.boxes[id];
    if (!box) continue;
    const { x, y, width, height } = box;
    if (![x, y, width, height].every(Number.isFinite) || x < 0 || y < 0 ||
        width < 0.001 || height < 0.001 || x + width > 1.000001 || y + height > 1.000001) {
      throw new Error('The template contains an invalid capture box.');
    }
    boxes[id] = { x, y, width, height };
  }
  if (!Object.keys(boxes).length) throw new Error('The template has no capture boxes.');
  return { version: 1, name: value.name.trim(), boxes };
}

export function download(name, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function toCsv(rows) {
  return '\uFEFF' + rows.map(row => row.map(value => {
    const text = String(value ?? '');
    // Spreadsheet apps may interpret an extracted cell as a formula.
    const safe = /^\s*[=+\-@\t\r\n＝＋－＠]/u.test(text) ? "'" + text : text;
    return '"' + safe.replaceAll('"', '""') + '"';
  }).join(',')).join('\r\n') + '\r\n';
}
