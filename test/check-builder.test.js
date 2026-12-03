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
