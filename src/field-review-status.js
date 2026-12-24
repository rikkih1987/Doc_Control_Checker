import {advancedCheckState,reviewFields,ruleFieldKey,drawingCheckReadState} from './checks.js';
import {checkEvaluationBlocker} from './check-builder-model.js';
import {blockingIssues,decisionFor,openIssues} from './review-decisions.js';
import {currentManualOcrVerification,uncertainReading,rowAwaitingOcr,pendingReadingLabel} from './ocr-review.js';

export const rowRejected=row=>(row.issues??[]).some(issue=>decisionFor(row,issue)?.outcome==='reject');
function accepted(issue,row){return ['approve','ignore'].includes(decisionFor(row,issue)?.outcome);}
export function fieldReviewIssues(row,id,checks=[]) {
  const field=reviewFields(row.template).find(f=>f.id===id);
  const key=field?ruleFieldKey(field):id;
  const indices=new Set(checks.flatMap((check,index)=>check.field===key?[index]:[]));
  return (row.issues??[]).filter(issue=>issue.field===id||indices.has(issue.qaCheck));
}

// Review can accept the warning from a completed yet uncertain graphic match.
// A missing mapping, skipped run, unreadable value or conflicting reading is
// still not checked even if an exception was recorded. Submission completion
// uses the same evidence guard, requiring explicit approval for uncertainty.
export function reviewCheckBlocker(check,row,index,{approvedOnly=false}={}) {
  const reason=checkEvaluationBlocker(check,row);
  if (!reason) return '';
  const advanced=advancedCheckState(row,check);
  // An explicitly advisory prior comparison remains an unverified warning.
  // A reviewer can accept that warning but cannot waive an unfinished check.
  if(check.kind==='revisionProgression'&&check.setRule?.missingPrior==='warn'&&advanced?.blocking===false&&!advanced.pending&&
     (row.issues??[]).some(issue=>issue.qaCheck===index&&issue.blocking===false&&accepted(issue,row)))return '';
  if(check.kind==='exists' && row.presence?.[check.field]?.status==='uncertain' &&
     !row.pendingOcr?.includes(check.field) && row.template?.boxes?.[check.field] &&
     (row.issues??[]).some(issue=>issue.qaCheck===index&&issue.field===check.field&&
       issue.blocking===false&&(approvedOnly?decisionFor(row,issue)?.outcome==='approve':accepted(issue,row)))) return '';
  return reason;
}

function exceptionStatus(issues,row) {
  return {kind:'pass',label:issues.every(issue=>decisionFor(row,issue)?.outcome==='approve')?
    'Passed · approved exceptions':'Passed · recorded exceptions'};
}
export function fieldReviewStatus(row,id,checks=[]) {
  const field=reviewFields(row.template).find(f=>f.id===id);
  const key=field?ruleFieldKey(field):id;
  const applicable=checks.map((check,index)=>({check,index})).filter(({check})=>check.field===key);
  const issues=fieldReviewIssues(row,id,checks);
  const open=issues.filter(issue=>!accepted(issue,row));
  if(open.some(issue=>decisionFor(row,issue)?.outcome==='reject'))return {kind:'blocking',label:'Rejected'};
  if(open.some(issue=>issue.blocking!==false))return {kind:'blocking',label:'Blocking'};
  if(open.length)return {kind:'warning',label:'Warning'};
  if(row.pendingOcr?.includes(id)||applicable.some(({check})=>drawingCheckReadState(check,row)?.pending||advancedCheckState(row,check)?.pending))return {kind:'pending',label:'Waiting'};
  if(uncertainReading(row,id)){
    if(issues.length&&issues.every(issue=>issue.blocking===false&&accepted(issue,row)))return {kind:'warning',label:'Accepted warning · unverified'};
    return {kind:'warning',label:'Verify reading'};
  }
  if(row.error||!Array.isArray(row.issues)||applicable.some(({check,index})=>reviewCheckBlocker(check,row,index)))
    return {kind:'neutral',label:'Not checked'};
  if(issues.length)return exceptionStatus(issues,row);
  if(applicable.length&&applicable.every(({check})=>advancedCheckState(row,check)?.notApplicable))return {kind:'neutral',label:'Not applicable'};
  if(!applicable.length)return {kind:'neutral',label:currentManualOcrVerification(row,id)?'Metadata · verified':'Metadata · not checked'};
  return {kind:'pass',label:'Passed'};
}

export function drawingReviewStatus(row,checks=[]) {
  const pending=rowAwaitingOcr(row) && !row.ocrError;
  if(!row.template && row.layoutRecognition && !row.error)return {kind:'blocking',label:'Needs layout',finding:'Title block layout',pending};
  const blocked=blockingIssues(row),open=openIssues(row);
  if(row.error||row.ocrError)return {kind:'skipped',label:'Manual review required',finding:open[0]?.group,pending:false};
  if(rowRejected(row))return {kind:'blocking',label:'Rejected',finding:(open.find(issue=>decisionFor(row,issue)?.outcome==='reject')??blocked[0])?.group,pending};
  if(blocked.length)return {kind:'blocking',label:'Blocking',finding:blocked[0].group,pending};
  if(open.length)return {kind:'warning',label:'Warning',finding:open[0].group,pending};
  if(pending)return {kind:'pending',label:pendingReadingLabel(row),pending};
  const conflict=(row.issues??[]).find(issue=>uncertainReading(row,issue.field)&&!(issue.blocking===false&&accepted(issue,row)));
  if(conflict)return {kind:'warning',label:'Verify reading',finding:conflict.group,pending:false};
  if(!row.template||!checks.length||!Array.isArray(row.issues)||
    checks.some((check,index)=>check.kind!=='revisionSequence'&&reviewCheckBlocker(check,row,index)))
    return {kind:'neutral',label:'Not checked',pending:false};
  if(row.issues.length)return {...exceptionStatus(row.issues,row),pending:false};
  return {kind:'pass',label:'Passed',pending:false};
}
