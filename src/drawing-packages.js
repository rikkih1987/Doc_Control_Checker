import { deferDrawingOcr } from './drawing-pipeline.js';
// Package labels are classification metadata, not drawing validation rules.
export const maxDrawingPackages = 50;
export const maxPackagePhrases = 30;
const maxNameLength = 80;
const discoverySources = new Set(['PDF text', 'SHX comment', 'OCR']);
const maxPhraseLength = 160;

export const blankDrawingPackage = () => ({ name: '', phrases: [], match: 'any', source: 'auto', area: 'page' });

export function normalisePackagePhrase(value) {
  return String(value ?? '').normalize('NFKC').toUpperCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function nameKey(value) {
  return String(value ?? '').normalize('NFC').trim().replace(/\s+/g, ' ').toUpperCase();
}

const fieldArea = /^field:([a-z][a-zA-Z0-9-]{0,63})$/;
const fullPage = Object.freeze({ x: 0, y: 0, width: 1, height: 1 });

export function validPackageBox(box) {
  const { x, y, width, height } = box ?? {};
  return [x, y, width, height].every(Number.isFinite) &&
    x >= 0 && y >= 0 && width >= 0.001 && height >= 0.001 &&
    x + width <= 1.000001 && y + height <= 1.000001;
}

export function packageLayoutKey(name) {
  return nameKey(name);
}

function packageRegions(regions, label) {
  if (regions == null) return [];
  if (!Array.isArray(regions) || regions.length > 50) throw new Error(`Package “${label}”: use up to 50 mapped layouts.`);
  const keys = new Set();
  return regions.map(region => {
    const layout = typeof region?.layout === 'string' ? region.layout.trim() : '';
    const key = packageLayoutKey(layout);
    if (!key || layout.length > 80 || keys.has(key) || !validPackageBox(region?.box)) {
      throw new Error(`Package “${label}”: use one valid mapped area per layout.`);
    }
    keys.add(key);
    const { x, y, width, height } = region.box;
    return { layout, box: { x, y, width, height } };
  });
}

export function packageAreaOptions(layouts) {
  const fields = new Map();
  for (const layout of layouts) {
    for (const { id, label } of layout.fields ?? []) {
      if (Object.hasOwn(layout.boxes ?? {}, id) && validPackageBox(layout.boxes[id])) fields.set(`field:${id}`, label);
    }
    if (validPackageBox(layout.boxes?.sheetSize)) fields.set('field:sheetSize', 'Printed sheet size');
  }
  return [...fields].sort((a, b) => a[1].localeCompare(b[1]));
}

export function packageSearchBox(rule, layout) {
  const area = rule.area ?? 'page';
  if (area === 'page') return fullPage;
  let box;
  if (area === 'custom') {
    const key = packageLayoutKey(layout?.name);
    box = key ? rule.regions?.find(region => packageLayoutKey(region.layout) === key)?.box : undefined;
  } else if (area === 'titleBlock') {
    box = layout?.boxes?.titleBlock;
  } else {
    const id = fieldArea.exec(area)?.[1];
    if (id && (id === 'sheetSize' || layout?.fields?.some(field => field.id === id)) &&
        Object.hasOwn(layout?.boxes ?? {}, id)) box = layout.boxes[id];
  }
  return validPackageBox(box) ? box : undefined;
}

export function resolvePackageAreas(packages, layout) {
  const boxes = new Map();
  const resolved = [];
  for (const rule of packages ?? []) {
    if (rule.manualOnly) continue;
    const box = packageSearchBox(rule, layout);
    if (!box) continue;
    const key = rule.area == null || rule.area === 'page' ? 'page' : [box.x, box.y, box.width, box.height].join(',');
    boxes.set(key, box);
    resolved.push({ ...rule, area: key });
  }
  return { resolved, boxes };
}

export function parseDrawingPackages(input) {
  if (input == null) return [];
  if (!Array.isArray(input) || input.length > maxDrawingPackages) throw new Error(`Use up to ${maxDrawingPackages} drawing packages.`);
  const names = new Set();
  return input.map((draft, index) => {
    const position = index + 1;
    const name = String(draft?.name ?? '').trim().replace(/\s+/g, ' ');
    if (!name || name.length > maxNameLength) {
      throw new Error(`Package ${position}: enter a name of up to ${maxNameLength} characters.`);
    }
    const key = nameKey(name);
    if (names.has(key)) throw new Error(`Package “${name}” already exists. Give each package a different name.`);
    names.add(key);
    if (draft?.manualOnly === true) return { ...blankDrawingPackage(), name, manualOnly: true };
    if (draft?.discover === true) {
      const area = draft.area;
      if (area !== 'custom' && !(typeof area === 'string' && fieldArea.test(area))) {
        throw new Error(`Package source “${name}”: choose a mapped field or draw a package area.`);
      }
      const regions = packageRegions(draft?.regions, name);
      if (area === 'custom' && !regions.length) throw new Error(`Package source “${name}”: draw a package area for at least one layout.`);
      return {
        ...blankDrawingPackage(), name, discover: true,
        source: ['auto', 'text', 'ocr'].includes(draft.source) ? draft.source : 'auto',
        area, ...(regions.length ? { regions } : {}),
      };
    }
    const supplied = Array.isArray(draft?.phrases) ? draft.phrases : String(draft?.phrases ?? '').split(/\r?\n/);
    const unique = new Map();
    for (const phrase of supplied) {
      const text = String(phrase ?? '').trim().replace(/\s+/g, ' ');
      const value = normalisePackagePhrase(text);
      if (!value) continue;
      if (text.length > maxPhraseLength) throw new Error(`Package “${name}”: keep each phrase to ${maxPhraseLength} characters or fewer.`);
      if (!unique.has(value)) unique.set(value, text);
    }
    if (!unique.size || unique.size > maxPackagePhrases) {
      throw new Error(`Package “${name}”: enter between 1 and ${maxPackagePhrases} distinct phrases.`);
    }
    const area = ['titleBlock', 'custom'].includes(draft?.area) ||
      (typeof draft?.area === 'string' && fieldArea.test(draft.area)) ? draft.area : 'page';
    if (draft?.area != null && draft.area !== 'page' && area === 'page')
      throw new Error(`Package “${name}”: choose a valid Look in area.`);
    const regions = packageRegions(draft?.regions, name);
    if (area === 'custom' && !regions.length) throw new Error(`Package “${name}”: draw a package area for at least one layout.`);
    return {
      name, phrases: [...unique.values()], match: draft?.match === 'all' ? 'all' : 'any',
      source: ['auto', 'text', 'ocr'].includes(draft?.source) ? draft.source : 'auto',
      area, ...(regions.length ? { regions } : {}),
    };
  });
}

// Keep punctuation and numbers significant. Only normalize Unicode composition,
// case and whitespace. One entire field/crop is treated as one package label.
export function discoveredPackageLabel(value) {
  if (typeof value !== 'string' || /[\u0000-\u0008\u000e-\u001f\u007f\ufffd]/u.test(value)) return '';
  const label = value.normalize('NFC').trim().replace(/\s+/gu, ' ').toUpperCase();
  return label.length <= maxNameLength && /[\p{L}\p{N}]/u.test(label) && !['N/A', 'N.A.', 'TBC', 'TBD'].includes(label) ? label : '';
}

export function validatePackageDiscoveries(items) {
  return (Array.isArray(items) ? items : []).slice(0, maxDrawingPackages).flatMap(item => {
    const label = discoveredPackageLabel(item?.label);
    const rule = typeof item?.rule === 'string' ? item.rule.trim() : '';
    const source = item?.source;
    if (!label || !rule || rule.length > maxNameLength || !discoverySources.has(source)) return [];
    const confidence = typeof item.confidence === 'number' && Number.isFinite(item.confidence)
      ? Math.max(0, Math.min(100, Math.round(item.confidence))) : null;
    return [{ label, rule, source, ...(source === 'OCR' && confidence !== null ? { confidence } : {}) }];
  });
}

const confusable = new Map([['O','0'],['I','1'],['L','1'],['Z','2'],['S','5'],['G','6'],['B','8']]);
const lookalikeKey = label => label.replace(/[OILZSGB]/g, ch => confusable.get(ch));

// Advisory only. Distinct observed values never collapse into a grouping key.
// Use per-source buckets and bounded evidence examples instead of pairwise
// comparison of thousands of unrelated labels.
export function packageLookalikes(rows) {
  const byGroup = new Map();
  for (const row of rows) for (const { label, rule, source } of row.packageDiscoveries ?? []) {
    const key = JSON.stringify([nameKey(rule), lookalikeKey(label)]);
    if (!byGroup.has(key)) byGroup.set(key, { rule, labels:new Map(), ocr:false });
    const group = byGroup.get(key);
    group.ocr ||= source === 'OCR';
    if (!group.labels.has(label)) group.labels.set(label, { label, count:0, examples:[] });
    const entry = group.labels.get(label);
    entry.count++;
    if (entry.examples.length < 3) entry.examples.push({ row, source });
  }
  return [...byGroup.values()].filter(group => group.ocr && group.labels.size > 1)
    .map(({ rule, labels }) => ({ rule, labels:[...labels.values()] }));
}

/**
 * Evaluate phrase rules and discovery sources in their configured areas. Auto
 * uses native PDF/SHX evidence, then OCR if needed. OCR is read once per area.
 */
export async function classifyPackageReadings(packages, { readText, readDiscoveryText, readOcr }) {
  const knownText = new Map();
  const knownDiscovery = new Map();
  const knownOcr = new Map();
  const names = [];
  const discoveries = [];
  function cached(map, area, read) {
    if (!map.has(area)) map.set(area, Promise.resolve().then(() => read?.(area)).catch(error => {
      if (error === deferDrawingOcr) throw error;
      return '';
    }));
    return map.get(area);
  }
  function isReading(value) { return value && typeof value === 'object'; }
  const textOf = value => isReading(value) ? value.text : value;
  for (const rule of packages ?? []) {
    if (rule.manualOnly) continue;
    const area = rule.area ?? 'page';
    if (rule.discover) {
      const native = rule.source === 'ocr' ? '' : await cached(knownDiscovery, area, readDiscoveryText);
      let label = discoveredPackageLabel(textOf(native));
      let source = native?.source === 'SHX comment' ? 'SHX comment' : 'PDF text';
      let confidence;
      if (!label && rule.source !== 'text' && readOcr) {
        const ocr = await cached(knownOcr, area, readOcr);
        confidence = Number.isFinite(ocr?.confidence) ? Math.round(ocr.confidence) : 0;
        // A weak OCR read should not invent a package from drawing linework.
        label = confidence >= 60 ? discoveredPackageLabel(textOf(ocr)) : '';
        source = 'OCR';
      }
      if (label) {
        names.push(label);
        discoveries.push({ label, rule:rule.name, source, ...(source === 'OCR' ? { confidence } : {}) });
      }
      continue;
    }
    const native = rule.source === 'ocr' ? '' : await cached(knownText, area, readText);
    let text = normalisePackagePhrase(textOf(native));
    if (!text && rule.source !== 'text' && readOcr) text = normalisePackagePhrase(textOf(await cached(knownOcr, area, readOcr)));
    if (!text) continue;
    const searchable = ` ${text} `;
    const phrases = rule.phrases.map(normalisePackagePhrase).filter(Boolean);
    const contains = phrase => searchable.includes(` ${phrase} `);
    if (phrases.length && (rule.match === 'all' ? phrases.every(contains) : phrases.some(contains))) names.push(rule.name);
  }
  return { names, discoveries };
}

export async function matchDrawingPackages(packages, reads) {
  return (await classifyPackageReadings(packages, reads)).names;
}
