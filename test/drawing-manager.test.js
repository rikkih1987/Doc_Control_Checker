import assert from 'node:assert/strict';
import test from 'node:test';
import { combinePackageNames, drawingManagerRows, filterDrawingManagerRows, setAutomaticPackages } from '../src/drawing-manager-model.js';
import { parseSession, saveSession } from '../src/register-files.js';

const inputFor = (key, name, more={}) => ({key,name,path:'Subfolder/'+name,hash:'a'.repeat(64),pages:1,...more});

test('manual packages are additive, case-insensitive, and survive a refresh of automatic packages', () => {
  const input = inputFor('one','S-101.pdf',{manualPackages:['Zone A','Structures']});
  const row = {input,number:1};
  setAutomaticPackages(row,['structures','Steel']);
  assert.deepEqual(row.packages,['structures','Steel','Zone A']);
  input.manualPackages = ['Zone A'];
  setAutomaticPackages(row,row.automaticPackages);
  assert.deepEqual(row.packages,['structures','Steel','Zone A']);
  setAutomaticPackages(row,[]);
  assert.deepEqual(row.packages,['Zone A']);
  assert.deepEqual(combinePackageNames(['  Zone  A ', null,'zone a','', 'long'.repeat(40)]),['Zone A']);
});

test('backup round trip keeps pre-extraction assignments and separate automatic matches', () => {
  const input = inputFor('one','S-101.pdf',{manualPackages:['Zone A']});
  const pending = inputFor('two','S-102.pdf',{manualPackages:['Area B']});
  const row = {input,number:1,values:{}};
  setAutomaticPackages(row,['Structures']);
  const restored = parseSession(JSON.parse(JSON.stringify(saveSession({inputs:[input,pending],rows:[row],rules:{},templates:[]}))));
  assert.deepEqual(restored.inputs[1].manualPackages,['Area B']);
  assert.deepEqual(restored.rows[0].automaticPackages,['Structures']);
  assert.deepEqual(restored.rows[0].packages,['Structures','Zone A']);
  setAutomaticPackages(restored.rows[0],[]);
  assert.deepEqual(restored.rows[0].packages,['Zone A']);
});

test('drawing manager searches and filters thousands of entries without mixing intake failures into selections', () => {
  const inputs = Array.from({length:5000},(_, i) => inputFor('input'+i,'drawing'+i+'.pdf'));
  const input = inputs[4567];
  input.manualPackages = ['Zone A'];
  const row = {input,number:1,values:{number:{value:'STR-198'}}};
  setAutomaticPackages(row,['Structures']);
  const items = drawingManagerRows(inputs,new Map(inputs.map(input => [input.key,true])),[row],[
    {stage:'Load',file:'bad.pdf',reason:'Cannot read PDF.'}
  ],name => name === 'drawing3.pdf' ? 'Use the project filename format.' : '');
  assert.equal(items.length,5001);
  assert.deepEqual(filterDrawingManagerRows(items,'subfolder STR-198','Extracted',':ZONE A').map(row => row.input),[input]);
  assert.equal(filterDrawingManagerRows(items,'','',':none').length,4999);
  assert.equal(filterDrawingManagerRows(items,'','Filename issue','')[0].label,'drawing3.pdf');
  assert.equal(filterDrawingManagerRows(items,'cannot read','Skipped at intake','')[0].input,undefined);
});
