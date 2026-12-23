import test from 'node:test';
import assert from 'node:assert/strict';
import { AUTOMATIC_LAYOUT, manualLayoutAssignment, resolveManualLayout } from '../src/manual-layout.js';
import { parseRecognitionEvidence } from '../src/layout-recognition.js';

const hash='a'.repeat(64);
const source={input:{hash,name:'A-001.pdf'},number:1};
const old={name:'Default',boxes:{number:{x:.1,y:.1}}};
const updated={name:'Default',boxes:{number:{x:.15,y:.1}}};
const specialist={name:'Civils',boxes:{number:{x:.7,y:.2}}};

test('an explicit assignment survives parsing and uses the latest named layout on re-extraction',()=>{
  const chosen=resolveManualLayout(source,[],old);
  assert.deepEqual(chosen.recognition.assignment,{name:'Default',hash,number:1});
  const row={...source,template:old,layoutRecognition:parseRecognitionEvidence(JSON.parse(JSON.stringify(chosen.recognition)))};
  const next=resolveManualLayout(row,[updated,specialist]);
  assert.equal(next.template,updated);
  assert.deepEqual(next.recognition,chosen.recognition);
  const missing=resolveManualLayout(row,[specialist]);
  assert.equal(missing.template,null);
  assert.match(missing.warning,/no longer available/);
  assert.deepEqual(missing.recognition.assignment,chosen.recognition.assignment);
  assert.equal(resolveManualLayout(row,[updated,specialist],AUTOMATIC_LAYOUT),null);
  assert.equal(resolveManualLayout(row,[updated,specialist],specialist).recognition.assignment.name,'Civils');
});
test('manual choices are scoped to the exact PDF hash and page, not a filename, fresh submission or corrected version',()=>{
  const chosen=resolveManualLayout(source,[],old);
  const row={...source,template:old,layoutRecognition:chosen.recognition};
  assert.equal(resolveManualLayout({...row,input:{...source.input,hash:'b'.repeat(64)}},[updated,specialist]),null);
  assert.equal(resolveManualLayout({...row,number:2},[updated,specialist]),null);
  assert.equal(resolveManualLayout({...source},[updated,specialist]),null);
  assert.equal(resolveManualLayout({...source,template:old,layoutRecognition:{why:'matched',evidence:[]}},[updated,specialist]),null);
});
test('older explicit manual decisions migrate; malformed new assignments do not become old-style pins',()=>{
  const row={...source,template:old,layoutRecognition:{why:'manual',evidence:[]}};
  assert.deepEqual(manualLayoutAssignment(row),{name:'Default',hash,number:1});
  assert.equal(resolveManualLayout(row,[updated,specialist]).template,updated);
  const invalid={why:'manual',evidence:[],assignment:{name:'Default',hash:'invalid',number:1}};
  assert.equal(parseRecognitionEvidence(invalid),undefined);
  assert.equal(manualLayoutAssignment({...row,layoutRecognition:invalid}),undefined);
});
