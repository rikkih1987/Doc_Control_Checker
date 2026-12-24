import test from 'node:test';
import assert from 'node:assert/strict';
import { createDrawingPipeline } from '../src/drawing-pipeline.js';

function gate() {
  let release, reject;
  const ready = new Promise((resolve,error) => { release=resolve; reject=error; });
  return {ready,release,reject};
}
const flush = () => new Promise(resolve => setImmediate(resolve));

test('uses stable reusable lane IDs and starts prioritised queued jobs without interrupting active lanes', async () => {
  const held = [gate(),gate(),gate(),gate()], started = [], changes = [];
  const pipeline = createDrawingPipeline({
    slowLimit:2, probe:async job => ({next:job}),
    recognise:async (job,lane) => { started.push([job,lane]); await held[job].ready; return job; },
    complete:() => {}, changed:value => changes.push(value),
  });
  for (const job of [0,1,2,3]) await pipeline.submit(job);
  pipeline.prioritize(job => job === 3);
  await flush();
  assert.deepEqual(started,[[0,0],[1,1]]);
  assert.deepEqual(changes.at(-1),{text:0,ocrActive:2,ocrWaiting:2,retryWaiting:0,retryActive:0});
  held[1].release();
  await flush();
  assert.deepEqual(started,[[0,0],[1,1],[3,1]]);
  held[0].release();
  await flush();
  assert.deepEqual(started,[[0,0],[1,1],[3,1],[2,0]]);
  held[3].release(); held[2].release();
  await pipeline.finish();
  assert.deepEqual(changes.at(-1),{text:0,ocrActive:0,ocrWaiting:0,retryWaiting:0,retryActive:0});
});

test('optional OCR waits for finish, outstanding probes and every required OCR lane', async () => {
  const text = gate(), required = gate(), started = [], published = [];
  const pipeline = createDrawingPipeline({
    slowLimit:2,
    probe: async job => {
      if (job.wait) await text.ready;
      return { next:job };
    },
    recognise: async (job,lane) => {
      started.push([job.id,lane]);
      if (job.wait) await required.ready;
      return job.id === 'required' ? {row:'Ready for review',followUp:{id:'classify later'}} : job.id;
    },
    complete:result => published.push(result),
  });
  await pipeline.submit({id:'first optional',optional:true});
  const inFlight = pipeline.submit({id:'required',wait:true});
  await flush();
  assert.deepEqual(started,[]);
  pipeline.prioritize(job => job.id === 'first optional');
  const finished = pipeline.finish();
  await flush();
  assert.deepEqual(started,[]);
  text.release(); await inFlight; await flush();
  assert.deepEqual(started,[['required',0]]);
  assert.deepEqual(published,[]);
  required.release(); await finished;
  assert.deepEqual(started,[['required',0],['first optional',0],['classify later',1]]);
  assert.deepEqual(published,['Ready for review','first optional','classify later']);
});

test('replacing or clearing priority restores stable FIFO for queued work only', async () => {
  const held=gate(), started=[];
  const pipeline=createDrawingPipeline({
    probe:async job => ({next:job}),
    recognise:async job => { started.push(job); if (job===1) await held.ready; return job; },
    complete:() => {},
  });
  await pipeline.submit(1);
  pipeline.prioritize(job => job === 4);
  await pipeline.submit(2); await pipeline.submit(3); await pipeline.submit(4);
  pipeline.prioritize(null);
  held.release(); await pipeline.finish();
  assert.deepEqual(started,[1,2,3,4]);
});

test('abort resolves finish even if a worker never settles, and late results do not publish', async () => {
  const ctl=new AbortController(), held=gate(), started=[], published=[];
  const pipeline=createDrawingPipeline({
    signal:ctl.signal,
    probe:async job => ({next:job}),
    recognise:async job => {started.push(job.id); await held.ready; return {followUp:{id:'late'}};},
    complete:row => published.push(row),
  });
  await pipeline.submit({id:'active'}); await pipeline.submit({id:'queued'});
  await pipeline.submit({id:'optional',optional:true});
  const first=pipeline.finish(), second=pipeline.finish();
  ctl.abort();
  await Promise.all([first,second]);
  assert.deepEqual(started,['active']);
  held.release(); await flush();
  assert.deepEqual(started,['active']); assert.deepEqual(published,[]);
});

test('a fatal recogniser error rejects finish and cancels all remaining work', async () => {
  const held=gate(), started=[], published=[];
  const problem=new Error('recogniser failed');
  const pipeline=createDrawingPipeline({
    probe:async job => ({next:job}),
    recognise:async job => {started.push(job.id); await held.ready; throw problem;},
    complete:row => published.push(row),
  });
  await pipeline.submit({id:'active'}); await pipeline.submit({id:'queued'});
  await pipeline.submit({id:'optional',optional:true});
  const final=pipeline.finish(); held.release();
  await assert.rejects(final,error => error===problem);
  assert.deepEqual(started,['active']); assert.deepEqual(published,[]);
});
