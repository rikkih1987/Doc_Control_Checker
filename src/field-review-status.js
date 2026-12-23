import {reviewFields,ruleFieldKey,drawingCheckReadState} from './checks.js';
import {checkEvaluationBlocker} from './check-builder-model.js';
import {decisionFor} from './review-decisions.js';

// A field with no applicable configured check is not a passed field. Preserve
// the actual audit outcome: an accepted exception is distinct from a pass.
export function fieldReviewStatus(row,id,checks=[]) {
  const field=reviewFields(row.template).find(f=>f.id===id);
  const key=field?ruleFieldKey(field):id;
  const applicable=checks.map((check,index)=>({check,index})).filter(({check})=>check.field===key);
  const issueIndices=new Set(applicable.map(({index})=>index));
  const issues=(row.issues??[]).filter(issue=>issue.field===id||issueIndices.has(issue.qaCheck));
  const open=issues.filter(issue=>!['approve','ignore'].includes(decisionFor(row,issue)?.outcome));
  if(open.some(issue=>decisionFor(row,issue)?.outcome==='reject'))return {kind:'blocking',label:'Rejected'};
  if(open.some(issue=>issue.blocking!==false))return {kind:'blocking',label:'Blocking'};
  if(open.length)return {kind:'warning',label:'Warning'};
  if(row.pendingOcr?.includes(id)||applicable.some(({check})=>drawingCheckReadState(check,row)?.pending))return {kind:'pending',label:'Waiting'};
  if(issues.length)return {kind:'warning',label:'Exception recorded'};
  if(!applicable.length)return {kind:'neutral',label:'Not checked'};
  if(!Array.isArray(row.issues)||applicable.some(({check})=>checkEvaluationBlocker(check,row)))return {kind:'neutral',label:'Not checked'};
  return {kind:'pass',label:'Passed'};
}
export const rowRejected=row=>(row.issues??[]).some(issue=>decisionFor(row,issue)?.outcome==='reject');
