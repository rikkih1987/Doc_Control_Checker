import test from 'node:test';
import assert from 'node:assert/strict';
import { drawingProgressItems, drawingProgressOverview, progressPageKey } from '../src/drawing-progress.js';

test('shows intake finished while OCR is running, with separate file and sheet counts', () => {
  const run={kind:'load',extract:true,checked:1630,total:1630,connected:1624,loadFailures:6,extracted:95,lanes:{text:0,ocrActive:1,ocrWaiting:1521}};
  const rows=drawingProgressOverview({run,files:1624,connected:1624,rows:140,openChecks:103,failed:7,pending:1521,rulesCount:4});
  assert.equal(rows[0][0],'done');
  assert.match(rows[0][2],/1,630 of 1,630 files checked/);
  assert.match(rows[0][3],/6 skipped/);
  assert.equal(rows[1][0],'active');
  assert.match(rows[1][2],/95 sheets extracted this run/);
  assert.match(rows[1][3],/1,521 waiting/);
  assert.equal(rows[2][3],'Provisional');
  assert.equal(rows[3][0],'waiting');
  const stopped=drawingProgressOverview({lastLoad:{...run,checked:15},files:15,connected:15,rows:0,openChecks:0,failed:0,pending:15,rulesCount:4});
  assert.equal(stopped[0][0],'failed');
  assert.match(stopped[0][2],/Last batch: 15 of 1,630/);
});

test('reports waiting, OCR, load failures, extraction failures and QA failures without false passes', () => {
  const a={key:'a',name:'A.pdf',pages:5}, b={key:'b',name:'B.pdf',pages:1};
  const rows=[{input:a,number:1,issues:[{text:'Number mismatch',blocking:true}]},
    {input:a,number:2,error:'Timed out',issues:[]},{input:a,number:4},{input:a,number:5,issues:[]}];
  const run={kind:'load',extract:true,targets:new Set([a.key]),pageStates:new Map([[progressPageKey(a,3),'ocr']])};
  const items=drawingProgressItems({inputs:[a,b],rows,documents:new Set(['a']),run,
    skippedLoads:new Map([['Corrupt.pdf','Unreadable']]),excludedLoads:new Map(),
    ruleCount:3,unresolved:r=>r.issues,blocking:r=>r.issues.filter(i=>i.blocking),incompleteCheck:()=>''});
  assert.deepEqual(items.map(i=>[i.loaded,i.extraction,i.checked,i.result]),[
    ['done','done','done','Blocking checks'],['done','failed','notRun','Extraction skipped'],
    ['done','active','notRun','OCR / graphical checks running'],['done','done','waiting','Checks queued'],
    ['done','done','done','Passed so far'],['notRun','notRun','notRun','Reconnect PDF'],
    ['skipped','notRun','notRun','Loading skipped'],
  ]);
  assert.equal(items[0].failed,true);
  assert.equal(items[0].reason,'Number mismatch');
  assert.equal(items[5].kind,'pending');
});
