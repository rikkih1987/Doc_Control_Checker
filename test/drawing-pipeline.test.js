import test from 'node:test';
import assert from 'node:assert/strict';
import { createDrawingPipeline, deferDrawingOcr, requireDrawingOcr } from '../src/drawing-pipeline.js';
import { whileDrawingActive } from '../src/drawing-deadline.js';
import { classifyPackageReadings } from '../src/drawing-packages.js';
import { createDrawingTimings } from '../src/drawing-timings.js';

test('slow OCR never holds up text or opens a second OCR job', async () => {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const results = [], slow = [];
  const pipeline = createDrawingPipeline({
    probe: async n => n % 2 ? {next:n} : {row:n},
    recognise: async n => { slow.push(n); if (n === 1) await gate; return n; },
    complete: row => results.push(row),
  });
  for (const value of [1,2,3,4]) await pipeline.submit(value);
  assert.deepEqual(results, [2,4]);
  assert.deepEqual(slow, [1]);
  const final = pipeline.finish();
  release();
  await final;
  assert.deepEqual(results, [2,4,1,3]);
});
test('stop retains published rows and drops queued OCR', async () => {
  const a = new AbortController(), results = [], slow = [];
  const pipeline = createDrawingPipeline({
    signal:a.signal,
    probe: async n => n % 2 ? {next:n} : {row:n},
    recognise: async n => {
      slow.push(n);
      await new Promise(resolve => a.signal.addEventListener('abort',resolve,{once:true}));
      throw a.signal.reason;
    },
    complete: row => results.push(row),
  });
  for (const value of [1,2,3]) await pipeline.submit(value);
  a.abort();
  await pipeline.finish();
  assert.deepEqual(slow,[1]);
  assert.deepEqual(results,[2]);
  assert.throws(requireDrawingOcr,error => error === deferDrawingOcr);
});
test('timings distinguish wall clock, overlapping work and readiness', async () => {
  let now=0;
  const t=createDrawingTimings('progressive',1000,{method:'browser folder picker',elapsedMs:900},() => now);
  await t.measure('pdfIntake',async () => {now+=50;});
  t.firstReady();
  t.review(() => {now+=7;});
  t.firstShown();
  t.record('pdfBytes',40);
  const report=t.finish({processed:1});
  assert.equal(report.processingMs,57);
  assert.equal(report.endToEndMs,957);
  assert.equal(report.firstReviewAvailableMs,957);
  assert.deepEqual(report.stages.pdfIntake,{count:1,totalMs:50,maxMs:50});
});


test('cancellation releases callers even if a terminated OCR job never settles', async () => {
  const ctl = new AbortController();
  let cleaned = false, started = false;
  const pending = whileDrawingActive(ctl.signal, () => {
    started = true;
    return new Promise(() => {});
  }).finally(() => { cleaned = true; });
  await Promise.resolve();
  assert.equal(started,true);
  ctl.abort(new DOMException('Timed out','TimeoutError'));
  await assert.rejects(pending, { name:'TimeoutError' });
  assert.equal(cleaned,true);
});

test('package OCR can defer without turning into a false ungrouped result', async () => {
  const rule={name:'Zone',discover:true,area:'custom',source:'auto'};
  await assert.rejects(classifyPackageReadings([rule],{readDiscoveryText:()=>'', readOcr:requireDrawingOcr}),
    error => error === deferDrawingOcr);
});
