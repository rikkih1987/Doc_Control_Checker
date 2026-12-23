import test from 'node:test';
import assert from 'node:assert/strict';
import { checkRegister, parseRules } from '../src/checks.js';
import { checkEvaluationBlocker } from '../src/check-builder-model.js';
import { saveSession, parseSession } from '../src/register-files.js';
import { packCoverage } from '../src/issue-pack.js';
import { mergeOcrFields } from '../src/ocr-review.js';

const input={key:'pdf',name:'A-101.pdf',pages:1};
const template={fields:[{id:'number',label:'Drawing number'},{id:'title',label:'Drawing title'}],boxes:{number:{},title:{}}};
const rules=parseRules({drawingChecks:[
  {field:'number',kind:'allowed',values:['A-101']},
  {field:'title',kind:'required'},
  {field:'filename',kind:'filenameComposition',filenameParts:[{field:'number'},{field:'title',separator:' - '}]},
]});
function sheet() { return {input,template,number:1,values:{number:{value:'BAD',source:'PDF text'},
  title:{value:'',source:'Waiting for OCR'}},pendingOcr:['title']}; }

test('runs independent text checks but neither finishes nor fails a check still awaiting OCR',()=>{
  const row=sheet();
  checkRegister([row],rules);
  assert.deepEqual(row.issues.map(x=>x.field),['number']);
  assert.match(checkEvaluationBlocker(rules.drawingChecks[1],row),/Waiting for OCR/);
  assert.match(checkEvaluationBlocker(rules.drawingChecks[2],row),/Waiting for OCR/);
  assert.equal(packCoverage([input],[row],new Map()).pending,1);
  row.values.number.override='A-101';
  row.values.title.override='Reviewed title';
  mergeOcrFields(row,{values:{number:{value:'New OCR must not win'},title:{value:'OCR result',source:'OCR · 90%'}}});
  assert.equal(row.values.number.value,'BAD');
  assert.equal(row.values.number.override,'A-101');
  assert.equal(row.values.title.override,'Reviewed title');
  assert.equal(row.pendingOcr.length,0);
  assert.equal(packCoverage([input],[row],new Map()).pending,0);
});
test('a timed-out OCR continuation preserves completed text and stays incomplete',()=>{
  const row=sheet();
  const ok=mergeOcrFields(row,{error:'Extraction skipped after 60 seconds.',extractionTimedOut:true});
  assert.equal(ok,false);
  assert.equal(row.values.number.value,'BAD');
  assert.deepEqual(row.pendingOcr,['title']);
  assert.equal(packCoverage([input],[row],new Map()).failed,1);
  assert.equal(packCoverage([input],[row],new Map()).pending,1);
});
test('text-only missing fields generate a not-checked finding, not a pass',()=>{
  const row=sheet();
  row.pendingOcr=[];
  row.values.title.source='PDF text missing';
  checkRegister([row],rules);
  assert.match(row.issues.find(x=>x.qaCheck===1).text,/Not checked.*text-only/);
  assert.match(checkEvaluationBlocker(rules.drawingChecks[1],row),/text-only/);
});

test('a backup keeps unfinished OCR, completed text corrections and previous revision evidence',()=>{
  const row=sheet();
  row.input={...input,hash:'a'.repeat(64)};
  row.template={...template,version:4,name:'OCR fixture',boxes:{
    number:{x:.1,y:.1,width:.2,height:.1}, title:{x:.1,y:.2,width:.2,height:.1},
  }};
  row.values.number.override='A-101';
  row.values.title.ocrFallback='Partial native text';
  row.history={revision:'0.3',previousRevision:'0.2',source:'PDF text'};
  row.ocrError='Time out';
  const saved=saveSession({inputs:[row.input],rows:[row],rules,templates:[row.template],baseline:null});
  const [restored]=parseSession(JSON.parse(JSON.stringify(saved))).rows;
  assert.deepEqual(restored.pendingOcr,['title']);
  assert.equal(restored.values.number.override,'A-101');
  assert.equal(restored.values.title.ocrFallback,'Partial native text');
  assert.equal(restored.history.previousRevision,'0.2');
  assert.equal(restored.ocrError,'Time out');
});

test('a backup keeps graphical and printed-size pending checks incomplete',()=>{
 const row=sheet();
 row.input={...input,hash:'a'.repeat(64)};
 row.template={...template,version:4,name:'Graphic fixture',boxes:{
   number:{x:.1,y:.1,width:.2,height:.1},title:{x:.1,y:.2,width:.2,height:.1},
   northArrow:{x:.1,y:.3,width:.2,height:.1},sheetSize:{x:.1,y:.4,width:.2,height:.1},
 }};
 row.pendingOcr=['northArrow','sheetSize'];
 const r=parseRules({drawingChecks:[{field:'northArrow',kind:'exists'},{field:'sheetSize',kind:'printedSize'}]});
 checkRegister([row],r);
 assert.deepEqual(row.issues,[]);
 assert.match(checkEvaluationBlocker(r.drawingChecks[0],row),/Waiting for graphical/);
 assert.equal(packCoverage([row.input],[row],new Map()).pending,1);
 const [restored]=parseSession(saveSession({inputs:[row.input],rows:[row],rules:r,templates:[row.template],baseline:null})).rows;
 assert.deepEqual(restored.pendingOcr,['northArrow','sheetSize']);
 assert.equal(restored.confirmed,null);
});
