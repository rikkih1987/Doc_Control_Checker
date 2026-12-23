import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTemplate } from '../src/templates.js';
import { recogniseLayout, parseLayoutRecognition, parseRecognitionEvidence, layoutSizesOverlap, defaultLayoutConflicts, layoutDefaultKind } from '../src/layout-recognition.js';
const mm=([w,h])=>({width:w*72/25.4,height:h*72/25.4});
const A1=mm([841,594]), A0=mm([1189,841]), A2=mm([594,420]);
const box={x:.7,y:.6,width:.2,height:.1}, otherBox={...box,y:.8};
const area=(value,region=box)=>({source:'area',value,box:region});
const prefix=value=>({source:'filename',value});
const layout=(name,sheetFormat,recognition=[],size)=>({name,sheetFormat,recognition,size});

test('recognition persists in a saved layout/profile but legacy geometry still has its previous shape',()=>{
  const base={version:4,name:'Test',boxes:{number:box}};
  assert.ok(!('recognition' in parseTemplate(base)));
  const parsed=parseTemplate({...base,recognition:[area(' STRUCT  '),prefix('STR-')]});
  assert.deepEqual(parseTemplate(JSON.parse(JSON.stringify(parsed))).recognition,[area('STRUCT'),prefix('STR-')]);
  assert.throws(()=>parseLayoutRecognition([area('A',{...box,x:.98})]),/area/);
  assert.throws(()=>parseLayoutRecognition([prefix('  ')]),/prefix/);
  assert.throws(()=>parseLayoutRecognition([{source:'unknown',value:'A'}]),/prefix/);
});
test('all area and prefix clues must pass exactly; filename mismatch avoids even reading the crop',async()=>{
  const target=layout('A1 structural','A1',[area('STRUCTURAL TEAM'),prefix('ST-')],A1);
  const generic=layout('Generic A1','A1');
  let reads=0;
  const matched=await recogniseLayout([generic,target],{size:A1,name:'P:\\Drawings\\st-001.pdf',readText:()=>{reads++;return '  Structural\n TEAM ';}});
  assert.equal(matched.template,target);
  assert.equal(reads,1);
  assert.equal((await recogniseLayout([generic,target],{size:A1,name:'ST-001.pdf',readText:()=> 'STRUCTURAL TEAM / CIVIL'})).template,generic);
  assert.equal((await recogniseLayout([generic,target],{size:A1,name:'ME-001.pdf',readText:()=>assert.fail('filename mismatch rules out crop read')})).why,'default');
});
test('measured size narrows recognition and cannot fall back to a recogniser on a different size',async()=>{
  const large=layout('A0','A0',[area('SAME')],A0), intended=layout('A1','A1',[area('SAME')],A1);
  const search={size:A1,readText:()=> 'SAME'};
  assert.equal((await recogniseLayout([large,intended],search)).template,intended);
  const generic=layout('A1 legacy','A1',[],A1);
  assert.deepEqual((await recogniseLayout([large,generic],search)).eligible,[generic]);
  assert.equal((await recogniseLayout([large,intended],{...search,size:A2})).why,'no-match');
  assert.equal((await recogniseLayout([generic],{size:A2})).why,'legacy');
});
test('pending area OCR defers and a shared crop is read once per sheet',async()=>{
  const target=layout('A','A1',[area('A')]), other=layout('B','A1',[area('B')]);
  assert.equal((await recogniseLayout([target,other],{size:A1})).needsOcr,true);
  let requests=0,textReads=0;
  const result=await recogniseLayout([target,other],{size:A1,readText:()=>{textReads++;return '';},
    readOcr:async()=>{requests++;return {value:'a',confidence:65};}});
  assert.equal(result.template,target);assert.equal(textReads,1);assert.equal(requests,1);
  assert.equal(result.evidence[0].method,'ocr');
  assert.deepEqual(parseRecognitionEvidence(JSON.parse(JSON.stringify(result))).evidence[0].box,box);
});
test('does not guess a tie or ignore an unreadable competing clue',async()=>{
  const target=layout('A','A1',[area('A')]), tied=layout('A again','A1',[area('A')]);
  assert.equal((await recogniseLayout([target,tied],{size:A1,readText:()=> 'A'})).why,'conflict');
  const unreadable=layout('B','A1',[area('B',otherBox)]);
  const no=await recogniseLayout([target,unreadable],{size:A1,readText:region=>region.y===box.y?'A':'',
    readOcr:async()=>({value:'B',confidence:64})});
  assert.equal(no.template,null);assert.equal(no.why,'unreadable');
});
test('a later definite native text mismatch prevents OCR on an earlier unreadable area',async()=>{
  const target=layout('A','',[area('A'),area('B',otherBox)]);
  const result=await recogniseLayout([target],{readText:region=>region.y===otherBox.y?'wrong':'',
    readOcr:()=>assert.fail('native mismatch rules out OCR')});
  assert.equal(result.why,'no-match');
});

test('default selection is restricted to one compatible rule-free layout after definite mismatch',async()=>{
  const civils=layout('Civils','A1',[area('CIVILS')],A1);
  const fallback=layout('Default','A1',[],A1);
  const alternate=layout('Default A0','A0',[],A0);
  const options={size:A1,readText:()=> 'STANDARD'};
  const result=await recogniseLayout([civils,fallback,alternate],options);
  assert.equal(result.template,fallback);
  assert.equal(result.why,'default');
  assert.equal(parseRecognitionEvidence(result).why,'default');
  assert.equal(result.evidence[0].state,'different');
  assert.equal((await recogniseLayout([civils,fallback],{...options,readText:()=> 'CIVILS'})).template,civils);
  assert.equal((await recogniseLayout([civils,fallback],{...options,readText:()=> ''})).why,'waiting-ocr');
  assert.equal((await recogniseLayout([civils,fallback],{...options,readText:()=> '',readOcr:async()=>({value:'STANDARD',confidence:62})})).why,'unreadable');
  assert.equal((await recogniseLayout([civils,fallback],{...options,readText:()=> '',readOcr:async()=>({value:'STANDARD',confidence:88})})).template,fallback);
  assert.equal((await recogniseLayout([civils,fallback,layout('Another default','A1')],options)).why,'conflict');
  assert.equal((await recogniseLayout([civils,alternate],options)).why,'no-match');
  assert.equal((await recogniseLayout([civils,{...fallback,criteria:[{purpose:'identify',required:true}]}],options)).why,'no-match');
  assert.equal((await recogniseLayout([civils,layout('Civil duplicate','A1',[area('CIVILS')]),fallback],{...options,readText:()=> 'CIVILS'})).why,'conflict');
});

test('explicit defaults persist, including format, and never identify a specialist by default',async()=>{
  const base={version:4,name:'Default',boxes:{number:box},sheetFormat:'A1',defaultLayout:true};
  const fallback=parseTemplate(JSON.parse(JSON.stringify(parseTemplate(base))));
  assert.equal(fallback.defaultLayout,true);
  assert.throws(()=>parseTemplate({...base,recognition:[prefix('C-')]}),/default layout cannot/i);
  assert.throws(()=>parseTemplate({...base,criteria:[{text:'CIVILS',scope:'page',purpose:'layout'}]}),/default layout cannot/i);
  const specialist=layout('Civil','A1',[area('CIVILS')],A1);
  const differentSize={...layout('A0 default','A0',[],A0),defaultLayout:true};
  assert.equal(layoutDefaultKind(fallback,[fallback,specialist]),'explicit');
  assert.equal(layoutDefaultKind(layout('Old default','A1',[],A1),[specialist]),'automatic');
  assert.equal((await recogniseLayout([fallback,specialist,differentSize],{size:A1,readText:()=> 'CIVILS'})).template,specialist);
  assert.equal((await recogniseLayout([fallback,specialist,differentSize],{size:A1,readText:()=> 'GENERAL'})).template,fallback);
  assert.equal((await recogniseLayout([fallback,specialist,differentSize],{size:A1,readText:()=> ''})).why,'waiting-ocr');
  assert.equal((await recogniseLayout([fallback,specialist],{size:A1,readText:()=> '',readOcr:async()=>({value:'GENERAL',confidence:60})})).why,'unreadable');
  assert.equal((await recogniseLayout([fallback,specialist],{size:A2})).why,'no-match');
  assert.equal((await recogniseLayout([differentSize,fallback],{size:A0})).template,differentSize);
  assert.equal((await recogniseLayout([fallback],{size:A1})).template,fallback);
  assert.equal((await recogniseLayout([fallback],{})).why,'unreadable');
  const extra=layout('Unconfigured A1','A1',[],A1);
  assert.equal((await recogniseLayout([fallback,specialist,extra],{size:A1,readText:()=> 'GENERAL'})).why,'conflict');
  assert.equal((await recogniseLayout([fallback,specialist,{...extra,defaultLayout:true}],{size:A1,readText:()=> 'GENERAL'})).why,'conflict');
});
test('default collision considers standard formats, rotation, custom sizes, and unrestricted layouts',()=>{
  const landscape={...layout('A1 L','A1',[],A1),defaultLayout:true};
  const portrait={...layout('A1 P','A1',[],{width:A1.height,height:A1.width}),defaultLayout:true};
  const alternate={...layout('A0 L','A0',[],A0),defaultLayout:true};
  assert.equal(layoutSizesOverlap(landscape,portrait),false);
  assert.equal(layoutSizesOverlap(landscape,alternate),false);
  assert.equal(layoutSizesOverlap(landscape,layout('A1 unspecified orientation','A1')),true);
  const any=layout('Any','',[],null);
  assert.deepEqual(defaultLayoutConflicts(any,[landscape,portrait,alternate]),[landscape,portrait,alternate]);
  assert.equal(layoutSizesOverlap(layout('custom near A1','',[],{width:A1.width*1.025,height:A1.height*1.025}),landscape),true);
});
