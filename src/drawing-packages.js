// Package labels are classification metadata, not drawing validation rules.
export const maxDrawingPackages = 50;
export const maxPackagePhrases = 30;
const maxNameLength = 80;
const maxPhraseLength = 160;

export const blankDrawingPackage = () => ({ name: '', phrases: [], match: 'any', source: 'auto', area: 'page' });

export function normalisePackagePhrase(value) {
  return String(value ?? '').normalize('NFKC').toUpperCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function nameKey(value) {
  return String(value ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ').toUpperCase();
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

/**
 * Evaluate package rules for the evidence in their requested area. Auto uses PDF
 * text if present and OCR otherwise. Read OCR at most once for a given area,
 * regardless of how many rules need it. A missing/unreadable area is not a match.
 */
export async function matchDrawingPackages(packages, { readText, readOcr }) {
  const knownText = new Map();
  const knownOcr = new Map();
  const matches = [];
  function cached(map, area, read) {
    if (!map.has(area)) map.set(area, Promise.resolve().then(() => read(area)).then(normalisePackagePhrase).catch(() => ''));
    return map.get(area);
  }
  for (const rule of packages ?? []) {
    if (rule.manualOnly) continue;
    const area = rule.area ?? 'page';
    let text = rule.source === 'ocr' ? '' : await cached(knownText, area, readText);
    if (!text && rule.source !== 'text' && readOcr) text = await cached(knownOcr, area, readOcr);
    if (!text) continue;
    const searchable = ` ${text} `;
    const phrases = rule.phrases.map(normalisePackagePhrase).filter(Boolean);
    const contains = phrase => searchable.includes(` ${phrase} `);
    if (phrases.length && (rule.match === 'all' ? phrases.every(contains) : phrases.some(contains))) matches.push(rule.name);
  }
  return matches;
}
