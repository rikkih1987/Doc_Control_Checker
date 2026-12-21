import { parseDrawingCheck, testDrawingCheck } from './checks.js';

export const maxExampleCount = 50;
export const exampleFields = new Set(['number', 'title']);
export function exampleLines(value) {
  return String(value ?? '').split(/\r\n?|\n/).map(line => line.trim()).filter(Boolean);
}

function numberDraft(examples) {
  const normal = examples.map(value => value.normalize('NFKC').replace(/[–—]/g, '-').replace(/\s+/g, ' ').toUpperCase());
  if (normal.some(value => /\.PDF$/.test(value) || !/^[A-Z0-9]+(?:[-_./ :+|~]{1,5}[A-Z0-9]+)*$/.test(value))) {
    throw new Error('Use a drawing number made of letters and digits, with separators such as -, . or /. Leave out the PDF extension.');
  }
  const chunks = normal.map(value => value.split(/([-_./ :+|~]+)/));
  const shape = value => value.replace(/[A-Z]/g, '@').replace(/[0-9]/g, '#');
  const base = chunks[0];
  if (base.length > 39) throw new Error('Use up to 20 segments.');
  if (chunks.some(line => line.length !== base.length || line.some((part, i) => i % 2 && part !== base[i]))) {
    throw new Error('These examples use different separators or segment counts. Use examples of one format, or build the check manually.');
  }
  const observed = [];
  const segments = base.flatMap((part, i) => {
    if (i % 2) return [];
    const codes = [...new Set(chunks.map(line => line[i]))];
    if (codes.some(code => code.length > 100)) throw new Error('Each segment can have up to 100 characters.');
    const same = codes.every(code => shape(code) === shape(part));
    const index = i / 2;
    observed.push(codes);
    return [{
      name: 'Segment ' + (index + 1), separator: base[i - 1] ?? '',
      rule: same ? { kind: 'mask', value: shape(part) } : { kind: 'allowed', value: codes.join(', ') },
      suffixes: '', conditions: [],
    }];
  });
  return { check: { field: 'number', kind: 'segments', values: [], segments }, observed };
}

function titleDraft(examples) {
  const headings = examples.map(example => example.match(/^(.+?)\s*(\s[-–—]\s|:\s)\s*(.+)$/u));
  if (headings.every(Boolean)) {
    const prefix = headings[0][0].slice(0, -headings[0][3].length).trim().replace(/\d/g, '#');
    const ends = headings.map(item => item[3]);
    const check = { field: 'title', kind: 'titlePattern', values: [prefix, ...ends], segments: [] };
    try {
      const parsed = parseDrawingCheck(check);
      if (examples.every(example => !testDrawingCheck(parsed, example))) return { check };
    } catch { /* Fall back to a non-empty title, not a guessed pattern. */ }
  }
  return { check: { field: 'title', kind: 'required', values: [], segments: [] } };
}

export function draftFromExamples(field, examples) {
  if (!exampleFields.has(field)) throw new Error('Choose Drawing number or Drawing title.');
  examples = [...new Set(examples)];
  if (!examples.length || examples.length > maxExampleCount || examples.some(line => line.length > 300)) {
    throw new Error(`Paste 1 to ${maxExampleCount} distinct correct examples, one per line, up to 300 characters each.`);
  }
  return field === 'number' ? numberDraft(examples) : titleDraft(examples);
}
