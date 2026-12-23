import { canonical, captureFields, extractionFields, metadataFields, ruleFieldKey } from './checks.js';
import { checkDependencies } from './ocr-review.js';
import { presenceFields } from './presence-fields.js';
import { pdfPaperSize } from './sheet-size.js';
import { layoutRecognitionBox } from './layout-recognition.js';

const intrinsic = new Set(['filename', 'pdfPages', 'pdfSize']);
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
function overlappingSize(a,b) {
  const aFormat=a.sheetFormat || pdfPaperSize(a.size);
  const bFormat=b.sheetFormat || pdfPaperSize(b.size);
  const bothDimensions=[a,b].every(layout=>[layout.size?.width,layout.size?.height].every(value=>Number.isFinite(value)&&value>0));
  if(bothDimensions && (a.size.width>a.size.height)!==(b.size.width>b.size.height))return false;
  if(aFormat && bFormat)return aFormat===bFormat;
  if(!bothDimensions)return true;
  return ['width','height'].every(axis=>Math.max(a.size[axis],b.size[axis])*.97<Math.min(a.size[axis],b.size[axis])*1.03);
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
    if(!overlappingSize(a,b)||aRules.some(rule=>bRules.some(other=>rulesCannotBothMatch(rule,other))))continue;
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
