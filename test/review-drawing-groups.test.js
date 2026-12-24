import test from 'node:test';
import assert from 'node:assert/strict';
import { groupIssuesByDrawing, issueDrawingKey } from '../src/review-drawing-groups.js';
const drawing = (key,number) => ({input:{key}, number, fields:{number:'SAME'}});
const entry = (row,severity,text) => ({row,severity,issue:{text}});
test('grouping preserves all findings, even across interleaved check categories', () => {
  const a=drawing('a',1), b=drawing('b',1);
  const findings=[entry(a,'blocking','layout'),entry(b,'blocking','revision'),entry(a,'warning','north arrow'),entry(a,'blocking','title')];
  const groups=groupIssuesByDrawing(findings);
  assert.equal(groups.length,2);
  assert.deepEqual(groups[0].entries,[findings[0],findings[2],findings[3]]);
  assert.deepEqual(groups[0].counts,{blocking:2,warning:1});
  assert.equal(groups.flatMap(g=>g.entries).length,findings.length);
});
test('same extracted drawing number never merges different PDFs/pages; coverage items remain separate', () => {
  const rows=[drawing('a',1),drawing('b',1),drawing('a',2)].map(row=>entry(row,'blocking','x'));
  const coverage={key:'skip folder a',severity:'skipped',issue:{text:'missing'}};
  assert.notEqual(issueDrawingKey(rows[0]),issueDrawingKey(rows[1]));
  assert.notEqual(issueDrawingKey(rows[0]),issueDrawingKey(rows[2]));
  assert.equal(groupIssuesByDrawing([...rows,coverage]).length,4);
});
test('5,000 drawings and 30,000 findings are linear and no issue is lost', () => {
  const entries=Array.from({length:5000},(_,i)=>Array.from({length:6},(_,j)=>entry(drawing('pdf'+i,1),j%2?'warning':'blocking','issue '+j))).flat();
  const groups=groupIssuesByDrawing(entries);
  assert.equal(groups.length,5000);
  assert.equal(groups.flatMap(g=>g.entries).length,30000);
  assert.ok(groups.every(g=>g.entries.length===6));
});
