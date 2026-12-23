import assert from 'node:assert/strict';
import test from 'node:test';
import { captureFields, parseRules } from '../src/checks.js';
import { profilePreflight, setupFieldReadiness } from '../src/profile-preflight.js';
const box={x:.1,y:.2,width:.2,height:.15}, otherBox={...box,x:.5};
const firstMilestone='field-11111111-1111-4111-8111-111111111111', secondMilestone='field-22222222-2222-4222-8222-222222222222';
const layout=(name,options={})=>({name,boxes:{},fields:captureFields,...options});
const parse=drawingChecks=>parseRules({drawingChecks});
const prefix=value=>({source:'filename',value}), label=(value,area=box)=>({source:'area',value,box:area});
test('preflight understands metadata-only checks, optional revision sequences and the drawing number needed for duplicates',()=>{
  const r=profilePreflight([layout('Structures')],parse([
    {field:'pdfPages',kind:'singlePage'},{field:'pdfSize',kind:'required'},
    {field:'filename',kind:'mask',values:['@-###']},{field:'revision',kind:'revisionSequence'},
    {field:'number',kind:'unique'},
  ]));
  assert.deepEqual(r.layouts[0].checks.map(c=>[c.index,c.missing.map(x=>x.key)]),[[0,[]],[1,[]],[2,[]],[4,['number']]]);
  assert.equal(r.missingCount,1);
});
test('maps compound custom dependencies even when the same custom name has different capture IDs',()=>{
  const checks=parse([
    {field:'revision',kind:'revisionFormat',revisionFormat:{mode:'field',source:'custom:MILESTONE',stages:{decimal:['PRE-IFC']}}},
    {field:'filename',kind:'filenameComposition',filenameParts:[{field:'number'},{field:'custom:MILESTONE',separator:'-'}]},
    {field:'history',kind:'historyRevision'},{field:'filename',kind:'filenameRevision'},
  ]);
  const a=layout('A3',{boxes:{number:box,revision:box,history:box,[firstMilestone]:box},fields:[...captureFields,{id:firstMilestone,label:'Milestone'}]});
  const b=layout('A1',{boxes:{number:box,[secondMilestone]:otherBox},fields:[...captureFields,{id:secondMilestone,label:'Milestone'}]});
  const r=profilePreflight([a,b],checks);
  assert.equal(r.layouts[0].missingCount,0);
  assert.deepEqual(r.layouts[1].checks.map(c=>c.missing.map(item=>item.key)),[['revision'],[],['history','revision'],['revision']]);
});
test('presence needs a capture area and reference; printed size needs a print field',()=>{
  const checks=parse([{field:'keyPlanPresence',kind:'exists'},{field:'northArrow',kind:'exists'},{field:'sheetSize',kind:'printedSize'}]);
  const a=layout('A',{boxes:{keyPlanPresence:box},presenceReferences:{northArrow:'reference'}});
  const r=profilePreflight([a],checks);
  assert.match(r.layouts[0].checks[0].missing[0].reason,/save a reference image/i);
  assert.match(r.layouts[0].checks[1].missing[0].reason,/map the capture area/i);
  assert.equal(r.layouts[0].checks[2].missing[0].key,'sheetSize');
  assert.equal(r.missingCount,3);
});
test('same-size layouts warn for overlap, not mutually exclusive rules',()=>{
  const risks=(a,b)=>profilePreflight([layout('a',{sheetFormat:'A3',recognition:a}),layout('b',{sheetFormat:'A3',recognition:b})]).recognitionRisks;
  assert.deepEqual(risks([], [prefix('S-')]),[]);
  assert.equal(risks([], [])[0].code,'recognition-missing');
  assert.equal(risks([prefix('S-')],[prefix('s-100')])[0].code,'recognition-overlap');
  assert.equal(risks([label('Structural')],[prefix('S-')])[0].code,'recognition-overlap');
  assert.equal(risks([label('Structural')],[label('Mechanical',otherBox)])[0].code,'recognition-overlap');
  assert.deepEqual(risks([label('Structural')],[label('Mechanical')]),[]);
});
test('different page sizes or orientations are not same-size recognition risks',()=>{
  const a=layout('A1',{size:{width:841,height:594},sheetFormat:'A1'});
  const b=layout('A0',{sheetFormat:'A0'});
  const c=layout('Portrait',{size:{width:594,height:841},sheetFormat:'A1'});
  assert.deepEqual(profilePreflight([a,b,c]).recognitionRisks,[]);
});


test('setup readiness tests distinct applied dependencies, including set-wide unique number',()=>{
  const a=layout('A1',{boxes:{number:box,title:box,[firstMilestone]:box},
    fields:[...captureFields,{id:firstMilestone,label:'Milestone'}]});
  const rules=parse([{field:'number',kind:'unique'},{field:'title',kind:'required'},
    {field:'filename',kind:'filenameComposition',filenameParts:[{field:'number'},{field:'custom:MILESTONE',separator:'-'}]}]);
  const row={template:a,input:{name:'S-01.pdf',pages:1},values:{
    number:{value:'S-01',source:'PDF text'},
    title:{value:'',source:'PDF text missing'},
    [firstMilestone]:{value:'PRE-IFC',source:'OCR · 85%',review:true}}};
  assert.deepEqual(setupFieldReadiness(a,rules,row).map(field=>[field.key,field.state]),
    [['number','readable'],['title','missing'],['filename','readable'],['custom:MILESTONE','verify']]);
  assert.deepEqual(setupFieldReadiness(a,rules,{...row,template:layout('B')}),[]);
  const noBoxes=layout('A1');
  assert.equal(setupFieldReadiness(noBoxes,rules,{...row,template:noBoxes})[0].state,'missing');
});
test('setup readiness distinguishes PDF metadata, revision and graphical reads',()=>{
  const a=layout('A1',{boxes:{history:box,sheetSize:box,keyPlanPresence:box},
    presenceReferences:{keyPlanPresence:'reference'}});
  const rules=parse([{field:'pdfPages',kind:'singlePage'},{field:'pdfSize',kind:'required'},
    {field:'sheetSize',kind:'printedSize'},{field:'history',kind:'required'},{field:'keyPlanPresence',kind:'exists'}]);
  const row={template:a,input:{name:'test.pdf',pages:1},values:{},sheetSize:{pdf:{width:841,height:594},printed:{code:'A1',source:'PDF text'}},
    presence:{keyPlanPresence:{status:'uncertain'}},history:{source:'OCR could not read a revision row'}};
  assert.deepEqual(setupFieldReadiness(a,rules,row).map(field=>[field.key,field.state]),
    [['pdfPages','readable'],['pdfSize','readable'],['sheetSize','readable'],['history','missing'],['keyPlanPresence','verify']]);
});

test('preflight explicitly warns when a default overlaps another default or an unidentified specialist',()=>{
  const area={x:.1,y:.1,width:.2,height:.2};
  const a={name:'Default A1',sheetFormat:'A1',defaultLayout:true,boxes:{number:area}};
  const b={name:'Civil A1',sheetFormat:'A1',boxes:{number:area}};
  const c={name:'Default A0',sheetFormat:'A0',defaultLayout:true,boxes:{number:area}};
  assert.equal(profilePreflight([a,c],{}).recognitionRisks.length,0);
  const missing=profilePreflight([a,b],{}).recognitionRisks;
  assert.equal(missing[0].code,'recognition-missing');
  assert.match(missing[0].reason,/non-default layout/);
  assert.equal(profilePreflight([a,{...b,defaultLayout:true}],{}).recognitionRisks[0].code,'default-overlap');
  assert.equal(profilePreflight([a,{...b,recognition:[{source:'filename',value:'C-'}]}],{}).recognitionRisks.length,0);
});
