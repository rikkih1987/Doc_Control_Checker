import test from 'node:test';
import assert from 'node:assert/strict';
import { installOcrWorkerPreference, sanitiseOcrWorkerCount } from '../src/ocr-worker-preference.js';

function control() {
  return {value:'', addEventListener(name, f) { this[name] = f; },
    set(value) { this.value = value; this.change(); }};
}

test('OCR workers are exactly 1 or 2, defaulting to 1 for stale or unknown values', () => {
  assert.equal(sanitiseOcrWorkerCount(2),2);
  assert.equal(sanitiseOcrWorkerCount('2'),2);
  for (const x of [0, '3', null, '02', '2.0', ' 2', {}, true, false, 1]) {
    assert.equal(sanitiseOcrWorkerCount(x),1);
  }
});

test('remembers local selection, prevents changes during a run, and reloads selection', () => {
  const select = control();
  let busy = false;
  const info = new Map();
  const storage = {getItem:key => info.get(key), setItem:(key,value) => info.set(key,value)};
  const readWorkers = installOcrWorkerPreference(select, {storage, isBusy:() => busy});
  assert.equal(select.value,'1');
  select.set('2');
  assert.equal(readWorkers(),2);
  busy = true;
  select.set('1');
  assert.equal(readWorkers(),2);
  assert.equal(select.value,'2');
  assert.equal(installOcrWorkerPreference(control(), {storage})(),2);
});

test('private/restricted storage keeps the default and accepts a session-only choice', () => {
  const select = control();
  const blocked = () => { throw new Error('access denied'); };
  const readWorkers = installOcrWorkerPreference(select, {storage:{getItem:blocked,setItem:blocked}});
  assert.equal(readWorkers(),1);
  select.set('2');
  assert.equal(readWorkers(),2);
});
