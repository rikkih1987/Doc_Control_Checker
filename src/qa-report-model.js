// Reporting projects the verified review state. Do not rerun uniqueness on a
// reviewer's assigned subset or derive a new result from the displayed text.
import { manualOcrVerifications } from './ocr-review.js';
import { advancedCheckState, checkKinds, fields, metadataFields, reviewFields, ruleFieldKey, valueOf } from './checks.js';
import { checkRuleSummary } from './check-builder-model.js';
import { reviewCheckBlocker } from './field-review-status.js';
import { decisionFor } from './review-decisions.js';
import { compareReviewText } from './review-workbench.js';

export const qaStates = {
  fail:'Failed', pass:'Passed', warning:'Warnings', exception:'Exceptions', unchecked:'Not checked',
};
const priority = ['fail','unchecked','warning','exception','pass'];
const best = statuses => priority.find(status => statuses.includes(status)) ?? 'unchecked';
const cropMetadata = new Set(['pdfPages','pdfSize','pdfFolder']);
const basename = value => String(value ?? '').split(/[\\/]/).at(-1);
const string = value => value == null ? '' : String(value);
const safeTime = value => Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : '';
const labelById = new Map([...fields, ...metadataFields].map(field => [field.id,field.label]));
const fieldLabel = id => labelById.get(id) ?? String(id).replace(/^custom:/,'');
function issueState(row, issue, notChecked) {
  if (row.error || issue.group === 'PDF extraction') return 'unchecked';
  const decision = decisionFor(row,issue);
  if (decision?.outcome === 'reject' || decision?.outcome === 'return') return 'fail';
  if (notChecked) return 'unchecked';
  if (['approve','ignore'].includes(decision?.outcome)) return 'exception';
  return issue.blocking !== false ? 'fail' : 'warning';
}
function expectedLabels(check, row, issue, evidence, requirement) {
  if (check?.kind === 'filenameComposition') return {
    expected:string(issue.expected || evidence.expected || requirement), observed:basename(row.input.name),
    expectedLabel:'Filename built from drawing values', observedLabel:'Source PDF filename',
  };
  if (issue.group === 'Filename drawing number') return {
    expected: valueOf(row,'number'), observed: basename(row.input.name), expectedLabel:'Drawing number in title block', observedLabel:'Source PDF filename',
  };
  if (issue.group === 'Filename revision') return {
    expected: valueOf(row,'revision'), observed: basename(row.input.name), expectedLabel:'Revision in title block', observedLabel:'Source PDF filename',
  };
  if (issue.field === 'sheetSize' && check?.kind === 'printedSize') return {
    expected:string(evidence.expected), observed:string(evidence.value), expectedLabel:'Measured PDF size', observedLabel:'Printed title-block size',
  };
  if (!check && /register discrepancy$/.test(issue.group ?? '')) return {
    expected:string(row.previous?.[issue.field]), observed:string(evidence.value), expectedLabel:'Previous register', observedLabel:'Drawing value',
  };
  const expected = evidence.expected || issue.expected || requirement || '';
  return { expected:string(expected), observed:string(evidence.value??issue.observed),
    expectedLabel:'Expected by project check', observedLabel:evidence.source?.startsWith('Manual edit') ? 'Manually entered value' : 'Recorded drawing value' };
}
function actionFor(issue, state, check) {
  if (state === 'exception') return 'No design action requested for this recorded exception.';
  if (state === 'unchecked') return 'Confirm the source and rerun the check before relying on this result.';
  if (check?.kind === 'filenameComposition') return 'Verify the drawing values, then rename or re-export the PDF to match the expected filename.';
  if (issue.group === 'Filename drawing number' || issue.group === 'Filename revision' || issue.field === 'filename') {
    return 'Verify the title block, then rename or re-export the PDF to match the agreed drawing number and revision.';
  }
  if (issue.group === 'Title block layout') return 'Confirm the intended title block layout, then re-extract the drawing.';
  return state === 'warning' ? 'Review the source evidence and confirm the value before issue.' :
    'Confirm the required value, correct the source drawing or reference as appropriate, then re-export and rerun QA.';
}
function auditEvent(item) {
  return {
    kind:string(item.kind || item.type), outcome:string(item.outcome), actor:string(item.actorName || item.actor),
    at:safeTime(item.at), reason:string(item.reason),
  };
}
function findBox(row, issue, check) {
  if (!issue.field || cropMetadata.has(issue.field) || issue.field === 'filename') return null;
  // A filename can have title-block evidence on the other side of the comparison.
  if (check?.kind === 'printedSize' && row.sheetSize?.box) return row.sheetSize.box;
  return row.template?.boxes?.[issue.field] ?? null;
}

export function makeQaReport({ rows, rules, coverage, expectedMissing = [], expectedCount = null, priorMissing = [], profile, submission, standards, exportedAt, getEvidence, audit = [], auditKey = () => '', comparison = null }) {
  const selected = [...rows].sort((a,b) => compareReviewText(valueOf(a,'number') || a.input.name,valueOf(b,'number') || b.input.name) || a.number-b.number);
  const configured = rules.drawingChecks ?? [];
  const fieldLabels = new Map(labelById);
  for (const row of selected) for (const field of reviewFields(row.template)) fieldLabels.set(ruleFieldKey(field),field.label);
  const checks = configured.map((check,index) => ({
    id:String(index), title:fieldLabels.get(check.field) || fieldLabel(check.field),
    type:({mask:"Formatted rule",segments:"Formatted rule",titlePattern:"Formatted rule",allowed:"Allowed values",unique:"Unique value",filenameComposition:"Combined fields",filenameNumber:"Match drawing number",filenameRevision:"Match number / revision",printedSize:"Match PDF size",historyRevision:"Match revision",revisionSequence:"Revision sequence"})[check.kind]??checkKinds[check.kind]??"Drawing check",
    requirement:checkRuleSummary(check),
  }));
  const auditByKey = new Map(), packAudit = [];
  for (const event of audit) {
    const info=auditEvent(event);
    if (!event.sheetKey) { if (info.kind || info.outcome) packAudit.push(info); continue; }
    const list=auditByKey.get(event.sheetKey) ?? [];
    if (info.kind || info.outcome) list.push(info);
    auditByKey.set(event.sheetKey,list);
  }
  const comparisonsByRow=new Map((comparison?.drawings??[]).map(({row,...result})=>[row,result]));
  const captures = [];
  const stats = Object.fromEntries(Object.keys(qaStates).map(state => [state,0]));
  let failingChecks=0, hasOther=false;
  const models = selected.map((row, index) => {
    const byIndex=new Map();
    for (const issue of row.issues ?? []) {
      const key=Number.isSafeInteger(issue.qaCheck) && checks[issue.qaCheck] ? issue.qaCheck : 'other';
      if (key==='other') hasOther=true;
      const list=byIndex.get(key) ?? [];
      list.push(issue);
      byIndex.set(key,list);
    }
    const rowValue = new Map(reviewFields(row.template).map(field => [ruleFieldKey(field),valueOf(row,field.id)]));
    const model = {
      id:String(index), number:string(valueOf(row,'number')), title:string(valueOf(row,'title')), packageNames:row.packages ?? [],
      filename:basename(row.input.name), page:row.number, layout:string(row.template?.name), fields:[],
      registerComparison:comparisonsByRow.get(row) ?? null,
      reviewed:row.confirmed ? {at:safeTime(row.confirmed.at), actor:string(row.confirmed.actor)} : null,
      audit:auditByKey.get(auditKey(row)) ?? [], cells:{}, issues:[],
      manualVerifications:manualOcrVerifications(row).map(item=>({...item,field:reviewFields(row.template).find(field=>field.id===item.field)?.label ?? fieldLabel(item.field)})),
    };
    for (const column of rules.columns ?? []) model.fields.push([column.label,string(rowValue.get(column.id))]);
    function include(key, issue, check, reason) {
      const state=issueState(row,issue,reason);
      if (state==='fail') failingChecks++;
      const decision=decisionFor(row,issue);
      const seen=getEvidence(row,issue) ?? {};
      const item={
        key:String(key), state, title:check?.title ? check.title+' · '+(issue.group || check.requirement).split(' · ').at(-1) : issue.group || 'Review finding',
        reason:issue.text, ...expectedLabels(configured[key],row,issue,seen,check?.requirement),
        source:string(seen.source), confidence:string(seen.confidence),
        observedOriginal:row.values?.[issue.field]?.override !== undefined ? string(row.values[issue.field].value) : '',
        action:actionFor(issue, state, configured[key]), decision:decision ? auditEvent(decision) : null,
        evidenceNote:'',
      };
      const box=findBox(row,issue,configured[key]);
      if (!box) item.evidenceNote=cropMetadata.has(issue.field) || issue.field==='filename' ?
        'This check uses PDF file properties. There is no drawing crop.' : 'No mapped PDF area is available for this finding.';
      else if (['fail','warning','exception'].includes(state)) captures.push({row,box,item});
      else item.evidenceNote='The check was not completed; no drawing crop is included.';
      model.issues.push(item);
      return state;
    }
    for (const [i,check] of configured.entries()) {
      const reason=reviewCheckBlocker(check,row,i,{approvedOnly:Boolean(coverage.sharedExport?.submission)});
      const found=(byIndex.get(i) ?? []).map(issue => include(i,issue,checks[i],reason));
      const advanced=advancedCheckState(row,check);
      model.cells[i]=found.length ? best(found) : advanced?.notApplicable?'na':reason ? 'unchecked' : 'pass';
      if(advanced?.notApplicable&&!reason&&!found.length)model.issues.push({key:String(i),state:'na',title:checks[i].title+' · '+checks[i].requirement,reason:advanced.reason||'This rule does not apply to this drawing.',evidenceNote:'No check required.'});
      if (!found.length && reason && !row.error) model.issues.push({
        key:String(i),state:'unchecked',title:checks[i].title+' · '+checks[i].requirement,reason,
        evidenceNote:'The check was not completed; no drawing crop is included.',
      });
    }
    if (byIndex.has('other')) model.cells.other=best(byIndex.get('other').map(issue => include('other',issue)));
    const requiredView = Object.entries(model.cells).flatMap(([key,state]) =>
      state==='na'||state === 'unchecked' && configured[key]?.kind === 'revisionSequence' ? [] : [state]);
    model.status=row.error ? 'unchecked' : requiredView.length ? best(requiredView) : Object.values(model.cells).includes('na')?'pass':'unchecked';
    stats[model.status]++;
    return model;
  });
  if (hasOther) checks.push({id:'other', title:'Other findings', type:'Review findings', requirement:'Extraction, layout, or previous-register findings'});
  // Prioritise unresolved failures before warnings/exceptions if large exports hit the evidence budget.
  captures.sort((a,b) => priority.indexOf(a.item.state)-priority.indexOf(b.item.state));
  const report={
    profile:profile || 'Untitled drawing set', submission:submission?Object.fromEntries(['reference','milestone','package','purpose'].map(k=>[k,string(submission[k]).slice(0,100)])):null, standards:standards?.name&&Number.isSafeInteger(standards.revision)?{name:String(standards.name).slice(0,80),revision:standards.revision,overrides:standards.overrides===true}:null, exportedAt:safeTime(exportedAt), stats, failingChecks,
    coverage:{
      pending:coverage.pending ?? 0, incomplete:Boolean(coverage.incomplete), label:string(coverage.label),
      items:(coverage.items ?? []).map(item => ({file:basename(item.file),page:item.page,stage:item.stage,reason:item.reason,excluded:Boolean(item.excluded),note:item.note})),
      expectedMissing:expectedMissing.map(basename), expectedCount:Number.isSafeInteger(expectedCount)?expectedCount:null,
      priorMissing:priorMissing.map(row => ({number:string(row.number),title:string(row.title)})),
    },
    shared:coverage.sharedExport ? {
      final:Boolean(coverage.sharedExport.final), submission:Boolean(coverage.sharedExport.submission), mode:string(coverage.sharedExport.mode), status:string(coverage.sharedExport.status),
      synced:safeTime(coverage.sharedExport.synced),actor:string(coverage.sharedExport.actor),pack:string(coverage.sharedExport.pack),
    } : null,
    rows:models, checks, images:[], audit:packAudit,
    comparison:comparison?Object.fromEntries(Object.entries(comparison).filter(([key])=>!['drawings','blockers'].includes(key))):null,
  };
  return {report,captures};
}
// JSON remains inert inside an HTML script element even for adversarial filenames and titles.
export const serialiseQaReport = report => JSON.stringify(report).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');

