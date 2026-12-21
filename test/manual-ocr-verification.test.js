import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyWaitingOcrField, mergeOcrFields, manualOcrVerifications } from '../src/ocr-review.js';
import { parseRules, checkRegister } from '../src/checks.js';
import { parseSession, saveSession } from '../src/register-files.js';
import { makeQaReport } from '../src/qa-report-model.js';

const input={key:'1',name:'A.pdf',hash:'a'.repeat(64),pages:1};
const template={name:'Example',version:4,boxes:{
  title:{x:.1,y:.1,width:.25,height:.1},revision:{x:.1,y:.2,width:.25,height:.1},
}};
const at='2026-12-21T18:00:00.000Z',actor='QA reviewer';
function newRow(){return {input,number:1,template,values:{title:{value:'',source:'Waiting for OCR'},
  revision:{value:'',source:'Waiting for OCR'}},pendingOcr:['title','revision']};}

test('one manually verified field leaves the other queued and still runs normal QA',()=>{
 const row=newRow();
 verifyWaitingOcrField(row,'revision',{value:'0.3',actor,at});
 assert.deepEqual(row.pendingOcr,['title']);
 assert.deepEqual(manualOcrVerifications(row),[{field:'revision',value:'0.3',actor,at}]);
 const rules=parseRules({drawingChecks:[{field:'revision',kind:'allowed',values:['0.2']},{field:'title',kind:'required'}]});
 checkRegister([row],rules);
 assert.equal(row.issues.length,1);
 assert.match(row.issues[0].text,/Must equal one of 0.2/);
 const {report}=makeQaReport({rows:[row],rules,getEvidence:()=>({}),coverage:{}});
 assert.equal(report.rows[0].manualVerifications[0].field,'Revision');
 assert.equal(report.rows[0].manualVerifications[0].actor,actor);
 const [restored]=parseSession(JSON.parse(JSON.stringify(saveSession({inputs:[input],rows:[row],rules,templates:[template],baseline:null})))).rows;
 assert.deepEqual(manualOcrVerifications(restored),manualOcrVerifications(row));
 assert.deepEqual(restored.pendingOcr,['title']);
});

test('finished or failed OCR cannot overwrite a manual verification',()=>{
 const row=newRow();
 verifyWaitingOcrField(row,'title',{value:'Hand read',actor,at});
 mergeOcrFields(row,{values:{title:{value:'Different OCR',source:'OCR · 90%'},revision:{value:'0.2'}}});
 assert.equal(row.values.title.override,'Hand read');
 assert.equal(row.values.revision.value,'0.2');
 assert.equal(mergeOcrFields(row,{error:'Late OCR timeout'}),true);
 assert.equal(row.ocrError,undefined);
 row.values.title.override='A later unverified edit';
 assert.deepEqual(manualOcrVerifications(row),[]);
});

test('no guessing: requires a reviewer and explicit blank confirmation',()=>{
 const row=newRow();
 assert.throws(()=>verifyWaitingOcrField(row,'title',{value:'',actor,at}),/explicitly confirm/);
 assert.throws(()=>verifyWaitingOcrField(row,'title',{value:'Title',at}),/name/);
 verifyWaitingOcrField(row,'title',{value:'',blank:true,actor,at});
 assert.equal(row.values.title.override,'');
 assert.throws(()=>verifyWaitingOcrField(row,'title',{value:'New',actor,at}),/no longer waiting/);
});
