import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyPackageReadings, discoveredPackageLabel, matchDrawingPackages, packageAreaOptions, packageLookalikes, packageSearchBox, parseDrawingPackages, resolvePackageAreas } from '../src/drawing-packages.js';
import { checkRegister, parseRules } from '../src/checks.js';
import { parseSession, saveSession } from '../src/register-files.js';

test('normalises labels and deduplicates alternative phrases without losing display text', () => {
  assert.deepEqual(parseDrawingPackages([
    { name: ' Steel   frame ', phrases: ['Frame schedule', ' frame-schedule ', 'Grid S'], match: 'all', source: 'ocr', area: 'titleBlock' },
  ]), [
    { name: 'Steel frame', phrases: ['Frame schedule', 'Grid S'], match: 'all', source: 'ocr', area: 'titleBlock' },
  ]);
  assert.throws(() => parseDrawingPackages([
    { name: 'Steel', phrases: ['FRAME'] }, { name: ' STEEL ', phrases: ['BRACING'] },
  ]), /already exists/);
  assert.throws(() => parseDrawingPackages([{ name: 'Steel', phrases: [] }]), /distinct phrases/);
  assert.deepEqual(parseRules().drawingPackages, []);
});

test('a sheet can belong to multiple packages, but nearby numeric words are not the same phrase', async () => {
  const packages = parseDrawingPackages([
    { name: 'Steel', phrases: ['steel frame', 'not needed'] },
    { name: 'Level Ten', phrases: ['LEVEL 10', 'steel frame'], match: 'all' },
    { name: 'Level One', phrases: ['level 1'] },
    { name: 'Title Block', phrases: ['Level 10'], area: 'titleBlock', source: 'text' },
  ]);
  let ocrReads = 0;
  const matches = await matchDrawingPackages(packages, {
    readText: area => area === 'page' ? 'LEVEL-10\nSTEEL FRAME' : 'sheet number only',
    readOcr: () => { ocrReads++; return 'unexpected'; },
  });
  assert.deepEqual(matches, ['Steel', 'Level Ten']);
  assert.equal(ocrReads, 0);
});

test('OCR is lazy, once per region, and unavailable OCR is just an unmatched package', async () => {
  const packages = parseDrawingPackages([
    { name: 'Frame', phrases: ['primary steel'] },
    { name: 'Phase A', phrases: ['phase a'], source: 'ocr' },
    { name: 'PDF only', phrases: ['steel'], source: 'text' },
    { name: 'Title region', phrases: ['steel'], area: 'titleBlock', source: 'ocr' },
  ]);
  const seen = [];
  assert.deepEqual(await matchDrawingPackages(packages, {
    readText: () => '',
    readOcr(area) {
      seen.push(area);
      if (area === 'titleBlock') throw new Error('Could not read box');
      return 'Primary steel – Phase\nA';
    },
  }), ['Frame', 'Phase A']);
  assert.deepEqual(seen, ['page','titleBlock']);
});

test('packages and legacy verify-only phrase misses never generate drawing issues', () => {
  const legacy = { criteria: [{ required: true, purpose: 'verify', text: 'Phase A' }] };
  const row = { input: { name: 'sheet.pdf' }, values: {}, template: legacy,
    matchingText: [{ index: 0, status: 'missing' }], packages: [] };
  checkRegister([row], parseRules({ drawingPackages: [{ name: 'Phase A', phrases: ['Phase A'] }] }));
  assert.deepEqual(row.issues, []);
});


const crop = { x: .12, y: .24, width: .3, height: .08 };
const otherCrop = { x: .57, y: .7, width: .4, height: .08 };
const layoutA = { name: 'A1 title block', boxes: { title: crop, history: otherCrop },
  fields: [{ id: 'title', label: 'Drawing title' }, { id: 'revision', label: 'Revision' }] };
const layoutB = { name: 'A3 title block', boxes: { title: otherCrop }, fields: layoutA.fields };

test('mapped field options list only actual text crops and resolve per selected layout', () => {
  assert.deepEqual(packageAreaOptions([layoutA, layoutB]), [['field:title', 'Drawing title']]);
  const rules = parseRules({ drawingPackages: [{ name:'Zone A', phrases:['Zone A'], area:'field:title' }] });
  const [rule] = rules.drawingPackages;
  assert.equal(rule.area, 'field:title');
  assert.deepEqual(packageSearchBox(rule, layoutA), crop);
  assert.deepEqual(packageSearchBox(rule, layoutB), otherCrop);
  assert.equal(packageSearchBox(rule, { ...layoutA, boxes:{} }), undefined);
  assert.equal(packageSearchBox(rule, null), undefined);
  assert.equal(packageSearchBox({ ...rule, area:'field:history' }, layoutA), undefined, 'unmapped/unlisted source is not guessed');
});

test('drawn package areas persist separately per named layout with strict bounds', () => {
  const input = { name:'Steel', phrases:['Steel'], area:'custom', source:'ocr',
    regions:[{layout:layoutA.name,box:crop},{layout:layoutB.name,box:otherCrop}] };
  const [rule] = parseRules(JSON.parse(JSON.stringify({ drawingPackages:[input] }))).drawingPackages;
  assert.deepEqual(rule, { ...input, match:'any' });
  assert.deepEqual(packageSearchBox(rule, { ...layoutA, name:'a1 title block' }), crop);
  assert.deepEqual(packageSearchBox(rule, layoutB), otherCrop);
  assert.equal(packageSearchBox(rule, { ...layoutA, name:'A0 title block' }), undefined);
  assert.throws(() => parseDrawingPackages([{...input, regions:[]}]), /at least one layout/);
  assert.throws(() => parseDrawingPackages([{...input, regions:[{layout:'A1',box:{...crop,width:.99}}]}]), /valid mapped area/);
  assert.throws(() => parseDrawingPackages([{...input, regions:[{layout:'A1',box:crop},{layout:'a1',box:crop}]}]), /one valid mapped area/);
  assert.throws(() => parseDrawingPackages([{...input, area:'field:__proto__'}]), /valid Look in/);
});

test('independent custom crops read independently, shared crop OCR is cached and unavailable crops never scan the page', async () => {
  const rules = parseDrawingPackages([
    { name:'In title', phrases:['steel'], area:'field:title', source:'ocr' },
    { name:'Same region', phrases:['notes'], area:'custom', source:'auto', regions:[{layout:layoutA.name,box:crop}] },
    { name:'Elsewhere', phrases:['concrete'], area:'custom', source:'text', regions:[{layout:layoutA.name,box:otherCrop}] },
    { name:'Missing field', phrases:['steel'], area:'field:revision', source:'ocr' },
    { name:'Other layout', phrases:['steel'], area:'custom', source:'ocr', regions:[{layout:layoutB.name,box:crop}] },
  ]);
  const { resolved, boxes } = resolvePackageAreas(rules, layoutA);
  assert.deepEqual(resolved.map(rule=>rule.name), ['In title','Same region','Elsewhere']);
  assert.equal(boxes.size,2);
  let ocr=0;
  assert.deepEqual(await matchDrawingPackages(resolved,{
    readText:key=>boxes.get(key).x===otherCrop.x?'concrete':'',
    readOcr:key=>{ocr++; assert.equal(boxes.get(key).x,crop.x);return 'steel notes';},
  }), ['In title','Same region','Elsewhere']);
  assert.equal(ocr,1);
});


test('manual-only project packages are reusable labels and never request extract evidence', async () => {
  const packages = parseDrawingPackages([
    {name:' Zone A ',manualOnly:true},
    {name:'Structures',phrases:['Structural plan'],area:'page'},
  ]);
  assert.deepEqual(packages[0], {name:'Zone A',phrases:[],match:'any',source:'auto',area:'page',manualOnly:true});
  assert.deepEqual(parseDrawingPackages(packages), packages);
  assert.deepEqual(resolvePackageAreas(packages,null).resolved.map(rule => rule.name), ['Structures']);
  let reads = 0;
  assert.deepEqual(await matchDrawingPackages([packages[0]], {
    readText: () => { reads++; return 'Zone A'; }, readOcr: () => { reads++; return 'Zone A'; },
  }), []);
  assert.equal(reads,0);
  assert.throws(() => parseDrawingPackages([packages[0],{name:'zone a',phrases:['zone a']}]), /already exists/);
});

test('discovery requires one mapped source but no phrase or preset package name', () => {
  const options = { name:'Zone field', discover:true, area:'field:title' };
  const [rule] = parseDrawingPackages([options]);
  assert.deepEqual(rule, { ...options, phrases:[], match:'any', source:'auto' });
  assert.deepEqual(parseDrawingPackages([rule]), [rule]);
  assert.throws(() => parseDrawingPackages([{ ...options, area:'page' }]), /mapped field/);
  assert.throws(() => parseDrawingPackages([{ ...options, area:'custom' }]), /at least one layout/);
  assert.deepEqual(resolvePackageAreas([rule], { ...layoutA, boxes:{} }).resolved, []);
  assert.equal(discoveredPackageLabel('  Zone   A  '), 'ZONE A');
  assert.equal(discoveredPackageLabel('ZONE-A'), 'ZONE-A');
  assert.notEqual(discoveredPackageLabel('Zone 01'), discoveredPackageLabel('Zone O1'));
  for (const value of ['', '  ---  ', 'N/A', 'TBC', 'x'.repeat(81), 'ABC�']) {
    assert.equal(discoveredPackageLabel(value), '');
  }
});

test('label discovery reads native evidence first, then a bounded shared OCR read when necessary', async () => {
  const packages = parseDrawingPackages([
    {name:'Zone', discover:true, area:'field:title'},
    {name:'Zone OCR', discover:true, area:'field:title', source:'ocr'},
    {name:'Legacy matching', phrases:['Zone O1'], area:'field:title', source:'ocr'},
  ]);
  const { resolved } = resolvePackageAreas(packages, layoutA);
  let reads = 0;
  const mixed = await classifyPackageReadings(resolved, {
    readDiscoveryText: () => ({text:' Zone 01 ', source:'SHX comment'}),
    readOcr: () => { reads++; return {text:'Zone O1', confidence:92}; },
  });
  assert.deepEqual(mixed.names,['ZONE 01', 'ZONE O1', 'Legacy matching']);
  assert.deepEqual(mixed.discoveries, [
    {label:'ZONE 01',rule:'Zone',source:'SHX comment'},
    {label:'ZONE O1',rule:'Zone OCR',source:'OCR',confidence:92},
  ]);
  assert.equal(reads, 1);
  const missed = await classifyPackageReadings(resolved.slice(0, 2), {
    readDiscoveryText: () => '---',
    readOcr: () => ({text:'Zone E', confidence:35}),
  });
  assert.deepEqual(missed, {names:[], discoveries:[]});
});

test('lookalikes are advisory and source-specific, and survive review backup reading', () => {
  const makeRow = (n, label, source, rule='Zone') => ({
    input:{key:`sheet${n}`,name:`sheet${n}.pdf`,pages:1,hash:String(n).repeat(64)},
    number:1, values:{}, packages:[label], automaticPackages:[label],
    packageDiscoveries:[{label, source, rule, confidence:89}],
  });
  const rows = [
    makeRow(1,'ZONE 01','PDF text'),makeRow(2,'ZONE O1','OCR'),
    makeRow(3,'ZONE 02','PDF text'),makeRow(4,'ZONE O2','PDF text'),
    makeRow(5,'ZONE O2','OCR','Another area'),
  ];
  const raw = saveSession({inputs:rows.map(row=>row.input),rows,rules:parseRules(),templates:[]});
  const restored = parseSession(JSON.parse(JSON.stringify(raw))).rows;
  for (const row of restored) assert.equal(row.packages.length,1);
  const hints = packageLookalikes(restored);
  assert.equal(hints.length, 1);
  assert.equal(hints[0].rule, 'Zone');
  assert.deepEqual(hints[0].labels.map(label=>[label.label,label.count,label.examples[0].source]),
    [['ZONE 01',1,'PDF text'],['ZONE O1',1,'OCR']]);
  assert.deepEqual(packageLookalikes(restored.slice(0, 1)), [], 'cannot expose out-of-scope rows');
});
