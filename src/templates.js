import { captureFields } from './checks.js';

export const storageKey = 'hdr.doc-control.template.v1';
export const workspaceKey = 'hdr.doc-control.settings.v2';

export function parseTemplate(value) {
  if (![1, 2].includes(value?.version) || typeof value.name !== 'string' ||
      !value.name.trim() || value.name.trim().length > 80 || !value.boxes || typeof value.boxes !== 'object') {
    throw new Error('This file is not a supported title-block template.');
  }
  const boxes = {};
  for (const { id } of captureFields) {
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
  const size = value.size;
  return {
    version: 2, name: value.name.trim(), boxes,
    size: size && Number.isFinite(size.width) && Number.isFinite(size.height) &&
      size.width > 0 && size.height > 0 ? { width: size.width, height: size.height } : null,
    anchor: typeof value.anchor === 'string' ? value.anchor.trim().slice(0, 100) : '',
    historyOrder: value.historyOrder === 'bottom' ? 'bottom' : 'top',
  };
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


export function matchTemplate(candidates, evidence) {
  if (!candidates.length) return { warning: 'Choose a title-block template for this sheet.' };
  const scores = candidates.flatMap(template => {
    const matchesSize = template.size && ['width', 'height'].every(axis =>
      Math.abs(evidence.size[axis] - template.size[axis]) / template.size[axis] < 0.03);
    if (template.size && !matchesSize) return [];
    const text = evidence.text.toUpperCase();
    const matchesAnchor = template.anchor && text.includes(template.anchor.toUpperCase());
    if (template.anchor && text.trim() && !matchesAnchor) return [];
    return [{ template, score: (matchesSize ? 2 : 0) + (matchesAnchor ? 4 : 0) + evidence.coverage(template.boxes) }];
  }).sort((first, second) => second.score - first.score);
  if (!scores.length || (scores[1] && scores[0].score - scores[1].score < 1)) {
    return { warning: 'Template match is uncertain. Select a template and re-extract this sheet.' };
  }
  const { template, score } = scores[0];
  return { template, warning: score === 0 && candidates.length > 1 ? 'Verify the suggested template against the sheet.' : '' };
}
