// Immutable correction records. A PDF key identifies a specific version, not
// the logical drawing number. Never silently transfer a decision to new bytes.
import {drawingNumberKey} from './drawing-identity.js';
import {parseSession} from './register-files.js';
const keyOf=r=>r.inputKey;
const hash=/^[a-f0-9]{64}$/;
export const rawDrawingNumber=row=>drawingNumberKey(row?.values?.number?.value??'');
export const oldDrawingNumber=row=>drawingNumberKey(row?.values?.number?.override??row?.values?.number?.value??'');

export function replacementMatches(rows, candidate, name) {
  const num=rawDrawingNumber(candidate);
  const eligible=rows.filter(r=>r.input.pages===1);
  const matching=num?eligible.filter(r=>oldDrawingNumber(r)===num):[];
  const filename=eligible.filter(r=>r.input.name.toLowerCase()===name.toLowerCase());
  // Same filename is useful evidence, never enough to silently replace a sheet.
  return {suggested:matching.length===1&&!candidate.values?.number?.review&&!candidate.templateWarning?matching[0]:undefined,matches:matching,filename};
}
export function replacementRecord({packId,actor,actorName,from,previous,reading,input,resolves=[],note=''}) {
  return {type:'dcw-drawing-replacement',version:1,id:crypto.randomUUID(),packId,
    actor,actorName,at:new Date().toISOString(),fromKey:from.key,fromHash:from.hash,
    previous,reading,input,resolves:[...resolves].sort(),note};
}
function valid(record,base,source) {
  if(record.type!=='dcw-drawing-replacement'||record.version!==1||!record.id||
     !record.actorName||!Number.isFinite(Date.parse(record.at))||record.fromKey!==source.key||
     record.fromHash!==source.hash||source.pages!==1||record.input?.pages!==1||
     !hash.test(record.input?.hash??'')||record.input.hash===source.hash||
     !record.input.key||record.input.key===source.key||record.reading?.inputKey!==record.input.key||
     record.reading.number!==1||record.reading.error||record.reading.ocrError||record.reading.pendingOcr?.length||
     record.reading.confirmed||Object.keys(record.reading.decisions??{}).length||
     !Array.isArray(record.resolves)||new Set(record.resolves).size!==record.resolves.length||
     !record.previous||record.previous.input?.key!==source.key||record.previous.input.hash!==source.hash) return false;
  try {
    const parsed=parseSession({...base,inputs:[record.input],rows:[record.reading],baseline:null});
    const row=parsed.rows[0];return !!row.template && !!rawDrawingNumber(row);
  } catch{return false;}
}
function replaceExpected(expected,source,target) {
  if(source.name===target.name)return expected;
  return [...new Set((expected??[]).map(name=>String(name).toLowerCase()===source.name.toLowerCase()?target.name:name))];
}
// Build immutable version graph first; on a fork retain the last agreed PDF
// and block completion. A new confirmed replacement can resolve exactly all
// currently competing branches. Do not pick a winner by file timestamp.
export function deriveReplacementSnapshot(base, records) {
  if(!records.length)return {snapshot:base,historicalSnapshot:base,lineage:new Map(),conflicts:[],invalid:[],heads:new Map(),history:[],records:[]};
  const known=new Map(base.inputs.map(i=>[i.key,i])), allRows=[...base.rows], accepted=[], invalid=[];
  const pending=[...records].sort((a,b)=>String(a.id).localeCompare(String(b.id)));
  const ids=new Set();
  let more=pending;
  while(more.length) {
    const deferred=[];let progressed=false;
    for(const rec of more) {
      const source=known.get(rec?.fromKey);
      if(!source){deferred.push(rec);continue;}
      if(ids.has(rec.id)||known.has(rec.input?.key)||!valid(rec,base,source)){invalid.push(rec);continue;}
      ids.add(rec.id);known.set(rec.input.key,rec.input);accepted.push(rec);allRows.push(rec.reading);progressed=true;
    }
    if(!progressed){invalid.push(...deferred);break;}more=deferred;
  }
  const recordsByFrom=new Map();
  for(const rec of accepted){const group=recordsByFrom.get(rec.fromKey)??[];group.push(rec);recordsByFrom.set(rec.fromKey,group);}
  const heads=new Map();
  for(const [from,group] of recordsByFrom){
    const validGroup=[],removed=new Set(),remaining=[...group];
    // A resolution can only point at existing sibling versions.
    while(remaining.length){
      const count=remaining.length;
      for(let i=remaining.length-1;i>=0;i--){
        const rec=remaining[i];
        if(!rec.resolves.every(id=>validGroup.some(v=>v.id===id)))continue;
        if(rec.resolves.length===1){invalid.push(rec);remaining.splice(i,1);continue;}
        if(rec.resolves.length)rec.resolves.forEach(id=>removed.add(id));
        validGroup.push(rec);remaining.splice(i,1);
      }
      if(count===remaining.length){invalid.push(...remaining);break;}
    }
    heads.set(from,validGroup.filter(rec=>!removed.has(rec.id)));
  }
  let expected=base.expected??[];
  const conflicts=[],history=[],activeInputs=[],activeRows=[],lineage=new Map(),used=new Set();
  const rowFor=new Map(allRows.map(row=>[keyOf(row),row]));
  const rowsByInput=new Map();
  for(const row of base.rows){const list=rowsByInput.get(keyOf(row))??[];list.push(row);rowsByInput.set(keyOf(row),list);}
  // Multi-page inputs are untouched; the replacement workflow requires single sheets.
  for(const original of base.inputs) {
    let current=original;
    const ancestors=[];
    while(heads.get(current.key)?.length) {
      const group=heads.get(current.key);
      if(group.length>1){conflicts.push({fromKey:current.key,records:group});break;}
      const rec=group[0];if(used.has(rec.id))break;used.add(rec.id);
      ancestors.push(current.key);history.push(rec);expected=replaceExpected(expected,current,rec.input);
      current=rec.input;
    }
    activeInputs.push(current);lineage.set(current.key,ancestors);
    if(current===original)activeRows.push(...(rowsByInput.get(current.key)??[]));
    else activeRows.push(rowFor.get(current.key));
  }
  return {snapshot:{...base,inputs:activeInputs,rows:activeRows,expected,
      replacementHistory:[...(base.replacementHistory??[]),...accepted.map(record=>({...record,applied:used.has(record.id)})).sort((a,b)=>a.at.localeCompare(b.at))]},
    historicalSnapshot:{...base,inputs:[...known.values()],rows:allRows},
    lineage,conflicts,invalid,heads,history,records:accepted};
}
