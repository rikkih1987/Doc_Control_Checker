import test from 'node:test';
import assert from 'node:assert/strict';
import { runDrawingBatches, loadingCoverage } from '../src/drawing-batches.js';

test('a short first batch is ready before following PDF reads finish', async () => {
  const files = Array.from({length:28},(_,i)=>i);
  const stage = [];
  const ctrl = new AbortController();
  assert.deepEqual(await runDrawingBatches(files,{
    signal:ctrl.signal,
    async loadBatch(batch, offset) { stage.push(['load',offset,batch.length]);return []; },
    async extractBatch() { stage.push(['extract']); },
  }),[]);
  assert.deepEqual(stage,[['load',0,5],['extract'],['load',5,20],['extract'],['load',25,3],['extract']]);
});

test('stop preserves the completed batch and returns the unchecked files from current and future chunks', async () => {
  const ctrl = new AbortController();
  let reviewed = 0;
  assert.deepEqual(await runDrawingBatches([1,2,3,4,5,6,7,8],{
    signal:ctrl.signal, first:2, later:3,
    async loadBatch(batch, offset) {
      if (!offset) return [];
      ctrl.abort();
      return batch.slice(1);
    },
    async extractBatch() { reviewed++; },
  }),[4,5,6,7,8]);
  assert.equal(reviewed,1);
});

test('coverage cannot go complete in the gap between batches', () => {
  const complete = {incomplete:false,pending:0,label:'Complete'};
  assert.equal(loadingCoverage(complete,true).incomplete,true);
  assert.equal(loadingCoverage(complete,false),complete);
});
