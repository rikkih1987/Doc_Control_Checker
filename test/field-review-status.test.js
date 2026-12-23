import test from 'node:test';
import assert from 'node:assert/strict';
import {fieldReviewStatus,rowRejected} from '../src/field-review-status.js';
import {checkRegister} from '../src/checks.js';
import {saveDecision} from '../src/review-decisions.js';

const layout={name:'Fixture',boxes:{number:{},title:{},revision:{},status:{},keyPlanPresence:{}}};
const checks=[{field:'number',kind:'required'},{field:'revision',kind:'allowed',values:['P03']},{field:'keyPlanPresence',kind:'exists'}];
const make=()=>({input:{name:'A-001.pdf',pages:1},number:1,template:layout,values:{number:{value:'A-001'},title:{value:'Plan'},revision:{value:'P02'},status:{value:'For review'}},presence:{keyPlanPresence:{status:'uncertain'}},decisions:{}});
test('field QA colours are based on actual applicable checks, not merely extracted values',()=>{
 const row=make();checkRegister([row],{drawingChecks:checks});
 assert.equal(fieldReviewStatus(row,'number',checks).kind,'pass');
 assert.equal(fieldReviewStatus(row,'title',checks).kind,'neutral');
 assert.equal(fieldReviewStatus(row,'revision',checks).kind,'blocking');
 assert.equal(fieldReviewStatus(row,'keyPlanPresence',checks).kind,'warning');
 row.pendingOcr=['number'];checkRegister([row],{drawingChecks:checks});
 assert.equal(fieldReviewStatus(row,'number',checks).kind,'pending');
});
test('rejected warnings become blocking; approved exceptions never appear as passed',()=>{
 const row=make();checkRegister([row],{drawingChecks:checks});
 const warning=row.issues.find(i=>i.field==='keyPlanPresence');
 saveDecision(row,warning,'reject','Not visible');
 assert.equal(rowRejected(row),true);
 assert.equal(fieldReviewStatus(row,'keyPlanPresence',checks).label,'Rejected');
 saveDecision(row,warning,'approve','Approved exception');
 assert.equal(rowRejected(row),false);
 assert.equal(fieldReviewStatus(row,'keyPlanPresence',checks).label,'Exception recorded');
});
