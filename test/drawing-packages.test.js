import test from 'node:test';
import assert from 'node:assert/strict';
import { matchDrawingPackages, parseDrawingPackages } from '../src/drawing-packages.js';
import { checkRegister, parseRules } from '../src/checks.js';

test('normalises labels and deduplicates alternative phrases without losing display text', () => {
  assert.deepEqual(parseDrawingPackages([
    { name: ' Steel   frame ', phrases: ['Frame schedule', ' frame-schedule ', 'Grid S'], match: 'all', source: 'ocr', area: 'titleBlock' },
  ]), [
    { name: 'Steel frame', phrases: ['Frame schedule', 'Grid S'], match: 'all', source: 'ocr', area: 'titleBlock' },
  ]);
  assert.throws(() => parseDrawingPackages([
    { name: 'Steel', phrases: ['FRAME'] }, { name: ' STEEL ', phrases: ['BRACING'] },
  ]), /already exists/);
  assert.throws(() => parseDrawingPackages([{ name: 'Steel', phrases: [] }]), /distinct phrases/);
  assert.deepEqual(parseRules().drawingPackages, []);
});

test('a sheet can belong to multiple packages, but nearby numeric words are not the same phrase', async () => {
  const packages = parseDrawingPackages([
    { name: 'Steel', phrases: ['steel frame', 'not needed'] },
    { name: 'Level Ten', phrases: ['LEVEL 10', 'steel frame'], match: 'all' },
    { name: 'Level One', phrases: ['level 1'] },
    { name: 'Title Block', phrases: ['Level 10'], area: 'titleBlock', source: 'text' },
  ]);
  let ocrReads = 0;
  const matches = await matchDrawingPackages(packages, {
    readText: area => area === 'page' ? 'LEVEL-10\nSTEEL FRAME' : 'sheet number only',
    readOcr: () => { ocrReads++; return 'unexpected'; },
  });
  assert.deepEqual(matches, ['Steel', 'Level Ten']);
  assert.equal(ocrReads, 0);
});

test('OCR is lazy, once per region, and unavailable OCR is just an unmatched package', async () => {
  const packages = parseDrawingPackages([
    { name: 'Frame', phrases: ['primary steel'] },
    { name: 'Phase A', phrases: ['phase a'], source: 'ocr' },
    { name: 'PDF only', phrases: ['steel'], source: 'text' },
    { name: 'Title region', phrases: ['steel'], area: 'titleBlock', source: 'ocr' },
  ]);
  const seen = [];
  assert.deepEqual(await matchDrawingPackages(packages, {
    readText: () => '',
    readOcr(area) {
      seen.push(area);
      if (area === 'titleBlock') throw new Error('Could not read box');
      return 'Primary steel – Phase\nA';
    },
  }), ['Frame', 'Phase A']);
  assert.deepEqual(seen, ['page','titleBlock']);
});

test('packages and legacy verify-only phrase misses never generate drawing issues', () => {
  const legacy = { criteria: [{ required: true, purpose: 'verify', text: 'Phase A' }] };
  const row = { input: { name: 'sheet.pdf' }, values: {}, template: legacy,
    matchingText: [{ index: 0, status: 'missing' }], packages: [] };
  checkRegister([row], parseRules({ drawingPackages: [{ name: 'Phase A', phrases: ['Phase A'] }] }));
  assert.deepEqual(row.issues, []);
});
