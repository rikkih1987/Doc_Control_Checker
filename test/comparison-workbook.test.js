import assert from 'node:assert/strict';
import test from 'node:test';
import ExcelJS from 'exceljs';
import { createReferenceComparisonWorkbook,createPreviousComparisonWorkbook } from '../src/comparison-workbook.js';
import { compareAgainstReference } from '../src/reference-comparison.js';
import { comparePreviousSubmission } from '../src/previous-submission-comparison.js';

const row=(number,revision,hash='a'.repeat(64))=>({
  input:{key:number,name:number+'.pdf',hash,pages:1},number:1,template:{},
  values:{number:{value:number},revision:{value:revision}},pendingOcr:[],
});
const coverage={label:'Incomplete',pending:1,failed:1,unidentified:0,incomplete:true,
  items:[{stage:'Extraction',file:'A-007.pdf',page:1,reason:'Timed out'},{excluded:true,stage:'PDF load',file:'EXCLUDED.pdf',reason:'Not applicable',note:'Approved exclusion'}],
  sharedExport:{status:'DRAFT · last synced snapshot',pack:'Fixture / v1',synced:'2026-12-24T09:00:00Z',actor:'Example'},
};
function values(sheet){return sheet.getRows(1,sheet.rowCount).map(r=>r.values.slice(1));}
async function roundTrip(workbook){
  const reloaded=new ExcelJS.Workbook();await reloaded.xlsx.load(await workbook.xlsx.writeBuffer());return reloaded;
}

test('reference comparison workbook exposes outcome counts, all fields, coverage details and scoped metadata',async()=>{
  const {drawings}=compareAgainstReference([row('A-001','01'),row('A-002','P01')],[
    {number:'A-001',revision:'01',sourceRow:3},{number:'A-002',revision:'P02',sourceRow:4},{number:'A-003',revision:'P01',sourceRow:5},
  ],1,undefined,[],true);
  const workbook=await roundTrip(createReferenceComparisonWorkbook(drawings,coverage,{source:'Test.xlsx',worksheet:'Index',headerRow:2,firstRow:3,registerScopeHeading:'Discipline',registerScopeValues:['A','S'],readAt:'2026-12-24T09:00:00Z'}));
  assert.deepEqual(workbook.worksheets.map(s=>s.name),['Summary','Drawing details','Field details','Similar references','Processing details']);
  assert.ok(values(workbook.getWorksheet('Summary')).some(r=>r[0]==='Scope value'&&r[1]==='A'));
  assert.ok(values(workbook.getWorksheet('Summary')).some(r=>r[0]==='Partial match'&&r[1]===1&&r[2]===0&&r[3]===1));
  assert.ok(values(workbook.getWorksheet('Summary')).some(r=>r[0]==='Not yet verified'&&r[1]===0&&r[2]===1&&r[3]===1));
  const sheet=workbook.getWorksheet('Field details');
  assert.equal(sheet.rowCount,7);
  assert.equal(sheet.views[0].xSplit,2);
  assert.equal(sheet.views[0].ySplit,1);
  assert.equal(sheet.autoFilter,'A1:J7');
  const mismatch=sheet.getRows(2,6).find(r=>r.getCell(2).value==='Values differ');
  assert.equal(mismatch.getCell(4).value,'P02');
  assert.equal(mismatch.getCell(5).value,'P01');
  assert.equal(mismatch.getCell(5).fill.fgColor.argb,'FFFBE5E8');
  const leading=sheet.getRows(2,6).find(r=>r.getCell(1).value==='A-001'&&r.getCell(3).value==='Revision');
  assert.equal(leading.getCell(4).value,'01');
  assert.equal(leading.getCell(5).numFmt,'@');
  const skipped=values(workbook.getWorksheet('Processing details'));
  assert.deepEqual(skipped[1].slice(0,5),['Unresolved','Extraction','A-007.pdf',1,'Timed out']);
  assert.equal(skipped[2][5],'Approved exclusion');
  assert.ok(values(workbook.getWorksheet('Summary')).some(r=>r[0]==='Export status'&&r[1]===coverage.sharedExport.status));
});

test('previous worksheet keeps one row per changed or unchanged comparable field and limits coverage to supplied scope',async()=>{
  const record={id:'record-001',name:'Stage 2',actor:'Reviewer',purpose:'QA',completedAt:'2026-12-24T09:00:00Z',
    drawings:[{number:'A-001',revision:'P01',hash:'b'.repeat(64),page:1,filename:'A-001-old.pdf'},{number:'A-002',revision:'P01',hash:'b'.repeat(64),page:1}]};
  const comparison=comparePreviousSubmission([row('A-001','P02')],record,{incomplete:true,fullScope:false});
  const scoped={...coverage,items:[coverage.items[0]]};
  const workbook=await roundTrip(createPreviousComparisonWorkbook(comparison,record,scoped));
  assert.deepEqual(workbook.worksheets.map(s=>s.name),['Summary','Drawing details','Field details','Processing details']);
  const draws=values(workbook.getWorksheet('Drawing details'));
  assert.equal(draws.length,2);
  assert.equal(draws[1][1],'Revised');
  const fields=values(workbook.getWorksheet('Field details'));
  assert.ok(fields.some(r=>r[1]==='Changed'&&r[2]==='Revision'&&r[3]==='P01'&&r[4]==='P02'));
  assert.ok(fields.some(r=>r[1]==='Unchanged'&&r[2]==='Drawing number'));
  assert.ok(values(workbook.getWorksheet('Summary')).some(r=>r[0]==='Export scope'&&r[1].includes('review scope')));
  assert.equal(workbook.getWorksheet('Processing details').rowCount,2);
});
