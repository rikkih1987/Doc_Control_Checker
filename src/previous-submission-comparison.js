import { canonical, reviewFields, ruleFieldKey, valueOf } from './checks.js';
import { drawingNumberKey } from './drawing-identity.js';
import { uncertainReading } from './ocr-review.js';

const hashPattern=/^[a-f0-9]{64}$/;
const compareText=(a,b)=>String(a??'').localeCompare(String(b??''),undefined,{numeric:true});
const text=value=>typeof value==='string'?value.trim():'';
function fieldRead(row,id) {
  const reading=row.values?.[id];
  return reading && !uncertainReading(row,id) && !row.pendingOcr?.includes(id) &&
    (reading.override!==undefined || !reading.review) ? text(valueOf(row,id)) : '';
}
// Snapshot only comparable readings with evidence. Custom fields are keyed
// by their normalized labels, not per-layout internal IDs.
export function capturedSubmissionFields(row) {
  const fields=new Map(), duplicated=new Set();
  for(const field of reviewFields(row.template)) {
    const key=ruleFieldKey(field),value=fieldRead(row,field.id);
    if(!value)continue;
    if(fields.has(key))duplicated.add(key);
    else fields.set(key,{key,label:field.label,value});
  }
  return [...fields.values()].filter(field=>!duplicated.has(field.key)).sort((a,b)=>compareText(a.key,b.key));
}
function priorFields(drawing) {
  // Historical records did not store arbitrary mapped fields; never claim a
  // field changed simply because it was not recorded in one of the issues.
  const items=Array.isArray(drawing.fieldValues)?drawing.fieldValues:[
    {key:'number',label:'Drawing number',value:drawing.number},
    {key:'title',label:'Drawing title',value:drawing.title},
    {key:'revision',label:'Revision',value:drawing.revision},
  ];
  const fields=new Map(),duplicated=new Set();
  for(const field of items) {
    if(!text(field?.key)||!text(field?.value))continue;
    if(fields.has(field.key))duplicated.add(field.key);
    else fields.set(field.key,{key:field.key,label:text(field.label)||field.key,value:field.value});
  }
  for(const key of duplicated)fields.delete(key);
  return fields;
}
function currentDrawing(row) {
  const ready=!!row.template&&!row.templateWarning&&!row.error&&!row.ocrError;
  return {row,key:ready?drawingNumberKey(fieldRead(row,'number')):'',number:text(valueOf(row,'number')),
    revision:ready?fieldRead(row,'revision'):'',title:text(valueOf(row,'title')),hash:row.input?.hash,
    page:row.number,filename:row.input?.name,fieldValues:capturedSubmissionFields(row)};
}
export const submissionOutcomes={
  new:'New drawing',revised:'Revised',unchanged:'Unchanged',
  changed:'Same revision · PDF changed',missing:'Missing from current set',review:'Needs review',
};
function group(items) {
  const result=new Map();
  for(const item of items) {
    if(!item.key)continue;
    if(!result.has(item.key))result.set(item.key,[]);
    result.get(item.key).push(item);
  }
  return result;
}
function pair(current,previous) {
  const old=priorFields(previous);
  const fields=current.fieldValues.filter(value=>old.has(value.key)).map(field=>({
    key:field.key,label:field.label,previous:old.get(field.key).value,current:field.value,
    changed:(field.key==='number'?drawingNumberKey:canonical)(old.get(field.key).value)!==(field.key==='number'?drawingNumberKey:canonical)(field.value),
  }));
  const knownHashes=hashPattern.test(previous.hash??'')&&hashPattern.test(current.hash??'');
  const knownPages=Number.isSafeInteger(previous.page)&&previous.page>0&&Number.isSafeInteger(current.page)&&current.page>0;
  const bytesDiffer=knownHashes&&previous.hash!==current.hash;
  const samePdf=knownHashes&&!bytesDiffer;
  const samePage=knownPages&&previous.page===current.page;
  const evidence=bytesDiffer?'Recorded PDF SHA-256 hashes differ. This proves the bytes changed, not a graphical or design change.':
    samePdf&&samePage?'Identical recorded PDF SHA-256 hash and page.':
    samePdf&&knownPages?'Identical PDF bytes but different page numbers.':
    'Exact PDF/page identity is unavailable.';
  const revisionKnown=!!text(previous.revision)&&!!text(current.revision);
  const revisionChanged=revisionKnown&&canonical(previous.revision)!==canonical(current.revision);
  const changedFields=fields.some(field=>field.changed);
  let kind,reason;
  if(!revisionKnown) {kind='review';reason='A reliable revision is not available on both drawings.';}
  else if(revisionChanged) {
    if(samePdf&&samePage) {kind='review';reason='Recorded revisions differ despite identical PDF bytes and page. Check the field reading.';}
    else {kind='revised';reason='The recorded revisions differ.';}
  } else if(bytesDiffer) {kind='changed';reason='The revision is unchanged, but the PDF bytes differ.';}
  else if(samePdf&&samePage&&!changedFields) {kind='unchanged';reason='Same revision, PDF bytes and page.';}
  else if(samePdf&&samePage&&changedFields) {kind='review';reason='Recorded field readings differ despite identical PDF bytes and page.';}
  else {kind='review';reason='The revision is unchanged, but exact PDF/page identity could not be confirmed.';}
  return {kind,reason,evidence,fields,current,previous};
}
export function comparePreviousSubmission(rows, record, {incomplete=false,fullScope=true}={}) {
  const current=rows.map(currentDrawing), previous=(record?.drawings??[]).map(item=>({...item,key:drawingNumberKey(item.number)}));
  const now=group(current), before=group(previous);
  const unidentified=current.filter(item=>!item.key);
  const uncertain=unidentified.length>0||[...now.values()].some(list=>list.length>1)||previous.some(item=>!item.key);
  const provisional=Boolean(incomplete||uncertain);
  const results=[];
  for(const [key,list] of now) {
    const old=before.get(key)||[];
    if(list.length!==1||old.length>1)results.push({kind:'review',key,number:list[0].number,current:list.length===1?list[0]:null,
      previous:old.length===1?old[0]:null,fields:[],reason:'Duplicate drawing number: no unique pairing. Resolve duplicates before relying on comparisons.',evidence:''});
    else if(!old.length)results.push({kind:'new',key,number:list[0].number,current:list[0],previous:null,fields:[],
      reason:'No matching drawing number in the selected completed submission.',evidence:''});
    else results.push({key,number:list[0].number,...pair(list[0],old[0])});
  }
  unidentified.forEach((item,index)=>results.push({kind:'review',key:'unidentified:'+index,number:item.number||item.filename||'Unidentified drawing',
    current:item,previous:null,fields:[],reason:'Drawing number or title-block identity is not reliably extracted yet.',evidence:''}));
  if(fullScope)for(const [key,list] of before)if(!now.has(key)) {
    const old=list[0];
    results.push({kind:list.length!==1||provisional?'review':'missing',key,number:old.number,current:null,previous:list.length===1?old:null,
      fields:[],reason:list.length!==1?'Duplicate drawing number in the previous record.':
        provisional?'Previous drawing not matched yet; current extraction/identity is incomplete.':
        'Not present in this current drawing set. It may be an intentional partial submission.',evidence:''});
  }
  results.sort((a,b)=>compareText(a.number,b.number)||compareText(a.key,b.key));
  const counts=Object.fromEntries(Object.keys(submissionOutcomes).map(kind=>[kind,0]));
  for(const result of results)counts[result.kind]++;
  return {results,counts,provisional,fullScope};
}
