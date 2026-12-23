import assert from 'node:assert/strict';
import test from 'node:test';
import {comparePreviousSubmission as compare, capturedSubmissionFields} from '../src/previous-submission-comparison.js';
const hash=x=>x.repeat(64);
function drawing(number,revision,h='a',page=1,fields={}) {
  const values=Object.fromEntries(Object.entries({number,title:'Plan',revision,status:'S2',...fields}).map(([key,value])=>[key,{value}]));
  return {input:{name:number+'.pdf',hash:hash(h)},number:page,values,template:{fields:[
    {id:'number',label:'Drawing number'},{id:'title',label:'Drawing title'},{id:'revision',label:'Revision'},{id:'status',label:'Status'},
  ]}};
}
const old=(number,revision,h='a',page=1,extra={})=>({key:number,number,revision,title:'Plan',hash:hash(h),page,filename:number+'.pdf',...extra});
const record=drawings=>({drawings});
test('full set: pair by number independent of filename, classify revision and byte identity',()=>{
  const same=drawing('a - 001','P01');
  same.input.name='RENAMED.pdf';
  const result=compare([same,drawing('A-002','P02','b'),drawing('A-003','P03','c'),drawing('A-004','P01')],record([
    old('A-001','P01'),old('A-002','P01'),old('A-003','P03'),old('A-005','P01'),
  ]));
  assert.equal(result.provisional,false);
  assert.deepEqual(Object.fromEntries(result.results.map(item=>[item.key,item.kind])),{
    'A-001':'unchanged','A-002':'revised','A-003':'changed','A-004':'new','A-005':'missing',
  });
  assert.match(result.results.find(item=>item.kind==='changed').evidence,/bytes changed, not a graphical or design change/);
});
test('no false unchanged claim when the hash, page or readings differ',()=>{
  const current=drawing('A-001','P01');
  assert.equal(compare([current],record([old('A-001','P02')])).results[0].kind,'review');
  assert.equal(compare([current],record([old('A-001','P01','a',2)])).results[0].kind,'review');
  assert.equal(compare([current],record([old('A-001','P01','a',1,{hash:undefined})])).results[0].kind,'review');
  assert.equal(compare([current],record([old('A-001','P01','a',1,{title:'Other title'})])).results[0].kind,'review');
  const pending=drawing('A-001','P01');pending.pendingOcr=['revision'];
  assert.equal(compare([pending],record([old('A-001','P01')])).results[0].kind,'review');
});
test('unidentified, duplicated or incomplete sets never claim previous-only drawings are definitively missing',()=>{
  const unread=drawing('A-003','P01');unread.values.number.review=true;
  let result=compare([unread],record([old('A-001','P01')]));
  assert.equal(result.provisional,true);assert.equal(result.counts.missing,0);assert.equal(result.counts.review,2);
  result=compare([drawing('A-001','P01'),drawing('A-001','P02','b')],record([old('A-001','P01')]));
  assert.equal(result.provisional,true);assert.equal(result.counts.review,1);
  result=compare([drawing('A-001','P01')],record([old('A-001','P01'),old('A-002','P01')]),{incomplete:true});
  assert.equal(result.counts.missing,0);
  result=compare([drawing('A-001','P01')],record([old('A-001','P01'),old('A-002','P01')]),{fullScope:false});
  assert.equal(result.results.length,1);
});
test('snapshot only available comparable fields; old records do not invent missing field differences',()=>{
  const current=drawing('A-001','P01');
  current.values.status.review=true;
  assert.equal(capturedSubmissionFields(current).some(item=>item.key==='status'),false);
  current.values.status.override='S2';
  assert.equal(capturedSubmissionFields(current).some(item=>item.key==='status'),true);
  let result=compare([current],record([old('A-001','P01')])).results[0];
  assert.equal(result.fields.some(item=>item.key==='status'),false);
  result=compare([current],record([old('A-001','P01','a',1,{fieldValues:[{key:'status',label:'Status',value:'S3'}]})])).results[0];
  assert.equal(result.fields[0].changed,true);assert.equal(result.kind,'review');
});
