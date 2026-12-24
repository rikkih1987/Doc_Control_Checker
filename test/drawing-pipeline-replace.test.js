import test from 'node:test';
import assert from 'node:assert/strict';
import { createDrawingPipeline } from '../src/drawing-pipeline.js';

const flush = () => new Promise(resolve => setImmediate(resolve));
function hold() {
  let release;
  const ready = new Promise(resolve => { release=resolve; });
  return {ready,release};
}

test('removes completed queued jobs but never tests or replaces an assigned lane', async () => {
  const gate=hold(), calls=[], handled=[], emitted=[], stats=[];
  const pipeline=createDrawingPipeline({
    probe:async id => ({next:{id}}),
    recognise:async job => {
      calls.push(job.id);
      if (job.id==='active') await gate.ready;
      return job.id;
    },
    complete:row => emitted.push(row),
    changed:counts => stats.push(counts),
  });
  for (const id of ['active','verified','other']) await pipeline.submit(id);
  const completed=pipeline.replaceQueued(job => { handled.push(job.id); return job.id!=='other'; }, () => null);
  assert.deepEqual(handled,['verified','other']);
  assert.deepEqual(completed,[{id:'verified'}]);
  assert.deepEqual(stats.at(-1),{text:0,ocrActive:1,ocrWaiting:1,retryWaiting:0,retryActive:0});
  const finished=pipeline.finish();
  gate.release(); await finished;
  assert.deepEqual(calls,['active','other']);
  assert.deepEqual(emitted,['active','other']);
});

test('can convert a priority job during finish and runs optional work only after remaining required OCR', async () => {
  const gate=hold(), calls=[];
  const pipeline=createDrawingPipeline({
    probe:async job => ({next:job}),
    recognise:async job => {
      calls.push(job.id);
      if (job.id==='active') await gate.ready;
      return job.id;
    },
    complete:() => {},
  });
  for (const job of [{id:'active'}, {id:'verified'}, {id:'R1'}, {id:'R2'}, {id:'optional',optional:true}]) {
    await pipeline.submit(job);
  }
  pipeline.prioritize(job => job.id==='verified');
  const first=pipeline.finish(), second=pipeline.finish();
  assert.deepEqual(pipeline.replaceQueued(job => job.id==='verified', job => ({...job,id:'package',optional:true})), [{id:'verified'}]);
  gate.release(); await Promise.all([first,second]);
  assert.deepEqual(calls,['active','R1','R2','package','optional']);
});

test('can remove the last waiting optional job while finish is waiting on a text probe', async () => {
  const text=hold(), calls=[], stats=[];
  const pipeline=createDrawingPipeline({
    probe:async job => {
      if (job.pending) { await text.ready; return {row:job.id}; }
      return {next:job};
    },
    recognise:job => { calls.push(job.id); return job.id; },
    complete:() => {},
    changed:state => stats.push(state),
  });
  await pipeline.submit({id:'optional',optional:true});
  const inFlight=pipeline.submit({id:'incomplete',pending:true});
  const finished=pipeline.finish();
  assert.equal(pipeline.replaceQueued(job => job.optional, () => null).length,1);
  assert.deepEqual(stats.at(-1),{text:1,ocrActive:0,ocrWaiting:0,retryWaiting:0,retryActive:0});
  text.release(); await inFlight; await finished;
  assert.deepEqual(calls,[]);
});

test('leaves the whole queue intact if a replacement callback throws', async () => {
  const gate=hold(), calls=[];
  const pipeline=createDrawingPipeline({
    probe:async job => ({next:job}),
    recognise:async job => {calls.push(job); if (job===1) await gate.ready; return job;},
    complete:() => {},
  });
  for (const job of [1,2,3]) await pipeline.submit(job);
  const error=new Error('unsafe replacement');
  assert.throws(() => pipeline.replaceQueued(job => job>1, job => {
    if (job===3) throw error;
    return null;
  }),value => value===error);
  assert.deepEqual(pipeline.replaceQueued(() => true, () => undefined),[]);
  const finished=pipeline.finish();
  gate.release(); await finished;
  assert.deepEqual(calls,[1,2,3]);
});

test('abort or fatal failure makes replacement a no-op and never starts dropped work', async () => {
  for (const stop of ['abort','fatal']) {
    const ctl=new AbortController(), gate=hold(), calls=[];
    const error=new Error('worker error');
    const pipeline=createDrawingPipeline({
      signal:ctl.signal, probe:async job => ({next:job}),
      recognise:async job => {calls.push(job); await gate.ready; throw error;},
      complete:() => {},
    });
    await pipeline.submit('active'); await pipeline.submit('queued');
    const finished=pipeline.finish();
    if (stop==='abort') {
      ctl.abort(); await finished; gate.release(); await flush();
    } else {
      gate.release(); await assert.rejects(finished,err => err===error);
    }
    assert.deepEqual(pipeline.replaceQueued(() => assert.fail('matched after stop'), () => null),[]);
    assert.deepEqual(calls,['active']);
  }
});
