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
    return {
      name, phrases: [...unique.values()], match: draft?.match === 'all' ? 'all' : 'any',
      source: ['auto', 'text', 'ocr'].includes(draft?.source) ? draft.source : 'auto',
      area: draft?.area === 'titleBlock' ? 'titleBlock' : 'page',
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
