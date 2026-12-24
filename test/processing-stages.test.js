import test from 'node:test';
import assert from 'node:assert/strict';
import {processingStages,processingPercent} from '../src/processing-stages.js';
const base={files:798,connected:798,pages:798,rows:798,failed:0,partial:701,textAttempted:798,evaluated:97,loadSkips:0,rulesCount:8,openChecks:87};
test('separate text, OCR, checks and file counts',()=>{
 const stages=processingStages({...base,run:{kind:'extract',extract:true,lanes:{textPhase:'complete',ocrActive:1,ocrWaiting:700}}});
 assert.deepEqual(stages.map(s=>[s.id,s.state,processingPercent(s)]),[['load','done',100],['text','done',100],['ocr','active',12],['checks','active',12]]);
 assert.match(stages[2].detail,/1 active · 700 waiting/);
 assert.match(stages[3].detail,/87 with open findings/);
});
test('loading checked files includes skips, sheet denominators grow independently',()=>{
 const stages=processingStages({...base,files:4,connected:4,pages:6,rows:1,partial:0,textAttempted:1,evaluated:1,run:{kind:'load',total:10,checked:5,connected:4,loadFailures:1,extract:true,lanes:{textPhase:'active'}}});
 assert.equal(stages[0].total,10);assert.equal(stages[0].unit,'files');assert.equal(stages[0].done,5);
 assert.equal(stages[1].total,6);assert.match(stages[1].detail,/total grows/);
});
test('processed is not passed, absent rules never count as checked, stopped and failed remain incomplete',()=>{
 const stages=processingStages({...base,files:1,pages:2,connected:1,rows:2,partial:0,failed:1,textAttempted:2,evaluated:1,openChecks:1,rulesCount:0,lastLoad:{total:3,checked:1,connected:1}});
 assert.equal(stages[0].state,'failed');assert.equal(stages[1].state,'attention');assert.equal(stages[2].state,'attention');assert.equal(stages[3].state,'waiting');assert.equal(stages[3].done,0);
});

test('an active intake is not marked fully evaluated when only currently connected sheets are processed',()=>{
 const s=processingStages({...base,files:5,connected:5,pages:5,rows:5,partial:0,textAttempted:5,evaluated:5,run:{kind:'load',total:6,checked:5,connected:5,extract:true,lanes:{textPhase:'active'}}});
 assert.equal(s[3].state,'active');assert.equal(processingPercent(s[3]),100);
});

test('queued graphics wait until the native text phase completes',()=>{
 const s=processingStages({...base,run:{kind:'extract',extract:true,lanes:{textPhase:'active',ocrActive:0,ocrWaiting:700}}});
 assert.equal(s[2].state,'waiting');assert.match(s[2].detail,/0 active · 700 waiting/);
});

test('saved extraction with disconnected evidence is not a failed PDF loading run',()=>{
 const stages=processingStages({...base,connected:0,partial:0,evaluated:798,shared:true});
 assert.equal(stages[0].title,'Original PDF evidence');
 assert.equal(stages[0].state,'attention');
 assert.match(stages[0].detail,/saved extraction retained/);
 assert.equal(stages[1].state,'done');
 assert.equal(stages[3].state,'done');
});
