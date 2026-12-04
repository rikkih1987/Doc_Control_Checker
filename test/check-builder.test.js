import test from 'node:test';
import assert from 'node:assert/strict';
import { checkFormatPreview, drawingCheckSetup, evaluateDraftCheck, newDrawingCheck } from '../src/check-builder-model.js';
import { parseDrawingCheck, testDrawingCheck } from '../src/checks.js';

const row = (number, options = {}) => ({ number: 1,
  input: { name: `${number}.pdf`, pages: 1 },
  values: { number: { value: number }, revision: { value: 'P03' } }, ...options,
});
const segments = [
  { name: 'Discipline', rule: { kind: 'allowed', value: 'A, S' } },
  { name: 'Sequence', separator: '-', rule: { kind: 'mask', value: '####' },
    conditions: [{ source: 0, values: 'S', rule: { kind: 'range', digits: 4, min: 2000, max: 3000 } }] },
];

test('segmented example has a preview and failure identifies the exact conditional rule', () => {
  const rule = parseDrawingCheck({ ...newDrawingCheck(), field: 'number', kind: 'segments', segments });
  assert.equal(checkFormatPreview(segments), '[DISCIPLINE]-[####]');
  assert.equal(testDrawingCheck(rule, 'A-1500'), '');
  assert.match(testDrawingCheck(rule, 'S-1500'), /Sequence.*between 2000 and 3000.*Discipline.*S/);
});

test('pack tests distinguish passed, failed and not-evaluated and do not alter sheets', () => {
  const good = row('A-1');
  const bad = row('A-2', { values: { revision: { value: 'P04' } } });
  const blank = row('A-3', { values: {}, template: { boxes: { revision: {} } } });
  const unmapped = row('A-4', { values: {} });
  const unread = row('A-5', { error: 'Skipped' });
  const rows = [good, bad, blank, unmapped, unread];
  const original = structuredClone(rows);
  const outcome = evaluateDraftCheck({ field: 'revision', kind: 'allowed', values: ['P03'] }, rows);
  assert.equal(outcome.passed, 1);
  assert.equal(outcome.failed.length, 2);
  assert.equal(outcome.notEvaluated.length, 2);
  assert.match(outcome.failed[0].reason, /P04.*P03/);
  assert.match(outcome.notEvaluated[0].reason, /not mapped/);
  assert.deepEqual(rows, original);
});

test('file checks distinguish multi-sheet comparisons from filename-only rules', () => {
  const rows = [row('A-1', { input: { name: 'A-1_P03.pdf', pages: 1 } }),
    row('A-2', { input: { name: 'A-2.pdf', pages: 2 } })];
  assert.equal(evaluateDraftCheck({ field: 'filename', kind: 'filenameRevision' }, rows).notEvaluated.length, 1);
  assert.equal(evaluateDraftCheck({ field: 'filename', kind: 'mask', values: ['A-*'] }, rows).passed, 2);
});

test('a key-plan check identifies mapping gaps and does not pass an uncertain reading', () => {
  const rule = { field: 'keyPlanPresence', kind: 'exists' };
  assert.equal(drawingCheckSetup(rule, []), 'Needs mapping');
  const mapped = { name: 'Structural', boxes: { keyPlanPresence: {} }, presenceReferences: { keyPlanPresence: 'reference' } };
  assert.equal(drawingCheckSetup(rule, [mapped]), '');
  assert.equal(drawingCheckSetup(rule, [mapped, { name: 'Arch', boxes: { title: {} } }]), 'Some layouts unmapped');
  const make = status => row('A-1', { template: mapped, presence: { keyPlanPresence: { status } } });
  const results = evaluateDraftCheck(rule, ['present', 'missing', 'uncertain', 'untested'].map(make));
  assert.equal(results.passed, 1);
  assert.equal(results.failed.length, 1);
  assert.equal(results.notEvaluated.length, 2);
});

const allowed = value => ({ kind: 'allowed', value });
const range = (min, max) => ({ kind: 'range', digits: 4, min, max });
const segmented = segments => parseDrawingCheck({ field: 'number', kind: 'segments', segments });
const detailedSegments = [
  { name: 'Discipline', rule: allowed('A, S, M'), suffixes: 'X' },
  { name: 'Sequence', separator: '-', rule: range(1100, 1800), suffixes: 'a, b, ALT, a',
    conditions: [{ source: 0, values: 'S', rule: range(1000, 2000) },
      { source: 0, values: 'A', rule: range(1000, 1999) }] },
  { name: 'Location', separator: '-', rule: { kind: 'mask', value: '@###' }, suffixes: 'E' },
  { name: 'Level', separator: '.', rule: allowed('5'), suffixes: 'UP' },
  { name: 'Sheet', separator: '.', rule: allowed('0') },
];

test('mixed separators, conditional inclusive ranges and optional per-segment suffixes combine', () => {
  const check = segmented(detailedSegments);
  for (const value of ['S-2000-A100.5.0', 'S-2000A-A100.5.0', 'SX-1000ALT-A100E.5UP.0',
    'A-1999B-A100.5.0', 'M-1800-A100.5.0', '  s–2000a–a100.5.0  ']) {
    assert.equal(testDrawingCheck(check, value), '', value);
  }
  for (const [value, expected] of [
    ['A-2000A-A100.5.0', /Sequence.*2000A.*between 1000 and 1999.*Discipline.*A/],
    ['SX-2001A-A100.5.0', /Sequence.*2001A.*between 1000 and 2000.*Discipline.*S/],
    ['M-2000-A100.5.0', /between 1100 and 1800/],
    ['S-2000Z-A100.5.0', /suffix.*Z.*allowed suffixes/],
    ['S-2000AA-A100.5.0', /suffix.*AA/],
    ['S-2000-A100-5.0', /separator “\.” before Level/],
    ['S-2000+A100.5.0', /separator “-” before Location/],
    ['S-2000-A100.5.0.7', /extra characters/],
    ['S-2000-A100.5.0A', /Sheet.*one of 0/],
  ]) assert.match(testDrawingCheck(check, value), expected, value);

  const restored = parseDrawingCheck(JSON.parse(JSON.stringify(check)));
  assert.deepEqual(restored, check);
  assert.equal(checkFormatPreview(restored.segments), '[DISCIPLINE](X)?-[0000](A|B|ALT)?-[@###](E)?.[LEVEL](UP)?.[SHEET]');
  const results = evaluateDraftCheck(restored, [row('S-2000A-A100.5.0'), row('A-2000A-A100.5.0')]);
  assert.equal(results.passed, 1);
  assert.match(results.failed[0].reason, /when Discipline is “A”/);
});

test('literal separators and suffix code precedence are deterministic', () => {
  const check = segmented([
    { name: 'Discipline', rule: allowed('S, SX'), suffixes: 'X' },
    { name: 'Sequence', separator: ' + ', rule: range(1000, 1999),
      conditions: [{ source: 0, values: 'SX', rule: range(2000, 3000) }] },
  ]);
  assert.equal(testDrawingCheck(check, 'SX + 2000'), '');
  assert.match(testDrawingCheck(check, 'SX + 1999'), /when Discipline is “SX”/);
  assert.match(testDrawingCheck(check, 'SX+2000'), /␠\+␠/);
  assert.throws(() => segmented([{ ...detailedSegments[0], suffixes: 'A-B' }]), /comma-separated suffixes/);
  assert.throws(() => segmented([detailedSegments[0], { ...detailedSegments[1], separator: 'Letter' }]), /enter a separator/);
});
