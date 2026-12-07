import test from 'node:test';
import assert from 'node:assert/strict';
import { runDrawingBatches, queueDrawingExtraction, loadingCoverage } from '../src/drawing-batches.js';
import { runPdfIntake } from '../src/pdf-intake.js';

test('large selections use bounded windows of up to 100 PDFs', async () => {
  const files = Array.from({length:212},(_,i)=>i);
  const scheduled = [];
  const ctrl = new AbortController();
  assert.deepEqual(await runDrawingBatches(files,{
    signal:ctrl.signal,
    async loadBatch(batch, offset) { scheduled.push([offset,batch.length]);return []; },
  }),[]);
  assert.deepEqual(scheduled,[[0,100],[100,100],[200,12]]);
});

test('review can receive ready drawings while the first PDF read stalls', async () => {
  const controller = new AbortController();
  const reviewed = [];
  let release;
  let activeExtraction = 0, maxExtraction = 0;
  const gate = new Promise(resolve => release = resolve);
  const extract = queueDrawingExtraction(controller.signal,async file => {
    maxExtraction = Math.max(maxExtraction,++activeExtraction);
    await new Promise(resolve => setImmediate(resolve));
    reviewed.push(file);
    activeExtraction--;
  });
  const result = runDrawingBatches([0,1,2,3],{
    signal:controller.signal,
    loadBatch(files) {
      return runPdfIntake(files,{signal:controller.signal,update(){},consume:extract,async load(file) {
        if (file === 0) await gate;
        return file;
      }});
    },
  });
  for (let i = 0; i < 4; ++i) await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(reviewed,[1,2,3]);
  release();
  assert.deepEqual(await result,[]);
  assert.deepEqual(reviewed,[1,2,3,0]);
  assert.equal(maxExtraction,1);
});

test('stop preserves the completed work and returns unchecked files from current and future windows', async () => {
  const ctrl = new AbortController();
  assert.deepEqual(await runDrawingBatches([1,2,3,4,5,6,7,8],{
    signal:ctrl.signal, size:2,
    async loadBatch(batch, offset) {
      if (offset === 0) return [];
      ctrl.abort();
      return batch.slice(1);
    },
  }),[4,5,6,7,8]);
});

test('stop lets only active extraction finish, leaving connected queued files for a later run', async () => {
  const ctrl = new AbortController();
  let release;
  const gate = new Promise(resolve => release = resolve);
  const visited = [];
  const extract = queueDrawingExtraction(ctrl.signal,async file => { visited.push(file); await gate; });
  const work = [extract(1),extract(2),extract(3)];
  await Promise.resolve();
  ctrl.abort();
  release();
  await Promise.all(work);
  assert.deepEqual(visited,[1]);
});

test('coverage cannot go complete in the gap between drawing windows', () => {
  const complete = {incomplete:false,pending:0,label:'Complete'};
  assert.equal(loadingCoverage(complete,true).incomplete,true);
  assert.equal(loadingCoverage(complete,false),complete);
});
