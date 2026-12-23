import test from 'node:test';
import assert from 'node:assert/strict';
import {layoutSetupMap,layoutSetupEntries,updateLayoutSetup} from '../src/layout-setup-drawings.js';
const layouts=[{name:'A0 Civil'},{name:'A1 Mechanical'}];
const a={name:'civil.pdf',page:1,data:'YQ=='}, b={name:'mechanical.pdf',page:2,data:'Yg=='};
test('each layout maps its own independent setup PDF, rename and removal',()=>{
  const map=layoutSetupMap([{layout:layouts[0].name,drawing:a},{layout:layouts[1].name,drawing:b}],layouts);
  assert.deepEqual(layoutSetupEntries(map,layouts).map(x=>x.drawing),[a,b]);
  updateLayoutSetup(map,'A0 Civil','A0 Civils',a);
  assert.equal(map.has('A0 Civil'),false);
  assert.equal(map.get('A0 Civils').drawing,a);
  assert.equal(map.get('A1 Mechanical').drawing,b);
  updateLayoutSetup(map,'A1 Mechanical','A1 Mechanical',null,{remove:true});
  assert.equal(map.size,1);
});
test('invalid associations are ignored and missing published PDF pointer survives',()=>{
  const pointer={name:'missing.pdf',page:1,hash:'0'.repeat(64)};
  const map=layoutSetupMap([{layout:'other',drawing:a},{layout:'A0 Civil',example:pointer}],layouts);
  updateLayoutSetup(map,'A0 Civil','A0 Civil renamed',undefined);
  assert.equal(map.get('A0 Civil renamed').example,pointer);
  updateLayoutSetup(map,'A0 Civil renamed','A0 Civil renamed',undefined,{remove:true});
  assert.equal(map.size,0);
});
