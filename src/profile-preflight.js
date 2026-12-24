import { canonical, captureFields, extractionFields, metadataFields, ruleFieldKey } from './checks.js';
import { checkDependencies, uncertainReading } from './ocr-review.js';
import { presenceFields } from './presence-fields.js';
import { pdfPaperSize } from './sheet-size.js';
import { layoutRecognitionBox, layoutSizesOverlap } from './layout-recognition.js';
import { describeReadSource } from './ocr-evidence.js';

const intrinsic = new Set(['filename', 'pdfPages', 'pdfSize', 'pdfFolder']);
const presence = new Set(presenceFields.map(field => field.id));
const labels = new Map([...captureFields, ...metadataFields].map(field => [field.id, field.label]));

function missingDependency(layout,mapped,fieldLabels,key) {
  if(intrinsic.has(key))return null;
  const label=fieldLabels.get(key) ?? key.replace(/^custom:/,'');
  const id=mapped.get(key) ?? (labels.has(key)?key:undefined);
  if(!id)return {key,label,reason:'Add this field and map its capture area.'};
  const hasArea=(mapped.has(key) || presence.has(id) || ['sheetSize','history'].includes(id)) && layoutRecognitionBox(layout.boxes?.[id]);
  const needsReference=presence.has(id) && !layout.presenceReferences?.[id];
  if(!hasArea && needsReference)return {key,label,reason:'Map the capture area and save a reference image.'};
  if(!hasArea)return {key,label,reason:'Map the capture area.'};
  if(needsReference)return {key,label,reason:'Save a reference image for this layout.'};
  return null;
}
// A correctly read sample value can legitimately fail a QA rule.
// This readiness measure tests whether required readings are mapped and readable.
export function setupFieldReadiness(layout, rules, row) {
  if (!layout || row?.template?.name!==layout.name || row.error) return [];
  const fields=new Map(extractionFields(layout).map(field=>[ruleFieldKey(field),field.id]));
  const fieldLabels=new Map(labels);
  for(const field of extractionFields(layout))fieldLabels.set(ruleFieldKey(field),field.label);
  const required=new Set((rules.drawingChecks??[]).filter(check=>check.kind!=='revisionSequence'&&check.field!=='pdfFolder').flatMap(checkDependencies));
  return [...required].map(key=>{
    const label=fieldLabels.get(key)??key.replace(/^custom:/,'');
    const id=fields.get(key)??key;
    const missing=missingDependency(layout,fields,fieldLabels,key);
    if(missing)return {key,label,state:'missing',reason:missing.reason};
    if(row.pendingOcr?.includes(id))return {key,label,state:'missing',reason:row.ocrError||'Reading did not finish.'};
    const item={key,label,state:'readable',value:'',source:''};
    const fail=reason=>({...item,state:'missing',reason});
    if(key==='filename') {
      item.value=row.input?.name??''; item.source='PDF metadata';
    }else if(key==='pdfPages'){
      if(!Number.isSafeInteger(row.input?.pages)||row.input.pages<1)return fail('PDF page count unavailable.');
      item.value=String(row.input.pages); item.source='PDF metadata';
    }else if(key==='pdfSize'){
      const {width,height}=row.sheetSize?.pdf??{};
      if(!Number.isFinite(width)||width<=0||!Number.isFinite(height)||height<=0)return fail('Measured PDF size unavailable.');
      item.value=pdfPaperSize(row.sheetSize.pdf)||'Measured'; item.source='PDF metadata';
    }else if(presence.has(key)){
      const status=row.presence?.[key]?.status;
      item.value=status==='present'?'Detected':status==='missing'?'Not detected':status==='uncertain'?'Uncertain':'Not checked';
      item.source='Graphical check';
      if(status!=='present')return {...item,state:status==='uncertain'?'verify':'missing',reason:'Inspect this graphical area and its saved reference.'};
    }else{
      const reading=key==='history'?row.history:key==='sheetSize'?row.sheetSize?.printed:row.values?.[id];
      item.value=key==='history'?String(reading?.revision??'').trim():key==='sheetSize'?String(reading?.code??'').trim():String(reading?.value??'').trim();
      item.source=describeReadSource(reading);
      if(!item.value)return fail('No readable value in the mapped area.');
      if(uncertainReading(row,id)||reading?.review===true||!['PDF text','SHX comment'].includes(reading?.source)||
        (reading?.ocrAgreement&&reading.ocrAgreement.matching<reading.ocrAgreement.total)){
        return {...item,state:'verify',reason:'Verify this reading against the setup PDF.'};
      }
    }
    return item.value?item:fail('No readable value.');
  });
}

const normalize=value=>String(value??'').normalize('NFKC').trim().replace(/\s+/g,' ').toUpperCase();
function usableRecognition(layout) {
  return (layout.recognition??[]).flatMap(rule=>{
    const value=normalize(rule.value);
    if(!value)return [];
    if(rule.source==='filename')return [{source:'filename',value}];
    const box=rule.box;
    if(rule.source!=='area'||!layoutRecognitionBox(box))return [];
    return [{source:'area',value,region:[box.x,box.y,box.width,box.height].join(',')}];
  });
}
function rulesCannotBothMatch(a,b) {
  if(a.source!==b.source)return false;
  if(a.source==='filename')return !a.value.startsWith(b.value) && !b.value.startsWith(a.value);
  return a.region===b.region && a.value!==b.value;
}
// Reporting only. Counts affected check/layout pairs, not individual missing captures.
export function profilePreflight(layouts=[],rules={}) {
  const fieldLabels=new Map(labels);
  for(const layout of layouts)for(const field of extractionFields(layout))fieldLabels.set(ruleFieldKey(field),field.label);
  const checks=(rules.drawingChecks??[]).map((check,index)=>({check,index})).filter(({check})=>check.kind!=='revisionSequence');
  const layoutReports=layouts.map(layout=>{
    const mapped=new Map(extractionFields(layout).map(field=>[ruleFieldKey(field),field.id]));
    const results=checks.map(({check,index})=>({index,field:check.field,kind:check.kind,
      missing:[...new Set(checkDependencies(check))].map(key=>missingDependency(layout,mapped,fieldLabels,key)).filter(Boolean)}));
    return {name:layout.name,checks:results,missingCount:results.filter(item=>item.missing.length).length};
  });
  const recognitionRisks=[],recognition=layouts.map(usableRecognition);
  for(const [first,a] of layouts.entries())for(let second=first+1;second<layouts.length;second++){
    const b=layouts[second],aRules=recognition[first],bRules=recognition[second];
    if(!layoutSizesOverlap(a,b)||aRules.some(rule=>bRules.some(other=>rulesCannotBothMatch(rule,other))))continue;
    if(a.defaultLayout||b.defaultLayout){
      if(a.defaultLayout&&b.defaultLayout){
        recognitionRisks.push({layouts:[a.name,b.name],code:'default-overlap',reason:'Both layouts are marked Default for overlapping PDF sizes. Keep only one default for each compatible sheet size.'});
      }else{
        const other=a.defaultLayout?b:a, otherRules=a.defaultLayout?bRules:aRules;
        if(!otherRules.length)recognitionRisks.push({layouts:[a.name,b.name],code:'recognition-missing',reason:'The non-default layout “'+other.name+'” has no usable identifier. Map a filename prefix or exact label before relying on the default.'});
      }
      continue;
    }
    const missing=!aRules.length||!bRules.length;
    const ruleFree=!aRules.length?a:b;
    if(missing && Boolean(aRules.length)!==Boolean(bRules.length) &&
      !(ruleFree.criteria??[]).some(criterion=>criterion.purpose!=='verify'))continue; // A single rule-free layout is the default.
    recognitionRisks.push({layouts:[a.name,b.name],code:missing?'recognition-missing':'recognition-overlap',reason:missing?
      'These layouts can have the same sheet size and do not have distinct usable recognition rules. Keep only one rule-free default per size; add a filename prefix or exact label to the others.':
      'Both recognition rule sets may match the same drawing. Use non-overlapping filename prefixes or different exact labels in the same PDF area.'});
  }
  return {layouts:layoutReports,missingCount:layoutReports.reduce((sum,layout)=>sum+layout.missingCount,0),recognitionRisks};
}
