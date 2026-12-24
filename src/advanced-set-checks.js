import { canonical, drawingNumberKey } from './drawing-identity.js';
import { configuredRevisionFormats, parseRevisionFormat, revisionFormats } from './revision-rules.js';

export const advancedSetKinds = Object.freeze({
  duplicateFilename: 'Filename is unique across PDFs',
  pageCountRange: 'PDF page count is within a range',
  numberSequence: 'Drawing numbers form a sequence',
  revisionProgression: 'Revision progresses from previous issue',
});
const kindField = { duplicateFilename:'filename', pageCountRange:'pdfPages', numberSequence:'number', revisionProgression:'revision' };
export const advancedSetOptions = field => Object.entries(advancedSetKinds).filter(([kind])=>kindField[kind]===field);
const severity = (value, fallback='block') => {
  const result=value??fallback;
  if(!['block','warn','allow'].includes(result))throw new Error('Choose whether to block, warn or allow.');
  return result;
};
const requiredSeverity=(value,fallback='block')=>{const policy=severity(value,fallback);if(policy==='allow')throw new Error('Choose a blocking failure or warning for this configured check.');return policy;};
function whole(value,min,max,label,{optional=false}={}) {
  if(optional&&(value==null||value===''))return undefined;
  const s=String(value??'');
  if(!/^\d+$/u.test(s)||!Number.isSafeInteger(+s)||+s<min||+s>max)throw new Error(`${label}: enter a whole number between ${min} and ${max}.`);
  return +s;
}
const MAX_NUMBER=999999999999999;
const fieldList=(raw,isRuleField)=>{
  if(!Array.isArray(raw)||raw.length>12||raw.some(key=>!isRuleField(key)||key==='number')||new Set(raw).size!==raw.length)throw new Error('Choose up to 12 distinct mapped grouping fields, excluding drawing number.');
  return raw;
};
function parseScope(raw) {
  if(raw==null)return {mode:'all',conditions:[]};
  if(!['all','any'].includes(raw.mode)||!Array.isArray(raw.conditions)||raw.conditions.length>20)throw new Error('Choose All or Any scope conditions (up to 20).');
  return {mode:raw.mode,conditions:raw.conditions.map(item=>{
    const segment=whole(item?.segment,1,20,'Scope segment');
    const values=[...new Set((Array.isArray(item?.values)?item.values:String(item?.values??'').split(',')).map(canonical).filter(Boolean))];
    if(!values.length||values.length>100||values.some(value=>!/^[A-Z0-9]{1,100}$/u.test(value)))throw new Error('Enter at least one exact allowed segment code (letters or digits only).');
    return {segment,values};
  })};
}
function excludedRanges(raw) {
  const text=String(raw??'').trim().replace(/[–—]/g,'-');
  if(!text)return [];
  const pieces=text.split(',');
  if(pieces.length>100)throw new Error('Enter up to 100 excluded numbers or inclusive ranges.');
  const sorted=pieces.map(piece=>{
    const match=piece.trim().match(/^(\d+)\s*(?:-\s*(\d+))?$/u);
    if(!match)throw new Error('Enter excluded numbers or inclusive ranges, e.g. 20, 30, 56-59.');
    const from=whole(match[1],0,MAX_NUMBER,'Excluded number');
    const to=whole(match[2]??match[1],from,MAX_NUMBER,'Excluded range end');
    return [from,to];
  }).sort((x,y)=>x[0]-y[0]||x[1]-y[1]);
  const merged=[];
  for(const range of sorted) {
    const tail=merged.at(-1);
    if(tail&&range[0]<=tail[1]+1)tail[1]=Math.max(tail[1],range[1]);else merged.push(range);
  }
  return merged;
}
const intervalText=([from,to])=>from===to?String(from):`${from}–${to}`;
function missingIntervals(from,to,excluded) {
  if(from>to)return [];
  const gaps=[];
  let cursor=from;
  for(const [start,end] of excluded) {
    if(end<cursor)continue;
    if(start>to)break;
    if(start>cursor)gaps.push([cursor,start-1]);
    cursor=Math.max(cursor,end+1);
    if(cursor>to)break;
  }
  if(cursor<=to)gaps.push([cursor,to]);
  return gaps;
}
export function parseAdvancedSetCheck(check,isRuleField) {
  const {kind,field}=check;
  if(kindField[kind]!==field)throw new Error('Choose a compatible field and rule.');
  const raw=check.setRule??{};
  let setRule;
  if(kind==='duplicateFilename')setRule={severity:requiredSeverity(raw.severity)};
  else if(kind==='pageCountRange') {
    const min=whole(raw.min,1,1000000,'Minimum pages');
    const max=whole(raw.max,min,1000000,'Maximum pages');
    setRule={min,max,severity:requiredSeverity(raw.severity)};
  } else if(kind==='numberSequence') {
    if(raw.completeGroups!==true)throw new Error('Confirm the check is for complete numbering groups, not a partial drawing issue.');
    const delimiter=String(raw.delimiter??'').normalize('NFKC').replace(/[–—]/g,'-');
    if(!/^[-_./ :+|~]{1,5}$/u.test(delimiter))throw new Error('Enter a 1–5 character segment separator (e.g. - or .).');
    const segment=whole(raw.segment,1,20,'Number segment');
    const prefixChars=whole(raw.prefixChars??0,0,50,'Characters before the sequence');
    const suffixChars=whole(raw.suffixChars??0,0,50,'Characters after the sequence');
    const lastDigits=whole(raw.lastDigits??0,0,15,'Fixed number of trailing digits');
    if(lastDigits&&prefixChars)throw new Error('Choose either a fixed prefix length or trailing digits, not both.');
    const start=whole(raw.start,0,MAX_NUMBER,'Expected starting number',{optional:true});
    const end=whole(raw.end,start??0,MAX_NUMBER,'Expected ending number',{optional:true});
    const gap=severity(raw.gap,'warn');
    const scope=parseScope(raw.scope);
    if(scope.conditions.some(condition=>condition.segment===segment))throw new Error('Scope conditions must refer to a different segment than the numeric sequence.');
    const excluded=excludedRanges(raw.excluded).map(interval=>intervalText(interval).replace('–','-')).join(', ');
    if(!['numberParts','fields'].includes(raw.groupBy))throw new Error('Choose how to group the drawing numbers.');
    const groupFields=fieldList(raw.groupFields??[],isRuleField);
    if(raw.groupBy==='fields'&&!groupFields.length)throw new Error('Choose at least one mapped grouping field.');
    setRule={completeGroups:true,delimiter,segment,prefixChars,suffixChars,lastDigits,groupBy:raw.groupBy,groupFields,
      ...(start===undefined?{}:{start}),...(end===undefined?{}:{end}),gap,severity:requiredSeverity(raw.severity),scope,excluded};
  } else {
    if(!['previous','history','either'].includes(raw.source))throw new Error('Choose where the previous revision comes from.');
    const custom=check.revisionFormat?{revisionFormat:parseRevisionFormat(check.revisionFormat,isRuleField)}:{};
    const missingPrior=requiredSeverity(raw.missingPrior,'block');
    setRule={source:raw.source,equal:severity(raw.equal,'warn'),lower:severity(raw.lower,'block'),missingPrior};
    return {field,kind,values:[],segments:[],setRule,...custom};
  }
  return {field,kind,values:[],segments:[],setRule};
}
export function advancedSetDependencies(check) {
  const config=check.setRule??{};
  return [...new Set([check.field,...(check.kind==='numberSequence'?config.groupFields??[]:[]),
    ...(check.kind==='revisionProgression'?[ 'number',...(config.source==='history'?['history']:[]),
      ...(check.revisionFormat?.mode==='field'?[check.revisionFormat.source]:[])]:[])])];
}
export function advancedSetSummary(check) {
  const r=check.setRule??{};
  if(check.kind==='duplicateFilename')return 'Unique PDF filenames';
  if(check.kind==='pageCountRange')return `PDF pages ${r.min}–${r.max}`;
  if(check.kind==='numberSequence')return `Sequence: segment ${r.segment}${r.start!=null?' · start '+r.start:''}${r.end!=null?' · end '+r.end:''} · ${r.groupBy==='fields'?'mapped groups':'remaining number parts'}${r.scope?.conditions?.length?' · scoped':''}${r.excluded?' · exclusions':''}`;
  return 'Revision progression · '+({previous:'previous drawing set',history:'revision history',either:'previous set or history'}[r.source]??'choose source');
}
const noIssue=()=>({});
const fail=(issue,observed,expected,policy='block',field)=>({issue,observed,expected,blocking:policy==='block',field});
const unchecked=(reason,field,policy='block')=>({reason,field,blocking:policy==='block'});
const pending=(reason,field)=>({reason,field,pending:true,blocking:false});
const notApplicable=(reason,field)=>({reason,field,notApplicable:true,blocking:false});
function basename(name) {return String(name??'').split(/[\\/]/u).at(-1)?.normalize('NFC').toUpperCase()??'';}
function inputId(input) {
  if(!input)return '';
  if(input.key!=null&&input.key!=='')return 'key:'+input.key;
  return 'file:'+JSON.stringify([input.hash??'',input.path??input.name??'']);
}
function fileResult(check,rows,{inputs=rows.map(row=>row.input),fullScope=true}={}) {
  const files=new Map();
  for(const input of inputs) {
    const name=basename(input?.name),key=inputId(input);
    if(!name||!key)continue;
    const group=files.get(name)??new Map();
    group.set(key,input);
    files.set(name,group);
  }
  return rows.map(row=>{
    const filename=row.input?.name,group=files.get(basename(filename));
    if(!fullScope)return pending('Drawing-set intake is incomplete; filename uniqueness cannot be confirmed yet.','filename');
    if(!filename)return unchecked('PDF filename unavailable.','filename');
    if(group?.size>1)return fail('Duplicate current-submission PDF filename: '+group.size+' distinct PDFs named “'+filename+'”. Check folder locations in Add PDFs.',filename,'One PDF per filename',check.setRule.severity,'filename');
    return noIssue();
  });
}
const defaultResolve=(row,key)=>{
  const id=key.startsWith('custom:')?row.template?.fields?.find(field=>'custom:'+canonical(field.label)===key)?.id:key;
  if(!id)return {id:key,value:''};
  const reading=row.values?.[id];
  return {id,value:reading?.override??reading?.value??'',pending:row.pendingOcr?.includes(id)&&reading?.override===undefined,
    uncertain:row.error||row.templateWarning||(!reading?.manualVerification&&reading?.override===undefined&&(reading?.readingConflict||reading?.review))};
};
function read(row,key,resolveField) {
  const result=resolveField(row,key);
  if(result&&typeof result==='object')return result;
  return {...defaultResolve(row,key),value:result??''};
}
function extractNumber(row,config,resolveField) {
  const reading=read(row,'number',resolveField);
  const value=drawingNumberKey(reading.value);
  if(reading.pending||reading.uncertain||!value)return {reason:'Drawing number has not been reliably read.',field:reading.id??'number'};
  const pieces=value.split(canonical(config.delimiter)||config.delimiter);
  if(config.scope?.conditions?.length) {
    const conditions=config.scope.conditions.map(item=>{
      const part=pieces[item.segment-1];
      if(!part||!/^[A-Z0-9]+$/u.test(part))return null;
      return item.values.includes(part);
    });
    if(conditions.includes(null))return {reason:'Cannot establish eligibility: a scope segment is unread or invalid.',field:'number'};
    const eligible=config.scope.mode==='all'?conditions.every(Boolean):conditions.some(Boolean);
    if(!eligible)return {notApplicable:true,reason:'Drawing number is outside the selected numbering group scope.',field:'number'};
  }
  const raw=pieces[config.segment-1]??'';
  const before=raw.slice(0,Math.max(0,raw.length-config.suffixChars));
  const suffix=config.suffixChars?raw.slice(-config.suffixChars):'';
  const prefixLength=config.lastDigits?before.length-config.lastDigits:config.prefixChars;
  const sequence=prefixLength>=0?before.slice(prefixLength):'';
  if(!/^\d{1,15}$/u.test(sequence))return {reason:'The selected number segment does not contain the configured numeric sequence.',field:'number'};
  const prefix=before.slice(0,prefixLength);
  const mapped=[];
  for(const field of config.groupFields) {
    const item=read(row,field,resolveField),key=canonical(item.value);
    if(!key||item.pending||item.uncertain)return {reason:'A grouping field has not been reliably read: '+field+'.',field:item.id??field};
    mapped.push(key);
  }
  const group=config.groupBy==='numberParts'
    ? JSON.stringify([pieces.slice(0,config.segment-1),prefix,suffix,pieces.slice(config.segment),mapped])
    : JSON.stringify(mapped);
  return {group,number:Number(sequence),display:sequence,value,field:'number'};
}
function sequenceResult(check,rows,{resolveField=defaultResolve,fullScope=true}={}) {
  const config=check.setRule;
  const extracted=rows.map(row=>extractNumber(row,config,resolveField));
  // Unidentified sheets might belong to any group; no sequence pass is safe.
  const inapplicable=item=>notApplicable(item.reason,item.field);
  if(!fullScope)return extracted.map(item=>item.notApplicable?inapplicable(item):pending('Waiting for the complete numbering group to be loaded and extracted.',item.field));
  if(!config.completeGroups||extracted.some(item=>item.reason&&!item.notApplicable))return extracted.map(item=>item.notApplicable?inapplicable(item):unchecked(item.reason??'The complete numbering group cannot be confirmed while drawings are unread.',item.field));
  const excluded=excludedRanges(config.excluded);
  const groups=new Map();
  for(let i=0;i<extracted.length;i++) {
    const item=extracted[i];
    if(item.notApplicable)continue;
    const group=groups.get(item.group)??[];
    group.push({...item,i});
    groups.set(item.group,group);
  }
  const results=extracted.map(item=>item.notApplicable?inapplicable(item):noIssue());
  for(const items of groups.values()) {
    items.sort((a,b)=>a.number-b.number||a.i-b.i);
    const counts=new Map();
    for(const item of items)counts.set(item.number,(counts.get(item.number)??0)+1);
    for(const [i,item] of items.entries()) {
      const issues=[];
      let blocking=false;
      function add(message,severity){if(severity==='allow')return;issues.push(message);blocking||=severity==='block';}
      if(counts.get(item.number)>1)add('Duplicate sequence number '+item.display+' in this numbering group.',config.severity);
      if(config.start!=null&&item.number<config.start)add('Sequence number is below configured start '+config.start+'.',config.severity);
      if(config.end!=null&&item.number>config.end)add('Sequence number exceeds configured end '+config.end+'.',config.severity);
      if(excluded.some(([from,to])=>item.number>=from&&item.number<=to))add('Sequence number '+item.display+' is reserved or excluded for this group.',config.severity);
      const previous=i===0?config.start==null?undefined:config.start-1:items[i-1].number;
      if(previous!=null&&item.number>previous+1) {
        const gaps=missingIntervals(previous+1,item.number-1,excluded);
        if(gaps.length)add('Missing sequence '+gaps.map(intervalText).join(', ')+'.',config.gap);
      }
      if(i===items.length-1&&config.end!=null&&item.number<config.end) {
        const gaps=missingIntervals(item.number+1,config.end,excluded);
        if(gaps.length)add('Missing ending sequence '+gaps.map(intervalText).join(', ')+'.',config.gap);
      }
      if(issues.length)results[item.i]=fail(issues.join(' '),item.value,'Configured numbering sequence',blocking?'block':'warn','number');
    }
  }
  return results;
}
function alphabetOrdinal(value) {return [...value].reduce((index,char)=>index*26n+BigInt(char.charCodeAt(0)-64),0n);}
function revisionOrdinals(value,formats) {
  const observed=canonical(value),items=[];
  for(const [series,format] of Object.entries(formats)) {
    const match=observed.match(format.pattern);
    if(!match)continue;
    if(Object.hasOwn(revisionFormats,series))items.push({series,index:BigInt(match[1]??'0')});
    else if(format.sequence&&match[1]) {
      const token=format.sequence.token;
      items.push({series,index:token.startsWith('@')||token==='{A}'?alphabetOrdinal(match[1]):BigInt(match[1])});
    }
  }
  return items;
}
function selectedFormats(config,stageValue) {
  const formats=configuredRevisionFormats(config);
  if(!config)return formats;
  const key=config.mode==='fixed'?config.format:Object.keys(formats).find(id=>config.stages?.[id]?.includes(canonical(stageValue)));
  return key&&formats[key]?{[key]:formats[key]}:{};
}
function revisionResult(check,row,{resolveField=defaultResolve,previousByNumber,hasPreviousBaseline=false}={}) {
  const config=check.setRule;
  const current=read(row,'revision',resolveField),number=read(row,'number',resolveField);
  const observed=canonical(current.value);
  if(current.pending)return pending('Waiting for the current revision to be read.',current.id??'revision');
  if(number.pending)return pending('Waiting for the drawing number to be read.',number.id??'number');
  if(!observed||current.uncertain)return unchecked('Current revision has not been reliably read.',current.id??'revision');
  if(!number.value||number.uncertain)return unchecked('Drawing number has not been reliably read.',number.id??'number');
  const prior=previousByNumber?previousByNumber.get(canonical(number.value))??previousByNumber.get(drawingNumberKey(number.value)):row.previous;
  let previous=config.source==='history'?'':prior?.revision;
  if(!prior&&hasPreviousBaseline&&config.source==='previous')return notApplicable('New drawing: no matching drawing in the selected previous set.','revision');
  if(!previous&&config.source!=='previous') {
    const history=row.history;
    if(row.pendingOcr?.includes('history'))return pending('Waiting for revision history.','history');
    if(history?.readingConflict&&!history.manualVerification)return unchecked('Revision history has not been reliably read.','history');
    if(canonical(history?.revision)===observed)previous=history.previousRevision;
    else if(history?.revision)return unchecked('The latest revision in history does not agree with the title block.','history');
  }
  if(!previous&&!prior&&hasPreviousBaseline&&config.source==='either')return notApplicable('New drawing: no matching drawing in the previous set or earlier history.','revision');
  if(!previous&&config.source==='history'&&canonical(row.history?.revision)===observed&&!row.history?.previousRevision&&(!row.history?.source?.startsWith('OCR')||row.history.manualVerification))return notApplicable('No earlier entry in the mapped revision history.','revision');
  if(!previous)return unchecked('No previous revision was found in the selected source. Compare with the previous drawing set or map a verified history.','revision',config.missingPrior);
  const stage=check.revisionFormat?.mode==='field'?read(row,check.revisionFormat.source,resolveField):null;
  if(stage?.pending)return pending('Waiting for revision format selector.',stage.id);
  if(stage&&(stage.uncertain||!stage.value))return unchecked('The field used to select the revision format has not been reliably read.',stage.id);
  const formats=selectedFormats(check.revisionFormat,stage?.value);
  const a=revisionOrdinals(observed,formats),b=revisionOrdinals(previous,formats);
  // Compare only a single common ordered series; cross-series transitions and ambiguous custom masks need explicit policy.
  const comparable=a.flatMap(cur=>b.filter(old=>old.series===cur.series).map(old=>({cur,old})));
  if(comparable.length!==1)return unchecked('Current and previous revisions are not uniquely comparable in one configured ordered format.','revision',config.missingPrior);
  const {cur,old}=comparable[0],cmp=cur.index===old.index?'equal':cur.index<old.index?'lower':'higher';
  if(cmp==='higher'||config[cmp]==='allow')return noIssue();
  return fail(cmp==='equal'?`Repeated revision “${observed}”; previous issue is also “${previous}”.`:
    `Revision “${observed}” is lower than previous issue “${previous}”.`,observed,'Revision later than '+previous,config[cmp],'revision');
}
/**
 * Run a normalized advanced set check on the complete available row set.
 * Return exactly one result per input row. reason is an explicit NOT CHECKED status, never a pass.
 * pending=true: temporarily processing (no issue until complete scope); notApplicable=true: no applicable prior.
 * fullScope=false when drawings are still loading/known missing; sequence and uniqueness return pending for every row.
 * hasPreviousBaseline=true only if the user explicitly loaded a complete previous drawing set.
 * resolveField(row, key) returns {id,value,pending,uncertain}. Omit to use the conservative built-in reader.
 */
export function evaluateAdvancedSetCheck(check,rows,context={}) {
  if(check.kind==='duplicateFilename')return fileResult(check,rows,context);
  if(check.kind==='numberSequence')return sequenceResult(check,rows,context);
  if(check.kind==='revisionProgression')return rows.map(row=>revisionResult(check,row,context));
  if(check.kind==='pageCountRange')return rows.map(row=>{
    const pages=row.input?.pages,{min,max,severity}=check.setRule;
    return !Number.isSafeInteger(pages)||pages<1?unchecked('PDF page count unavailable.','pdfPages'):
      pages>=min&&pages<=max?noIssue():fail(`PDF has ${pages} pages; expected ${min}–${max}.`,String(pages),`${min}–${max} pages`,severity,'pdfPages');
  });
  throw new Error('Unknown advanced set check.');
}
