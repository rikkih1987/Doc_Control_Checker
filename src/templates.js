import { canonical, captureFields } from './checks.js';
import { colours, fieldColour, isCustomField, isKeyPlan, titleBlockField } from './layout-fields.js';

export const storageKey = 'hdr.doc-control.template.v1';
export const workspaceKey = 'hdr.doc-control.settings.v2';

function parseLayoutEntries(entries, isId, kind) {
  if (!Array.isArray(entries) || entries.length > 64) throw new Error(`Invalid ${kind} list.`);
  const names = new Set();
  const ids = new Set();
  return entries.map((entry, index) => {
    const label = typeof entry?.label === 'string' ? entry.label.trim() : '';
    if (!isId(entry?.id) || ids.has(entry.id) || !label || label.length > 80 || names.has(canonical(label))) {
      throw new Error(`Use unique names and valid identifiers for ${kind}.`);
    }
    ids.add(entry.id);
    names.add(canonical(label));
    return { id: entry.id, label,
      colour: colours.some(([, colour]) => colour === entry.colour) ? entry.colour : fieldColour(index) };
  });
}

export function parseTemplate(value) {
  if (![1, 2, 3].includes(value?.version) || typeof value.name !== 'string' ||
      !value.name.trim() || value.name.trim().length > 80 || !value.boxes || typeof value.boxes !== 'object') {
    throw new Error('This file is not a supported title-block template.');
  }
  const configured = value.version === 3 ? value.fields ?? captureFields : captureFields;
  const fields = parseLayoutEntries(configured, id => captureFields.some(field => field.id === id) ||
    isCustomField(id), 'capture fields').map((field, index) => ({
    ...field,
    required: isCustomField(field.id) && configured[index].required === true,
    format: isCustomField(field.id) && configured[index].format === 'line' ? 'line' : 'text',
  }));
  const plans = value.version === 3 ? value.keyPlans ?? [] : [];
  const keyPlans = parseLayoutEntries(plans, isKeyPlan, 'key plan types').map((plan, index) => {
    const reference = plans[index].reference;
    if (reference && (typeof reference !== 'string' || reference.length > 450_000 ||
        !/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/.test(reference))) {
      throw new Error('A key plan reference contains an invalid PNG.');
    }
    return { ...plan, reference: reference || '' };
  });
  const boxes = {};
  for (const { id } of [titleBlockField, ...fields, ...keyPlans]) {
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
  for (const plan of keyPlans) {
    if (!boxes[plan.id]) throw new Error(`Draw a capture box for key plan type “${plan.label}”.`);
  }
  const size = value.size;
  return {
    version: 3, name: value.name.trim(), boxes, fields, keyPlans,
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
    const anchor = template.anchor?.toUpperCase();
    const matchesAnchor = anchor && text.includes(anchor);
    const matchesTitleBlock = anchor && template.boxes.titleBlock &&
      evidence.textIn?.(template.boxes.titleBlock).toUpperCase().includes(anchor);
    if (template.anchor && text.trim() && !matchesAnchor) return [];
    return [{ template, score: (matchesSize ? 2 : 0) + (matchesAnchor ? 4 : 0) + (matchesTitleBlock ? 2 : 0) + evidence.coverage(template) }];
  }).sort((first, second) => second.score - first.score);
  if (!scores.length || (scores[1] && scores[0].score - scores[1].score < 1)) {
    return { warning: 'Template match is uncertain. Select a template and re-extract this sheet.' };
  }
  const { template, score } = scores[0];
  return { template, warning: score === 0 && candidates.length > 1 ? 'Verify the suggested template against the sheet.' : '' };
}
