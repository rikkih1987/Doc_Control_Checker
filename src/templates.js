import { presenceFields } from './presence-fields.js';
import { parseLayoutRecognition } from './layout-recognition.js';
import { paperSizes, pdfPaperSize, pdfSizeLabel, sheetSizeField } from './sheet-size.js';
import { canonical, captureFields } from './checks.js';
import { colours, fieldColour, isCustomField, isKeyPlan, normaliseReadMode, titleBlockField } from './layout-fields.js';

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

export function parseTemplate(value, { draft = false } = {}) {
  if (![1, 2, 3, 4].includes(value?.version) || typeof value.name !== 'string' ||
      !value.name.trim() || value.name.trim().length > 80 || !value.boxes || typeof value.boxes !== 'object') {
    throw new Error('This file is not a supported title block layout.');
  }
  const configured = value.version >= 3 ? value.fields ?? captureFields : captureFields;
  const fields = parseLayoutEntries(configured, id => captureFields.some(field => field.id === id) ||
    isCustomField(id), 'capture fields').map((field, index) => ({
    ...field,
    required: isCustomField(field.id) && configured[index].required === true,
    readMode: normaliseReadMode(configured[index].readMode),
    format: isCustomField(field.id) && configured[index].format === 'line' ? 'line' : 'text',
  }));
  const plans = value.version >= 3 ? value.keyPlans ?? [] : [];
  const keyPlans = parseLayoutEntries(plans, isKeyPlan, 'key plan types').map((plan, index) => {
    const reference = plans[index].reference;
    if (reference && (typeof reference !== 'string' || reference.length > 450_000 ||
        !/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/.test(reference))) {
      throw new Error('A key plan reference contains an invalid PNG.');
    }
    return { ...plan, reference: reference || '' };
  });
  const criteria = (Array.isArray(value.criteria) ? value.criteria : value.anchor ? [{ text: value.anchor, scope: 'legacy', required: true }] : [])
    .slice(0, 40).map(item => {
      if (typeof item?.text !== 'string' || !item.text.trim()) throw new Error('Enter text for each matching phrase or remove it.');
      return { text: item.text.trim().slice(0, 100),
        scope: ['page', 'titleBlock', 'area', 'legacy'].includes(item.scope) ? item.scope : 'page',
        required: item.required !== false, purpose: ['verify', 'both'].includes(item.purpose) ? item.purpose : 'layout' };
    });
  const keyOutline = value.keyOutline && typeof value.keyOutline.reference === 'string' &&
    value.keyOutline.reference.length <= 450_000 &&
    /^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/.test(value.keyOutline.reference)
    ? { reference: value.keyOutline.reference } : null;
  const boxes = {};
  for (const { id } of [titleBlockField, sheetSizeField, ...presenceFields, { id: 'keyOutline' },
    ...criteria.map((_, index) => ({ id: `match-${index}` })), ...fields, ...keyPlans]) {
    const box = value.boxes[id];
    if (!box) continue;
    const { x, y, width, height } = box;
    if (![x, y, width, height].every(Number.isFinite) || x < 0 || y < 0 ||
        width < 0.001 || height < 0.001 || x + width > 1.000001 || y + height > 1.000001) {
      throw new Error('The layout contains an invalid capture box.');
    }
    boxes[id] = { x, y, width, height };
  }
  if (!draft && !Object.keys(boxes).length) throw new Error('The layout has no capture boxes.');
  for (const plan of keyPlans) {
    if (!draft && !boxes[plan.id]) throw new Error(`Draw a capture box for key plan type “${plan.label}”.`);
  }
  for (const [index, criterion] of criteria.entries()) {
    if (!draft && criterion.scope === 'area' && !boxes[`match-${index}`]) throw new Error(`Draw a matching area for “${criterion.text}”.`);
    if (!draft && criterion.scope === 'titleBlock' && !boxes.titleBlock) throw new Error('Map the title-block area to search inside it.');
  }
  const presenceReferences = {};
  for (const { id } of presenceFields) {
    const reference = value.presenceReferences?.[id];
    if (typeof reference === 'string' && reference.length <= 450_000 &&
        /^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/.test(reference) && boxes[id]) {
      presenceReferences[id] = reference;
    }
  }
  if (!boxes.keyPlanPresence && (boxes.keyOutline || keyPlans.length)) {
    const plan = keyPlans.find(item => item.reference) ?? keyPlans[0];
    boxes.keyPlanPresence = boxes.keyOutline ?? boxes[plan.id];
    const reference = boxes.keyOutline ? keyOutline?.reference : plan.reference;
    if (reference) presenceReferences.keyPlanPresence = reference;
  }
  delete boxes.keyOutline;
  for (const plan of keyPlans) delete boxes[plan.id];
  const size = value.size;
  const recognition=parseLayoutRecognition(value.recognition);
  const defaultLayout=value.defaultLayout===true;
  if(defaultLayout && (recognition.length || criteria.some(item=>item.purpose!=='verify')))
    throw new Error('A default layout cannot also have identifying rules. Use specialist recognition or a default, not both.');
  return {
    version: 4, name: value.name.trim(), boxes, fields, presenceReferences, criteria,
    ...(recognition.length?{recognition}:{}),
    ...(defaultLayout?{defaultLayout:true}:{}),
    size: size && Number.isFinite(size.width) && Number.isFinite(size.height) &&
      size.width > 0 && size.height > 0 ? { width: size.width, height: size.height } : null,
    sheetSizeReadMode: normaliseReadMode(value.sheetSizeReadMode),
    sheetFormat: Object.hasOwn(paperSizes, value.sheetFormat) ? value.sheetFormat : '',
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

export async function saveJson(value, kind, target) {
  const stem = value.name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-').replace(/[. ]+$/g, '') || 'DC Wizard';
  const filename = `${stem}.${kind}.json`;
  const content = JSON.stringify(value, null, 2);
  let handle;
  if (target?.kind === 'file') {
    const permission = { mode: 'readwrite' };
    try {
      if (await target.queryPermission(permission) === 'granted' || await target.requestPermission(permission) === 'granted') {
        handle = target;
      }
    } catch { /* A browser can require a new save location after access is revoked. */ }
  }
  if (!handle && typeof window.showSaveFilePicker === 'function') {
    try {
      handle = await window.showSaveFilePicker({
        id: `dumbledoc-${kind}`,
        suggestedName: filename,
        types: [{ description: 'DC Wizard JSON', accept: { 'application/json': ['.json'] } }],
      });
    } catch (error) {
      if (error.name === 'AbortError') return { cancelled: true, message: 'Save cancelled.' };
      if (!['SecurityError', 'NotAllowedError', 'NotSupportedError'].includes(error.name)) throw error;
    }
  }
  if (!handle) {
    download(filename, content, 'application/json');
    return { message: `Download started for “${filename}”. Your browser controls where downloads are saved.` };
  }
  const file = await handle.createWritable();
  try {
    await file.write(content);
    await file.close();
  } catch (error) {
    await file.abort().catch(() => {});
    throw error;
  }
  return { handle, message: `Saved “${handle.name}”.` };
}

export function toCsv(rows) {
  return '\uFEFF' + rows.map(row => row.map(value => {
    const text = String(value ?? '');
    // Spreadsheet apps may interpret an extracted cell as a formula.
    const safe = /^\s*[=+\-@\t\r\n＝＋－＠]/u.test(text) ? "'" + text : text;
    return '"' + safe.replaceAll('"', '""') + '"';
  }).join(',')).join('\r\n') + '\r\n';
}


export function matchTemplate(candidates, evidence, sizes = new Map()) {
  if (!candidates.length) return { warning: 'No mapped layout is available. Save a title block layout before extracting.' };
  const printedCodes = new Set([...sizes.values()].filter(size => size && size.confidence >= 65 && !size.readingConflict).map(size => size.code));
  const measured = pdfPaperSize(evidence.size);
  const text=candidates.some(layout=>(layout.criteria??[]).some(c=>c.purpose!=='verify'))?canonical(evidence.text):'';
  const scores = candidates.flatMap(template => {
    const expected = template.sheetFormat || pdfPaperSize(template.size);
    const matchesSize = template.size && ['width', 'height'].every(axis =>
      Math.abs(evidence.size[axis] - template.size[axis]) / template.size[axis] < 0.03);
    const printed = sizes.get(template);
    const usePrinted = expected && printedCodes.size === 1 && printed?.confidence >= 65 && !printed.readingConflict;
    const matchesPrinted = usePrinted && printed.code === expected;
    let points = matchesSize || (expected && measured === expected) ? 3 : template.size ? -2 : 0;
    if (usePrinted) points += matchesPrinted ? 12 : -6;
    const criteria = template.criteria ?? [];
    for (const [index, criterion] of criteria.entries()) {
      if (criterion.purpose === 'verify') continue;
      const box = criterion.scope === 'area' ? template.boxes[`match-${index}`] :
        ['titleBlock', 'legacy'].includes(criterion.scope) ? template.boxes.titleBlock : null;
      const scoped = canonical(box ? evidence.textIn(box) : '');
      const haystack = ['area', 'titleBlock'].includes(criterion.scope) ? scoped : text;
      const found = haystack.includes(canonical(criterion.text));
      if (criterion.required && text && !found) return [];
      if (found) points += criterion.required ? 4 : 2;
      if (found && criterion.scope === 'legacy' && scoped.includes(canonical(criterion.text))) points += 2;
    }
    let warning = '';
    if (!text && criteria.some(item => item.required && item.purpose !== 'verify')) {
      warning = 'Required matching text could not be verified from this page.';
    } else if (template.size && !matchesSize && !matchesPrinted) {
      warning = `Used “${template.name}” provisionally. PDF page size is ${pdfSizeLabel(evidence.size)}. Check the layout and its saved dimensions.`;
    }
    return [{ template, score: points + Math.min(5, evidence.coverage(template)), warning }];
  }).sort((first, second) => second.score - first.score);
  if (!scores.length) return { warning: 'No layout matched its required phrases. Check Matching text or assign a layout and re-extract.' };
  if (scores[1] && scores[0].score - scores[1].score < 1) {
    return { warning: `Layout match is uncertain between “${scores[0].template.name}” and “${scores[1].template.name}”. Assign a layout and re-extract.` };
  }
  const { template, score, warning } = scores[0];
  return { template, warning: warning || (score <= 0 && candidates.length > 1 ? 'Verify the suggested layout against the sheet.' : '') };
}
