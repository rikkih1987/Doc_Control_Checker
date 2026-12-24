import { checkRegister, reviewFields } from './checks.js';
import { issueKey, openIssues } from './review-decisions.js';
import { sharedSheetKey, sharedSheetReviewBasis } from './shared-review.js';
import { verifyWaitingOcrField } from './ocr-review.js';

export function captureSharedBaseline(rows) {
  return new Map(rows.map(row => [sharedSheetKey(row), structuredClone({
    values: row.values, history:row.history,sheetSize:row.sheetSize,decisions: row.decisions ?? {}, confirmed: row.confirmed ?? null,
  })]));
}

export function applySharedReviewState(rows, baseline, state, rules, previousPack, context) {
  const rowMap = new Map(rows.map(row => [sharedSheetKey(row), row]));
  const aliases = new Map();
  let stale = 0;
  for (const [key, original] of baseline) {
    const row = rowMap.get(key);
    if (!row) continue;
    row.values = structuredClone(original.values);
    row.history=structuredClone(original.history);row.sheetSize=structuredClone(original.sheetSize);
    row.decisions = structuredClone(original.decisions);
    row.confirmed = structuredClone(original.confirmed);
  }
  for (const event of Object.values(state.corrections ?? {})) {
    const row = rowMap.get(event.sheetKey);
    const { field, value } = event.correction;
    if(!row||row.error){stale++;continue;}
    if(event.correction.verify===true){
      if(!['history','sheetSize'].includes(field)&&!reviewFields(row.template).some(item=>item.id===field)){stale++;continue;}
      try{
        verifyWaitingOcrField(row,field,{value,blank:value==='',previousRevision:event.correction.previousRevision,
          actor:event.actorName??event.actor,at:event.at},{allowAlreadyRead:true});
      }catch{stale++;}
      continue;
    }
    if(!reviewFields(row.template).some(item=>item.id===field)){stale++;continue;}
    const reading = row.values[field] ??= { value: '', source: 'Not mapped' };
    reading.override = value === reading.value ? undefined : value;
    row.confirmed = null;
  }
  checkRegister(rows, rules, previousPack?.baseline, previousPack, context);
  for (const [key, row] of rowMap) aliases.set(key, new Map(row.issues.map(issue => [issueKey(row, issue), issue])));
  for (const event of Object.values(state.decisions ?? {})) {
    const row = rowMap.get(event.sheetKey);
    const { outcome, reason } = event.decision;
    const issue = aliases.get(event.sheetKey)?.get(event.issueKey);
    if (!row || !issue || row.error) { stale++; continue; }
    if (outcome === 'clear') delete row.decisions[event.issueKey];
    else row.decisions[event.issueKey] = { outcome, reason, at: event.at, actor: event.actorName ?? event.actor, identity: 'self-declared' };
    row.confirmed = null;
  }
  for (const event of Object.values(state.confirmations ?? {})) {
    const row = rowMap.get(event.sheetKey);
    if (!row || row.error || !row.template) { stale++; continue; }
    if (!event.confirmed) { row.confirmed = null; continue; }
    const basis = sharedSheetReviewBasis(state, event.sheetKey);
    if (JSON.stringify(event.reviewBasis ?? []) !== JSON.stringify(basis)) { row.confirmed = null; continue; }
    if (!openIssues(row).length) row.confirmed = { at: event.at, actor: event.actorName ?? event.actor, issueKey: row.issueKey };
    else stale++;
  }
  return stale;
}
