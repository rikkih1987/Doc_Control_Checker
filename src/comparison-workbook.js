import ExcelJS from 'exceljs';
import { drawingOutcomes, fieldOutcomes, explainDrawingDifference } from './reference-comparison.js';
import { submissionOutcomes } from './previous-submission-comparison.js';
import { download } from './templates.js';

const xlsxType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const palette = {
  matches: ['FFE0F1E7','FF216443'], inconsistent: ['FFFBE5E8','FF9E252E'],
  'not-found': ['FFFCECCF','FF814C11'], review: ['FFE8EEF3','FF46596B'],
  neutral: ['FFF2F5F6','FF4D6065'],
};
const header = {type:'pattern',pattern:'solid',fgColor:{argb:'FF193A3A'}};
const band = {type:'pattern',pattern:'solid',fgColor:{argb:'FFF4F8F7'}};
const styleByLabel = new Map([
  ...Object.values(drawingOutcomes).map(({label,group})=>[label,group]),
  ...Object.values(fieldOutcomes).map(({label,group})=>[label,group]),
  ...Object.entries(submissionOutcomes).map(([key,label])=>[label,{
    new:'review',revised:'matches',unchanged:'matches',changed:'inconsistent',missing:'not-found',review:'review',
  }[key]]),
  ['Changed','inconsistent'],['Unchanged','matches'],['Excluded','neutral'],['Unresolved','inconsistent'],
]);
function tint(cell, key) {
  const [bg,fg]=palette[key] ?? palette.neutral;
  cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:bg}};
  cell.font={name:'Calibri',size:11,bold:true,color:{argb:fg}};
}
function sectionTitle(sheet,label) {
  const row=sheet.addRow([label]);
  sheet.mergeCells(row.number,1,row.number,4);
  row.height=22;row.getCell(1).fill=header;
  row.getCell(1).font={name:'Calibri',bold:true,size:12,color:{argb:'FFFFFFFF'}};
  row.getCell(1).alignment={vertical:'middle'};
}
function summarySheet(workbook, title, definition) {
  const sheet=workbook.addWorksheet('Summary',{views:[{showGridLines:false}]});
  [39,28,26,54].forEach((width,i)=>sheet.getColumn(i+1).width=width);
  sheet.mergeCells('A1:D1');
  sheet.getCell('A1').value=title;
  sheet.getCell('A1').fill=header;
  sheet.getCell('A1').font={name:'Calibri',size:19,bold:true,color:{argb:'FFFFFFFF'}};
  sheet.getCell('A1').alignment={vertical:'middle'};
  sheet.getRow(1).height=36;
  sheet.mergeCells('A2:D2');sheet.getCell('A2').value=definition;
  sheet.getCell('A2').font={name:'Calibri',italic:true,size:11,color:{argb:'FF405B5B'}};
  sheet.getCell('A2').alignment={wrapText:true,vertical:'middle'};sheet.getRow(2).height=31;
  sheet.addRow([]);
  return sheet;
}
function summaryRow(sheet,label,value,detail='',kind) {
  const row=sheet.addRow([label,value,detail]);
  sheet.mergeCells(row.number,3,row.number,4);
  row.height=Math.max(20,Math.min(70,Math.ceil(Math.max(String(value??'').length/28,String(detail).length/75))*14+6));
  row.getCell(1).font={name:'Calibri',size:11,bold:true};
  row.getCell(2).font={name:'Calibri',size:12,bold:true};
  row.getCell(3).font={name:'Calibri',size:11,color:{argb:'FF405B5B'}};
  row.alignment={wrapText:true,vertical:'middle'};
  if(kind)tint(row.getCell(2),kind);
  if(row.number%2===0)row.getCell(1).fill=band;
}
function summaryCounts(sheet,label,counts,labels, splitCounts) {
  sheet.addRow([]);sectionTitle(sheet,label);
  const row=sheet.addRow(splitCounts ? ['Outcome','Current drawings','Reference-only records','Total records'] : ['Outcome','Count','','']);
  row.height=23;row.font={name:'Calibri',size:11,bold:true};row.fill=band;
  for(const [key,name] of Object.entries(labels)) {
    const r=sheet.addRow(splitCounts?[name,splitCounts[key].current,splitCounts[key].reference,counts[key]]:[name,counts[key] ?? 0]);
    r.height=22;r.alignment={vertical:'middle'};tint(r.getCell(1),styleByLabel.get(name));
    for(let index=2;index<=(splitCounts?4:2);index++) {
      r.getCell(index).font={name:'Calibri',size:12,bold:true};
      r.getCell(index).alignment={horizontal:'center',vertical:'middle'};
    }
  }
}
function coverageSummary(sheet,coverage,fullScope,provisional=false) {
  const processing=coverage?.unidentified?'Incomplete · unidentified drawings':coverage?.label??'Unknown';
  sheet.addRow([]);sectionTitle(sheet,'Processing coverage');
  summaryRow(sheet,'Coverage',processing,provisional?'Comparison is provisional; unresolved or unidentified drawings can affect unmatched results.':'Coverage does not determine QA approval.',coverage?.incomplete||coverage?.unidentified||provisional?'inconsistent':'matches');
  summaryRow(sheet,'Pages awaiting extraction',coverage?.pending??0,'Whole drawing set');
  summaryRow(sheet,'Unresolved skips',coverage?.failed??0,'Whole drawing set');
  if(coverage?.unidentified!==undefined)summaryRow(sheet,'Unidentified drawings',coverage.unidentified,'Whole drawing set');
  summaryRow(sheet,'Listed processing items',coverage?.items?.length??0,fullScope?'See Processing details.':'Only permitted items are listed in Processing details; counts refer to the whole drawing set.');
  if(coverage?.sharedExport) {
    sheet.addRow([]);sectionTitle(sheet,'Shared review export');
    const info=coverage.sharedExport;
    summaryRow(sheet,'Export status',info.status,info.final?'Snapshot verified as of the recorded timestamp.':'Draft working copy; not an issue sign-off.','review');
    summaryRow(sheet,'Shared pack',info.pack);
    summaryRow(sheet,'Last synced (UTC)',info.synced);
    summaryRow(sheet,'Exported by (self-declared)',info.actor);
  }
}
function table(workbook,name,headings,rows,widths,{outcomes=[],valueColumns=[],freeze=2}={}) {
  const sheet=workbook.addWorksheet(name,{views:[{state:'frozen',xSplit:freeze,ySplit:1,showGridLines:false}]});
  sheet.addRow(headings);
  sheet.addRows(rows);
  for(let i=0;i<headings.length;i++)sheet.getColumn(i+1).width=widths[i]??24;
  const top=sheet.getRow(1);top.height=30;top.font={name:'Calibri',size:11,bold:true,color:{argb:'FFFFFFFF'}};
  top.fill=header;top.alignment={wrapText:true,vertical:'middle'};
  sheet.autoFilter={from:{row:1,column:1},to:{row:Math.max(1,sheet.rowCount),column:headings.length}};
  for(let i=2;i<=sheet.rowCount;i++) {
    const row=sheet.getRow(i);row.height=31;
    row.alignment={vertical:'middle',wrapText:true};
    if(i%2===0)row.fill=band;
    for(const column of outcomes) {
      const c=row.getCell(column),kind=styleByLabel.get(c.text);
      if(kind)tint(c,kind);
    }
    const status=row.getCell(outcomes[0]??1).text;
    if(styleByLabel.get(status)==='inconsistent')for(const column of valueColumns)tint(row.getCell(column),'inconsistent');
    // Preserve identifiers, revision leading zeros and values exactly as strings.
    for(const column of valueColumns)row.getCell(column).numFmt='@';
  }
  return sheet;
}
function processingSheet(workbook,coverage) {
  table(workbook,'Processing details',['Status','Stage','PDF or folder','Page','Details','Exclusion reason'],
    (coverage?.items??[]).map(item=>[item.excluded?'Excluded':'Unresolved',item.stage,item.file,item.page??'',item.reason,item.note??'']),
    [17,20,48,9,58,42],{outcomes:[1],freeze:2});
}
const countKinds=(items,labels)=>Object.fromEntries(Object.keys(labels).map(key=>[key,items.filter(item=>item.kind===key).length]));

export function createReferenceComparisonWorkbook(drawings,coverage,{source='',worksheet='',headerRow,firstRow,lastRow,readAt,registerScopeHeading='',registerScopeValues=[],fullScope=true}={}) {
  const workbook=new ExcelJS.Workbook();
  const summary=summarySheet(workbook,'Reference register comparison','Comparison is based on paired drawing numbers; a match is not drawing QA approval. Use the detailed tabs to filter individual outcomes.');
  sectionTitle(summary,'Comparison context');
  summaryRow(summary,'Reference register',source||'Saved reference register');
  if(worksheet)summaryRow(summary,'Mapped worksheet',worksheet,'Header row '+(headerRow??'—')+' · Data rows '+(firstRow??'—')+' to '+(lastRow??'end'));
  if(readAt)summaryRow(summary,'Reference read (UTC)',readAt);
  summaryRow(summary,'Register scope',registerScopeHeading||'No additional register scope');
  // A separate line per selected register scope avoids a huge wrapping cell.
  for(const value of registerScopeValues)summaryRow(summary,'Scope value',value);
  summaryRow(summary,'Export scope',fullScope?'Comparison drawing set':'Assigned / current review scope',fullScope?'All comparison records, independent of search and active filters.':'Current review scope only; unrelated reference-only records are omitted.');
  const counts=countKinds(drawings,drawingOutcomes);
  const split=Object.fromEntries(Object.keys(drawingOutcomes).map(key=>[key,{current:0,reference:0}]));
  for(const item of drawings)split[item.kind][item.row?'current':'reference']++;
  summaryRow(summary,'Submitted drawings',drawings.filter(item=>item.row).length);
  summaryRow(summary,'Paired (complete or partial)',counts.complete+counts.partial);
  summaryRow(summary,'Total comparison records',drawings.length);
  summaryCounts(summary,'Drawing outcomes',counts,Object.fromEntries(Object.entries(drawingOutcomes).map(([key,value])=>[key,value.label])),split);
  const fieldCounts=Object.fromEntries(Object.keys(fieldOutcomes).map(key=>[key,0]));
  for(const item of drawings)for(const field of item.checks)fieldCounts[field.kind]++;
  summaryCounts(summary,'Mapped field outcomes',fieldCounts,Object.fromEntries(Object.entries(fieldOutcomes).map(([key,value])=>[key,value.label])));
  coverageSummary(summary,coverage,fullScope,Boolean(coverage?.incomplete||coverage?.unidentified));
  table(workbook,'Drawing details',['Drawing number','Drawing result','Fields matched','Total mapped fields','Reference row','Source PDF','Page','Details'],
    drawings.map(item=>[item.number,drawingOutcomes[item.kind].label,
      ['complete','partial'].includes(item.kind)?item.matched:'',item.checks.length,item.reference?.sourceRow??'',item.row?.input.name??'',item.row?.number??'',item.detail]),
    [29,24,15,17,14,38,9,51],{outcomes:[2]});
  table(workbook,'Field details',['Drawing number','Field result','Mapped field','Expected (reference register)','Extracted (reviewed PDF value)','Drawing result','Reference row','Source PDF','Page','Details'],
    drawings.flatMap(item=>item.checks.map(check=>[item.number,fieldOutcomes[check.kind].label,check.label,check.expected,check.extracted,
      drawingOutcomes[item.kind].label,item.reference?.sourceRow??'',item.row?.input.name??'',item.row?.number??'',check.uncertain?'Reading requires verification. '+item.detail:item.detail])),
    [29,21,23,34,34,24,14,38,9,49],{outcomes:[2,6],valueColumns:[4,5]});
  table(workbook,'Similar references',['PDF number','Reference number','Reference row','Reference title','Difference'],
    drawings.flatMap(item=>item.candidates.map(candidate=>[item.number,candidate.number,candidate.sourceRow??'',candidate.title??'',explainDrawingDifference(item.number,candidate.number)])),
    [29,29,14,38,49],{freeze:2});
  processingSheet(workbook,coverage);
  return workbook;
}

export function createPreviousComparisonWorkbook(model,record,coverage) {
  const workbook=new ExcelJS.Workbook();
  const summary=summarySheet(workbook,'Previous submission comparison','Comparison uses recorded metadata and PDF SHA-256 identity. A changed hash proves different bytes, not a design or graphical change. Previous QA approvals never carry forward.');
  sectionTitle(summary,'Comparison context');
  summaryRow(summary,'Completed submission',record.name||record.id);
  summaryRow(summary,'Submission record',record.id);
  summaryRow(summary,'Completed (UTC)',record.completedAt);
  summaryRow(summary,'Recorded reviewer',record.actor||'');
  summaryRow(summary,'Submission purpose',record.purpose||'');
  summaryRow(summary,'Export scope',model.fullScope?'Comparison drawing set':'Assigned / current review scope',
    model.fullScope?'All recorded comparison results, independent of filters.':'Previous-only drawings are omitted.');
  summaryRow(summary,'Comparison records',model.results.length);
  summaryCounts(summary,'Drawing outcomes',model.counts,submissionOutcomes);
  let unchanged=0,changed=0;
  for(const item of model.results)for(const field of item.fields)field.changed?changed++:unchanged++;
  summaryCounts(summary,'Comparable recorded fields',{unchanged,changed},{unchanged:'Unchanged',changed:'Changed'});
  coverageSummary(summary,coverage,model.fullScope,model.provisional);
  table(workbook,'Drawing details',['Drawing number','Outcome','Previous revision','Current revision','Previous filename','Current filename','Previous PDF SHA-256','Current PDF SHA-256','Reason','Evidence'],
    model.results.map(item=>[item.number,submissionOutcomes[item.kind],item.previous?.revision??'',item.current?.revision??'',
      item.previous?.filename??'',item.current?.filename??'',item.previous?.hash??'',item.current?.hash??'',item.reason,item.evidence]),
    [29,29,16,16,38,38,31,31,48,48],{outcomes:[2]});
  table(workbook,'Field details',['Drawing number','Field result','Recorded field','Previous value','Current value','Drawing outcome','Previous filename','Current filename'],
    model.results.flatMap(item=>item.fields.map(field=>[item.number,field.changed?'Changed':'Unchanged',field.label,field.previous,field.current,
      submissionOutcomes[item.kind],item.previous?.filename??'',item.current?.filename??''])),
    [29,20,24,34,34,29,38,38],{outcomes:[2,6],valueColumns:[4,5]});
  processingSheet(workbook,coverage);
  return workbook;
}

export async function downloadComparisonWorkbook(workbook, filename) {
  download(filename+'.xlsx',await workbook.xlsx.writeBuffer(),xlsxType);
}
