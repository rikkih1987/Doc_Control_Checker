import test from 'node:test';
import assert from 'node:assert/strict';
import { drawingColumnLayout, moveDrawingColumn } from '../src/drawing-grid-columns.js';

const columns = [
  { key: 'select', fixed: true }, { key: 'number', fixed: true },
  { key: 'standard:title', legacy: 'Title' }, { key: 'rev' }, { key: 'standard:status', legacy: 'Status' },
  { key: 'custom:STATUS', legacy: 'Status' },
];

test('shows fixed identifiers and hides only separately keyed columns', () => {
  const saved = drawingColumnLayout(columns, ['standard:status', 'number'],
    new Set(['number', 'standard:status']), new Set(['Title']));
  assert.deepEqual(saved.filter(x => x.visible).map(x => x.key), ['select', 'number', 'rev', 'custom:STATUS']);
  assert.deepEqual(saved.map(x => x.index), [0, 1, 4, 2, 3, 5], 'matches the data cell indices');
});

test('reorders available fields without losing settings for fields in another layout', () => {
  const next = moveDrawingColumn(columns, ['rev', 'custom:OTHER'], 'standard:status', -1);
  assert.deepEqual(next, ['rev', 'standard:status', 'standard:title', 'custom:STATUS', 'custom:OTHER']);
  assert.deepEqual(drawingColumnLayout(columns, next).map(x => x.key), ['select', 'number', ...next.slice(0,4)]);
  assert.equal(moveDrawingColumn(columns, next, 'number', 1), next);
  assert.equal(moveDrawingColumn(columns, next, 'rev', -1), next);
});
