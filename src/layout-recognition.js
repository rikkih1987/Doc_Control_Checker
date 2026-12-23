import { paperSizes, pdfPaperSize } from './sheet-size.js';
import { parseManualLayoutAssignment } from './manual-layout.js';
const regionKeys=['x','y','width','height'];
const normalize=value=>String(value??'').normalize('NFKC').trim().replace(/\s+/g,' ').toUpperCase();
const validSize=size=>[size?.width,size?.height].every(n=>Number.isFinite(n)&&n>0);
const near=(size,saved)=>['width','height'].every(key=>Math.abs(size[key]-saved[key])/saved[key]<.03);
export function layoutRecognitionBox(box) {
  return regionKeys.every(k=>Number.isFinite(box?.[k])) && box.x>=0 && box.y>=0 &&
    box.width>=.001 && box.height>=.001 && box.x+box.width<=1.000001 && box.y+box.height<=1.000001;
}
export function parseLayoutRecognition(value) {
  if(value===undefined)return [];
  if(!Array.isArray(value)||value.length>6)throw new Error('Use up to six layout recognition rules.');
  return value.map(rule=>{
    const {source,box}=rule??{};
    const text=typeof rule?.value==='string'?rule.value.trim():'';
    if(!['area','filename'].includes(source)||!text||text.length>100||/[\u0000-\u001f\u007f]/.test(text))
      throw new Error('Enter an exact area label or a filename prefix for each layout recognition rule.');
    if(source==='filename')return {source,value:text};
    if(!layoutRecognitionBox(box))throw new Error('Draw a valid PDF area for each area-label recognition rule.');
    return {source,value:text,box:Object.fromEntries(regionKeys.map(k=>[k,box[k]]))};
  });
}
export function layoutSizeCompatible(layout,size){
  if(!validSize(size))return true;
  const saved=validSize(layout.size)?layout.size:null;
  const expected=Object.hasOwn(paperSizes,layout.sheetFormat)?layout.sheetFormat:pdfPaperSize(saved);
  const actual=pdfPaperSize(size);
  if(expected&&actual&&expected!==actual)return false;
  if(saved&&(saved.width>saved.height)!==(size.width>size.height))return false;
  if(expected&&actual===expected)return true;
  if(expected&&!actual){
    const [long,short]=paperSizes[expected].map(n=>n*72/25.4);
    return near({width:Math.max(size.width,size.height),height:Math.min(size.width,size.height)},{width:long,height:short});
  }
  return !saved||near(size,saved);
}
// A default must be unique across every PDF size/rotation that could select it.
const sizeFormat=layout=>Object.hasOwn(paperSizes,layout.sheetFormat)?layout.sheetFormat:pdfPaperSize(layout.size);
export function layoutSizesOverlap(a,b){
  const af=sizeFormat(a),bf=sizeFormat(b),as=validSize(a.size),bs=validSize(b.size);
  if(af&&bf&&af!==bf)return false;
  if(as&&bs&&(a.size.width>a.size.height)!==(b.size.width>b.size.height))return false;
  if(af&&bf)return true;
  if((!af&&!as)||(!bf&&!bs))return true;
  const dimensions=layout=>{
    const format=sizeFormat(layout);
    if(!format)return [layout.size];
    const [w,h]=paperSizes[format].map(mm=>mm*72/25.4);
    if(validSize(layout.size))return [layout.size.width>layout.size.height?{width:w,height:h}:{width:h,height:w}];
    return [{width:w,height:h},{width:h,height:w}];
  };
  // A conservative interval intersection rather than matching only nominal sizes.
  return dimensions(a).some(first=>dimensions(b).some(second=>['width','height'].every(axis=>
    Math.max(first[axis],second[axis])*.97<Math.min(first[axis],second[axis])*1.03)));
}
const hasLegacyIdentifier=layout=>(layout.criteria??[]).some(criterion=>criterion.purpose!=='verify');
export function defaultLayoutConflicts(layout, layouts){
  return layouts.filter(other=>other.defaultLayout===true&&layoutSizesOverlap(layout,other));
}
export function layoutDefaultKind(layout, layouts){
  if(layout.defaultLayout===true)return 'explicit';
  if(layout.recognition?.length||hasLegacyIdentifier(layout))return '';
  const overlapping=layouts.filter(other=>other!==layout && other.name!==layout.name && layoutSizesOverlap(layout,other));
  return overlapping.length&&overlapping.every(other=>!other.defaultLayout&&other.recognition?.length)?'automatic':'';
}
const result=(why,template=null,warning='',evidence=[],eligible)=>({handled:why!=='legacy',template,warning,needsOcr:why==='waiting-ocr',why,evidence,...(eligible?{eligible}:{})});
const keyFor=box=>JSON.stringify(regionKeys.map(key=>box[key]));
const maxEvidence=24;
export async function recogniseLayout(candidates,{size,name='',readText=()=>'',readOcr}={}) {
  const usesExplicitDefault=candidates.some(layout=>layout.defaultLayout===true);
  if(!usesExplicitDefault&&!candidates.some(layout=>layout.recognition?.length))return result('legacy',null,'',[],candidates);
  const eligible=candidates.filter(layout=>layoutSizeCompatible(layout,size));
  if(!eligible.length)return result('no-match',null,'No saved layout is compatible with this PDF page size. Check the layout size or assign it manually.');
  const defaults=eligible.filter(layout=>layout.defaultLayout===true);
  if(defaults.length>1)return result('conflict',null,'Multiple layouts are set as the default for this PDF size. Keep one default and identify the specialist layouts.');
  if(defaults.length===1&&!validSize(size))return result('unreadable',null,'The PDF page size could not be verified. Assign the correct layout manually.');
  if(defaults.some(layout=>layout.recognition?.length||hasLegacyIdentifier(layout)))
    return result('conflict',null,'A default layout also has identifying rules. Choose a default or configure a specialist, then run preflight.');
  const strict=eligible.filter(layout=>layout.recognition?.length);
  if(defaults.length===1&&eligible.some(layout=>layout!==defaults[0]&&!layout.recognition?.length))
    return result('conflict',null,'A compatible non-default layout has no recognition rules. Identify the specialist layout before relying on the default, or assign the correct layout manually.');
  if(!strict.length){
    if(defaults.length===1)return result('default',defaults[0]);
    if(usesExplicitDefault&&eligible.length>1&&!eligible.some(hasLegacyIdentifier))
      return result('conflict',null,'More than one layout is compatible with this sheet size. Set a default and identify the specialists, or assign a layout manually.');
    return result('legacy',null,'',[],eligible);
  }
  const basename=String(name??'').split(/[\\/]/).pop();
  const pdfText=new Map(),ocr=new Map(),findings=new Map();
  function record(layout,rule,value,method,state){
    if(!findings.has(layout))findings.set(layout,new Map());
    findings.get(layout).set(rule,{layout:layout.name,source:rule.source,expected:rule.value,value:String(value??'').slice(0,200),method,state,...(rule.box?{box:rule.box}:{})});
  }
  const evidence=focus=>[...new Set([...(focus??[]),...findings.keys()])].flatMap(layout=>[...(findings.get(layout)?.values()??[])]).slice(0,maxEvidence);
  const conflict=matches=>result('conflict',null,'Multiple layouts match: '+matches.slice(0,4).map(({layout})=>'“'+layout.name+'”').join(', ')+(matches.length>4?' and others':'')+'. Assign the correct layout before relying on the extracted data.',evidence(matches.map(({layout})=>layout)));
  let possible=strict.flatMap(layout=>{
    const unread=[];
    for(const rule of layout.recognition){
      if(rule.source!=='filename')continue;
      const matches=normalize(basename).startsWith(normalize(rule.value));
      record(layout,rule,basename,'filename',matches?'match':'different');
      if(!matches)return [];
    }
    for(const rule of layout.recognition){
      if(rule.source!=='area')continue;
      const key=keyFor(rule.box);
      if(!pdfText.has(key))pdfText.set(key,String(readText(rule.box)??'').trim());
      const value=pdfText.get(key), normalized=normalize(value);
      const state=!normalized?'unreadable':normalized===normalize(rule.value)?'match':'different';
      record(layout,rule,value,normalized?'pdf-text':'none',state);
      if(state==='different')return [];
      if(state==='unreadable')unread.push(rule);
    }
    return [{layout,unread}];
  });
  const exact=possible.filter(({unread})=>!unread.length);
  if(exact.length>1)return conflict(exact);
  if(!readOcr&&possible.some(({unread})=>unread.length))return result('waiting-ocr',null,'',evidence());
  if(readOcr){
    const verified=[];
    for(const {layout,unread} of possible){
      const unknown=[];
      let mismatch=false;
      for(const rule of unread){
        const key=keyFor(rule.box);
        if(!ocr.has(key))ocr.set(key,await readOcr(rule.box));
        const read=ocr.get(key),value=String(read?.value??read?.text??'').trim(), normalized=normalize(value);
        const state=!normalized||!Number.isFinite(read?.confidence)||read.confidence<65?'unreadable':normalized===normalize(rule.value)?'match':'different';
        record(layout,rule,value,'ocr',state);
        if(state==='different'){mismatch=true;break;}
        if(state==='unreadable')unknown.push(rule);
      }
      if(!mismatch)verified.push({layout,unread:unknown});
    }
    possible=verified;
  }
  const matched=possible.filter(({unread})=>!unread.length);
  if(matched.length>1)return conflict(matched);
  if(possible.some(({unread})=>unread.length))return result('unreadable',null,'The layout label could not be verified. Check the mapped area or assign the layout manually.',evidence(possible.map(({layout})=>layout)));
  if(matched.length===1)return result('matched',matched[0].layout,'',evidence([matched[0].layout]));
  // A single compatible layout with no identifying rules is the default.
  // Only reach this branch after EVERY specialist is definitively ruled out.
  // Never override unreadable evidence, ties, incompatible sizes or older
  // layout-identifying phrase criteria.
  if(defaults.length===1)return result('default',defaults[0],'',evidence());
  const ruleFree=eligible.filter(layout=>!layout.recognition?.length);
  if(ruleFree.length===1 && !(ruleFree[0].criteria??[]).some(criterion=>criterion.purpose!=='verify'))
    return result('default',ruleFree[0],'',evidence());
  if(ruleFree.length>1)return result('conflict',null,
    'More than one rule-free layout could be the default for this sheet size. Identify the specialist layouts or assign the correct layout manually.',evidence());
  return result('no-match',null,'No layout matches the recognition rules for this sheet. Check the area label, filename prefix and layout size, or assign the layout manually.',evidence());
}

export function parseRecognitionEvidence(raw) {
  if(!raw || !['matched','default','unreadable','no-match','conflict','manual'].includes(raw.why))return undefined;
  const clean=(v,max)=>typeof v==='string'?v.slice(0,max):'';
  const assignment=raw.why==='manual'?parseManualLayoutAssignment(raw.assignment):undefined;
  // An explicitly malformed assignment cannot be migrated as a legacy manual choice.
  if(raw.why==='manual' && Object.hasOwn(raw,'assignment') && !assignment)return undefined;
  return {why:raw.why,...(assignment?{assignment}:{}),evidence:(Array.isArray(raw.evidence)?raw.evidence:[]).slice(0,maxEvidence).flatMap(item=>{
    if(!item || !['filename','area'].includes(item.source) || !['match','different','unreadable'].includes(item.state))return [];
    return [{layout:clean(item.layout,80),source:item.source,expected:clean(item.expected,100),value:clean(item.value,200),
      method:['filename','pdf-text','ocr','none'].includes(item.method)?item.method:'none',state:item.state,
      ...(layoutRecognitionBox(item.box)?{box:Object.fromEntries(regionKeys.map(k=>[k,item.box[k]]))}:{})}];
  })};
}
