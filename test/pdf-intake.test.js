import test from 'node:test';
import assert from 'node:assert/strict';
import { runPdfIntake } from '../src/pdf-intake.js';
import { withDrawingDeadline } from '../src/drawing-deadline.js';

test('PDF intake bounds concurrency and reports finished work', async () => {
  const signal = new AbortController().signal;
  let active = 0, max = 0;
  const files = Array.from({length:12},(_,index) => index);
  const progress = [];
  const remaining = await runPdfIntake(files,{signal,update:state => progress.push(state),async load() {
    max = Math.max(max,++active);
    await new Promise(resolve => setImmediate(resolve));
    active--;
  }});
  assert.equal(max,3);
  assert.equal(progress[0].checked,0);
  assert.equal(progress.at(-1).checked,files.length);
  assert.deepEqual(remaining,[]);
});

test('cancelling intake releases a stalled PDF and returns only files not checked', async () => {
  const controller = new AbortController();
  const started = [];
  const files = [0,1,2,3,4,5];
  const result = runPdfIntake(files,{signal:controller.signal,update(){},async load(file) {
    started.push(file);
    if (file === 1) return true;
    try {
      await withDrawingDeadline(() => new Promise(() => {}),30_000,{signal:controller.signal});
    } catch (error) {
      assert.equal(error.name,'AbortError');
      return false;
    }
  }});
  await new Promise(resolve => setImmediate(resolve));
  controller.abort(new DOMException('Stopped','AbortError'));
  assert.deepEqual(started,[0,1,2,3]);
  assert.deepEqual(await result,[0,2,3,4,5]);
});
