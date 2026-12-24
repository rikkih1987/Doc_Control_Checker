import assert from 'node:assert/strict';
import {createDrawingPipeline} from '../src/drawing-pipeline.js';
const tick=ms=>new Promise(r=>setTimeout(r,ms));
const events=[], done=[], states=[];
const pipeline=createDrawingPipeline({textFirst:true,slowLimit:2, changed:s=>states.push(s),
  probe:async job=>job.id==='native-timeout'?{next:{...job,retryPass:2}}:{next:job},
  recognise:async (job,lane)=>{
    const pass=job.retryPass??1;
    events.push(['start',job.id,pass,lane]);
    await tick(job.id==='slow'?15:2);
    events.push(['end',job.id,pass,lane]);
    if(job.id==='slow'&&pass<3) return {retry:{...job,retryPass:pass+1}};
    if(job.id==='retry'&&pass===1)return {retry:{...job,retryPass:2}};
    if(job.id==='clean')return {row:job,followUp:{id:'optional',optional:true}};
    return job;
  },complete:row=>done.push(row.id)
});
await Promise.all(['native-timeout','retry','slow','clean','permanent'].map(id=>pipeline.submit({id})));
await pipeline.finish();
const starts=events.filter(e=>e[0]==='start');
assert.equal(starts.filter(e=>e[2]===1&&e[1]!=='optional').length,4);
assert.ok(events.findIndex(e=>e[0]==='start'&&e[2]===2)>events.findIndex(e=>e[0]==='end'&&e[1]==='slow'&&e[2]===1));
assert.ok(events.findIndex(e=>e[0]==='start'&&e[2]===3)>events.findIndex(e=>e[0]==='end'&&e[1]==='slow'&&e[2]===2));
assert.equal(starts.at(-1)[1],'optional');assert.equal(starts.filter(e=>e[1]==='permanent').length,1);
assert.ok(states.some(s=>s.retryWaiting>0));assert.ok(states.some(s=>s.retryActive>0));
assert.ok(starts.some(e=>e[3]===1));assert.equal(done.filter(id=>id==='slow').length,1);
const controller=new AbortController();let late=0;let started;
const p=createDrawingPipeline({signal:controller.signal,textFirst:true,probe:async job=>({next:job}),recognise:async()=>{started=true;await tick(30);return {}},complete:()=>late++});
await p.submit({id:1});const f=p.finish();await tick(2);assert.ok(started);controller.abort();await f;await tick(40);assert.equal(late,0);
let processed=[];
const q=createDrawingPipeline({textFirst:true,probe:async job=>({next:job}), recognise:async job=>{processed.push(job.id);return job}, complete:()=>{}});
await q.submit({id:'queued',retryPass:2});await q.submit({id:'normal'});
assert.equal(q.replaceQueued(j=>j.id==='queued',()=>null).length,1);
await q.finish();assert.deepEqual(processed,['normal']);
console.log('Three-pass scheduler: two lanes, strict barriers, queued manual removal, permanent errors and abort passed.');
