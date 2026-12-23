import test from 'node:test';
import assert from 'node:assert/strict';
import {createPdfByteCache} from '../src/pdf-byte-cache.js';
import {installPerformanceChoice,reviewPublishThreshold} from '../src/text-performance.js';
import {createDrawingPipeline} from '../src/drawing-pipeline.js';
import {mergeOcrFields,ocrDependencyState,pendingReadingLabel,verifyWaitingOcrField} from '../src/ocr-review.js';

test('strict text pass queues all slow work until every probe completes, then honours priority',async()=>{
  let release; const hold=new Promise(r=>release=r), seen=[], rows=[];
  const p=createDrawingPipeline({textFirst:true,slowLimit:2,
    probe:async job=>{seen.push('text '+job);if(job===2)await hold;return job===3?{row:3}:{next:job};},
    recognise:async job=>{seen.push('slow '+job);return job;},complete:row=>rows.push(row)});
  await p.submit(1);
  const pending=p.submit(2);await p.submit(3);
  p.prioritize(x=>x===2);
  assert.deepEqual(seen,['text 1','text 2','text 3']);
  const done=p.finish();
  await new Promise(r=>setImmediate(r));assert.deepEqual(rows,[3]);
  release();await pending;await done;
  assert.deepEqual(seen,['text 1','text 2','text 3','slow 2','slow 1']);
});
test('strict queue cancellation never runs OCR after abort',async()=>{
  const ac=new AbortController(),seen=[];
  const p=createDrawingPipeline({signal:ac.signal,textFirst:true,probe:async x=>({next:x}),recognise:async x=>seen.push(x),complete:()=>{}});
  await p.submit(1);ac.abort();await p.finish();assert.deepEqual(seen,[]);
});
test('bounded verified memory cache copies bytes before a transfer and evicts LRU',async()=>{
  const c=createPdfByteCache(6);
  const f=new File([Uint8Array.of(1,2,3)],'test.pdf');
  const bytes=await f.arrayBuffer();assert.equal(c.put('a',f,bytes),true);
  new Uint8Array(bytes)[0]=9;assert.deepEqual([...new Uint8Array(await c.get('a',3).arrayBuffer())],[1,2,3]);
  assert.equal(c.get('a',2),undefined);c.put('b',f,await f.arrayBuffer());c.get('a',3);
  c.put('c',f,await f.arrayBuffer());assert.equal(c.bytes,6);assert.equal(c.get('b',3),undefined);
  c.setLimit(0);assert.equal(c.bytes,0);assert.equal(c.put('d',f,await f.arrayBuffer()),false);
});
test('text worker preference is bounded, persisted and cannot change mid-run',()=>{
  let change,busy=false;const control={value:'',addEventListener(_,fn){change=fn;}},store=new Map([['workers','6']]);
  const get=installPerformanceChoice(control,'workers',[2,4,6],4,{storage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},isBusy:()=>busy});
  assert.equal(get(),6);control.value='999';change();assert.equal(get(),4);
  busy=true;control.value='2';change();assert.equal(get(),4);assert.equal(control.value,'4');
  assert.equal(reviewPublishThreshold(5000),143);
});
test('pending graphics are incomplete and merge independently, never manually typed as text',()=>{
  const row={template:{boxes:{northArrow:{},sheetSize:{}}},pendingOcr:['northArrow','sheetSize'],values:{number:{value:'A-001'}},presence:{},sheetSize:{pdf:{width:10,height:20}}};
  assert.match(pendingReadingLabel(row),/graphical/);
  assert.equal(ocrDependencyState(row,['northArrow']).pending,true);
  assert.throws(()=>verifyWaitingOcrField(row,'northArrow',{}));
  assert.equal(mergeOcrFields(row,{values:{},presence:{northArrow:{status:'present'}},sheetSize:{pdf:{width:10,height:20},printed:{code:'A1'}}}),true);
  assert.equal(row.presence.northArrow.status,'present');assert.equal(row.sheetSize.printed.code,'A1');assert.deepEqual(row.pendingOcr,[]);
});
