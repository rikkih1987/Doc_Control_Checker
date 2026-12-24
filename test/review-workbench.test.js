import test from 'node:test';
import assert from 'node:assert/strict';
import { batchReviewSnapshot, bulkReviewProblem, equivalentReviewIssues, filterReviewIssues, isQuickReviewCandidate, qaFailureType, matchesReviewSearch, reviewGroups, reviewIssue, reviewPackageValue, sheetReviewMeta, quickReviewScope } from '../src/review-workbench.js';

const make = (i = 1, value = 'PO3', expected = 'P03', flags = {}) => {
  const row = { input: { key: String(i), name: `Plan${i}.pdf` }, number: 1,
    template: { name: 'Structural' }, values: { number: { value: `S-DR-${i}` }, title: { value: 'Slab plan' }, revision: { value } }, ...flags };
  const issue = { field: 'revision', text: 'Revision mismatch', group: 'Revision', blocking: true };
  return reviewIssue(row, issue, { value, expected }, !flags.disconnected, sheetReviewMeta(row));
};
test('search and stacked facets work together on large issue sets', () => {
  const entries = Array.from({ length: 5000 }, (_, index) => make(index + 1));
  const filters = { query: 's - dr - 4999 slab mismatch', state: 'attention', template: 'Structural', severity: 'blocking' };
  assert.equal(filterReviewIssues(entries, filters).length, 1);
  assert.equal(filterReviewIssues(entries, { ...filters, template: 'Architectural' }).length, 0);
  assert.equal(reviewGroups(entries, 'check')[0][1].length, 5000);
  assert.equal(matchesReviewSearch('s - dr - 4999', 'S-DR-4999'), true);
});
test('equivalent connected issues can be batched; changed evidence, skipped and disconnected cannot', () => {
  const a = make();
  assert.equal(bulkReviewProblem([a, make(2)]), '');
  assert.match(bulkReviewProblem([a, make(2, 'P02')]), /same check/);
  assert.match(bulkReviewProblem([a, make(2, 'PO3', 'P04')]), /same check/);
  assert.match(bulkReviewProblem([a, make(2, 'PO3', 'P03', { error: 'Timeout' })]), /unresolved, connected/);
  assert.match(bulkReviewProblem([a, make(2, 'PO3', 'P03', { disconnected: true })]), /unresolved, connected/);
});

test('equivalent issue shortcut matches only exact evidence and decision state in the available scope', () => {
  const a = make(1), b = make(2), rejected = { ...make(3), state: 'reject' };
  const changedSource = { ...make(4), evidence: { ...a.evidence, source: 'OCR' } };
  const changedLayout = make(5, 'PO3', 'P05');
  assert.deepEqual(equivalentReviewIssues([a, rejected, b, changedSource, changedLayout], a), [a, b]);
  assert.deepEqual(equivalentReviewIssues([a, b], { ...a, actionable: false }), []);
  assert.notEqual(batchReviewSnapshot(a), batchReviewSnapshot(changedSource));
  assert.notEqual(batchReviewSnapshot(a), batchReviewSnapshot({ ...a, state: 'reject' }));
  assert.notEqual(batchReviewSnapshot(rejected), batchReviewSnapshot({ ...rejected, decision: { reason: 'New reason' } }));
});

test('QA report distinguishes unresolved blocking checks from explicit human rejection', () => {
  const open = make(1), warning = { ...open, severity: 'warning' };
  assert.equal(qaFailureType(open), 'Blocking check failed');
  assert.equal(qaFailureType({ ...open, state: 'return' }), 'Blocking check failed');
  assert.equal(qaFailureType({ ...open, state: 'approve' }), '');
  assert.equal(qaFailureType({ ...open, state: 'ignore' }), '');
  assert.equal(qaFailureType(warning), '');
  assert.equal(qaFailureType({ ...open, severity: 'skipped' }), '');
  assert.equal(qaFailureType({ ...warning, state: 'reject' }), 'QA rejected');
  assert.equal(qaFailureType({ ...open, state: 'reject' }), 'Blocking check failed and QA rejected');
});

test('defer warnings only changes the Quick review queue, not decisions', () => {
  const warning = { ...make(1), severity: 'warning' };
  assert.equal(isQuickReviewCandidate(warning), true);
  assert.equal(isQuickReviewCandidate(warning, true), false);
  assert.equal(isQuickReviewCandidate({ ...warning, state: 'reject' }, true), true);
  assert.equal(isQuickReviewCandidate({ ...warning, state: 'return' }, true), true);
  assert.equal(isQuickReviewCandidate({ ...warning, state: 'approve' }, true), false);
  assert.equal(isQuickReviewCandidate({ ...warning, severity: 'skipped' }, true), false);
  assert.equal(warning.state, 'open');
});

test('manual and discovered labels share case and spacing facets but keep punctuation significant', () => {
  const rows = [
    make(1,'P03','P03',{packages:['Zone  A']}),
    make(2,'P03','P03',{packages:['ZONE A']}),
    make(3,'P03','P03',{packages:['ZONE-A','ZONE–A']}),
  ];
  assert.equal(filterReviewIssues(rows,{package:reviewPackageValue('Zone a')}).length,2);
  assert.equal(reviewGroups(rows,'package').length,3);
  assert.equal(reviewGroups(rows,'package')[0][1].length,2);
});

test('Quick review freezes a unique queue in view order, across pages, never broadens a selection', () => {
  const rows = Array.from({length: 5000}, (_, key) => ({key, selected: key === 2200 || key === 4999, available: key !== 2200}));
  const pick = list => quickReviewScope(list, item => item.selected, item => item.available, item => item.key);
  assert.deepEqual(pick([...rows, rows[4999]]), { selected: true, items: [rows[4999]] });
  assert.deepEqual(pick([rows[2200], rows[2201]]), { selected: true, items: [] });
  assert.deepEqual(pick(rows.slice(0, 150)), { selected: false, items: rows.slice(0, 150) });
});

test('Rejected filters select explicit human decisions without removing them from Blocking',()=>{
  const open=make(10),rejected={...make(11),state:'reject',severity:'blocking'},warning={...make(12),severity:'warning'};
  const rows=[open,rejected,warning];
  assert.deepEqual(filterReviewIssues(rows,{state:'attention',severity:'rejected'}),[rejected]);
  assert.deepEqual(filterReviewIssues(rows,{state:'attention',severity:'blocking'}),[open,rejected]);
  assert.deepEqual(filterReviewIssues(rows,{state:'attention',severity:'warning,rejected'}),[rejected,warning]);
});

test('Quick review defers dependent findings until a title block is assigned',()=>{
  const warning=make(1);
  const row={...warning.row,template:null,templateWarning:'No layout recognised'};
  assert.equal(isQuickReviewCandidate({...warning,row,issue:{group:'Drawing number'}}),false);
  assert.equal(isQuickReviewCandidate({...warning,row,issue:{group:'Title block layout'}}),true);
  assert.equal(isQuickReviewCandidate({...warning,row:{...row,template:{name:'Default'}},issue:{group:'Drawing number'}}),true);
});

test('mixed open warnings can be previewed in bulk, but rejection and blocking still require equality',()=>{
  const a={...make(1),severity:'warning'},b={...make(2,'P02'),severity:'warning'};
  assert.equal(bulkReviewProblem([a,b]),'');
  assert.match(bulkReviewProblem([a,{...b,state:'reject'}]),/same check/);
  assert.match(bulkReviewProblem([a,{...b,severity:'blocking'}]),/same check/);
  assert.match(bulkReviewProblem([a,{...b,actionable:false}]),/connected/);
});
