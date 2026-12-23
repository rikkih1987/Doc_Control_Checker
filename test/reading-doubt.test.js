import test from 'node:test';
import assert from 'node:assert/strict';
import {selectOcrReading,competingEmbeddedReadings,checkedReadingConflict} from '../src/ocr-evidence.js';
import {checkRegister,parseRules} from '../src/checks.js';
import {checkEvaluationBlocker} from '../src/check-builder-model.js';
import {verifyWaitingOcrField,uncertainReading,manualOcrVerifications} from '../src/ocr-review.js';
import {saveSession,parseSession} from '../src/register-files.js';
import {captureSharedBaseline,applySharedReviewState} from '../src/shared-review-projection.js';
import {sharedSheetKey} from '../src/shared-review.js';

const box={x:.60,y:.60,width:.32,height:.12};
const template={name:'Layout',version:4,boxes:{number:box,revision:box,sheetSize:box,history:box}};
const input={key:'fixture',name:'drawing.pdf',hash:'0'.repeat(64),pages:1};
const rules=parseRules({drawingChecks:[{field:'revision',kind:'allowed',values:['P01']}]});
function row(value='P02'){
 return {input,number:1,template,values:{revision:{value,source:'PDF text',readingConflict:competingEmbeddedReadings(value,value==='P01'?'P02':'P01')}},
  pendingOcr:[],confirmed:null,decisions:{},automaticPackages:[]};
}

test('OCR ranking uses confidence and agreement, never an allowed-code bonus; preserve plausible competing readings',()=>{
 const read=selectOcrReading([{text:'P02',confidence:87},{text:'P01',confidence:83}]);
 assert.equal(read.text,'P02');
 assert.deepEqual(read.readingConflict.map(r=>[r.value,r.confidence]),[['P02',87],['P01',83]]);
 const equal=selectOcrReading([{text:' P02 ',confidence:85},{text:'p02',confidence:87}]);
 assert.equal(equal.ocrAgreement.matching,2);
 assert.equal(equal.readingConflict,undefined);
 const weak=selectOcrReading([{text:'P02',confidence:87},{text:'P01',confidence:20}]);
 assert.equal(weak.readingConflict,undefined);
 assert.equal(competingEmbeddedReadings(' A - 001 ','a-001'),undefined);
});

test('agreement must be verified before a configured pass; verifying selected original still evaluates independent QA',()=>{
 const r=row();
 checkRegister([r],rules);
 assert.ok(r.issues.some(i=>i.blocking&&i.text.includes('Conflicting extracted readings')));
 assert.match(checkEvaluationBlocker(rules.drawingChecks[0],r),/Conflicting extracted readings/);
 r.values.revision.override='P01'; // a stale/manual edit alone is not explicit conflict verification
 assert.equal(uncertainReading(r,'revision'),true);
 const at=new Date('2026-01-01').toISOString();
 verifyWaitingOcrField(r,'revision',{actor:'Reviewer',at,value:'P02'},{allowAlreadyRead:true});
 checkRegister([r],rules);
 assert.equal(uncertainReading(r,'revision'),false);
 assert.ok(r.issues.some(i=>i.text.includes('Must equal one of P01')));
 const restored=parseSession(JSON.parse(JSON.stringify(saveSession({inputs:[input],rows:[r],rules,templates:[template],baseline:null})))).rows[0];
 assert.equal(uncertainReading(restored,'revision'),false);
 assert.equal(manualOcrVerifications(restored)[0].previousReadings.length,2);
 assert.equal(restored.values.revision.value,'P02');
});

test('shared explicit verification can resolve the selected read, and removing the event restores the original conflict',()=>{
 const r=row('P01'),baseline=captureSharedBaseline([r]),sheetKey=sharedSheetKey(r);
 const event={sheetKey,actor:'reviewer',actorName:'Reviewer',at:new Date('2026-01-01').toISOString(),
  correction:{field:'revision',value:'P01',verify:true}};
 const state={corrections:{revision:event},decisions:{},confirmations:{}};
 assert.equal(applySharedReviewState([r],baseline,state,rules),0);
 assert.equal(uncertainReading(r,'revision'),false);
 assert.equal(r.issues.length,0);
 assert.equal(manualOcrVerifications(r)[0].value,'P01');
 assert.equal(applySharedReviewState([r],baseline,{corrections:{},decisions:{},confirmations:{}},rules),0);
 assert.equal(uncertainReading(r,'revision'),true);
});

test('conflicting printed sheet size can be explicitly verified and restored with competing evidence',()=>{
 const r=row('P01'); delete r.values.revision.readingConflict;
 r.sheetSize={pdf:{width:2384,height:1684},box,printed:{source:'PDF text',code:'A0',confidence:100,
  readingConflict:competingEmbeddedReadings('A0','A1')}};
 const at=new Date('2026-01-01').toISOString();
 assert.equal(uncertainReading(r,'sheetSize'),true);
 verifyWaitingOcrField(r,'sheetSize',{actor:'Reviewer',at,value:'A1'},{allowAlreadyRead:true});
 const restored=parseSession(JSON.parse(JSON.stringify(saveSession({inputs:[input],rows:[r],rules,templates:[template],baseline:null})))).rows[0];
 assert.equal(restored.sheetSize.printed.code,'A1');
 assert.equal(uncertainReading(restored,'sheetSize'),false);
 assert.equal(manualOcrVerifications(restored)[0].previousReadings.length,2);
 assert.ok(checkedReadingConflict(restored.sheetSize.printed.readingConflict));
});

test('unverified competing readings cannot show a complete reference comparison or a previous submission match', async()=>{
 const {compareAgainstReference}=await import('../src/reference-comparison.js');
 const {comparePreviousSubmission,capturedSubmissionFields}=await import('../src/previous-submission-comparison.js');
 const r=row('P01');
 r.values.number={value:'A-001',source:'PDF text'};
 const baseline=[{number:'A-001',revision:'P01'}];
 assert.equal(compareAgainstReference([r],baseline).drawings[0].kind,'review');
 assert.equal(capturedSubmissionFields(r).some(field=>field.key==='revision'),false);
 const prior={drawings:[{number:'A-001',revision:'P01',hash:r.input.hash,page:1}]};
 assert.equal(comparePreviousSubmission([r],prior).counts.review,1);
 verifyWaitingOcrField(r,'revision',{actor:'Reviewer',at:new Date('2026-01-01').toISOString(),value:'P01'},{allowAlreadyRead:true});
 assert.equal(compareAgainstReference([r],baseline).drawings[0].kind,'complete');
 assert.equal(comparePreviousSubmission([r],prior).counts.unchanged,1);
 r.values.number.readingConflict=competingEmbeddedReadings('A-001','A-002');
 assert.equal(compareAgainstReference([r],baseline).drawings[0].kind,'review');
});
