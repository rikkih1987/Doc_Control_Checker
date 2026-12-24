import assert from 'node:assert/strict';
import test from 'node:test';
import { checkConfiguredDrawings, checkRegister } from '../src/checks.js';
import { issueReadiness, packCoverage } from '../src/issue-pack.js';
import { compareAgainstReference } from '../src/reference-comparison.js';
import { addCoverageColumns } from '../src/register-files.js';

const pdf = { key: 'drawing', name: 'A-1000.pdf', pages: 1 };
const row = { input: pdf, number: 1, template: {}, values: { number: { value: 'A-1000' } }, confirmed: {} };
const connected = new Set([pdf.key]);
const baseline = [{ number: 'A-1000' }, { number: 'A-1001' }];
const skipped = new Map([['Pack/Other.pdf', 'Timed out after 60 seconds.'], ['Pack/Sub', 'Folder scan timed out.']]);

test('unresolved file and folder skips block readiness and make reference-only rows provisional', () => {
  const status = issueReadiness([pdf], [row], connected, [pdf.name], skipped);
  assert.equal(status.ready, false);
  assert.deepEqual(status.coverage.items.map(item => item.stage), ['PDF load', 'Folder scan']);
  const output = compareAgainstReference([row], baseline, 0, undefined, [], status.coverage.incomplete);
  assert.deepEqual(output.drawings.map(item => item.kind), ['complete', 'provisional']);
  const [headers, values] = addCoverageColumns([['Drawing'], ['A-1000']], status.coverage);
  assert.equal(headers.at(-2), 'Pack processing status');
  assert.equal(values.at(-2), 'Incomplete');
  assert.match(values.at(-1), /Pack\/Other\.pdf/);
  assert.match(values.at(-1), /Pack\/Sub/);
  assert.equal(issueReadiness([pdf], [row], connected, [pdf.name]).ready, true);
  assert.equal(compareAgainstReference([row], baseline).drawings.at(-1).kind, 'referenceOnly');
});

test('an explicit exclusion is audited and does not satisfy a missing expected PDF', () => {
  const excluded = new Map([['Other.pdf', { stage: 'PDF load', reason: 'Unreadable', note: 'Outside this issue' }]]);
  const status = issueReadiness([pdf], [row], connected, [pdf.name], new Map(), excluded);
  assert.equal(status.ready, true);
  assert.equal(issueReadiness([pdf], [row], connected, ['Other.pdf'], new Map(), excluded).ready, false);
  assert.match(addCoverageColumns([['Drawing']], status.coverage)[1].at(-1), /Excluded.*Outside this issue/);
});

test('a failed extraction with a retained manual drawing number is never a complete match', () => {
  const failed = { ...row, error: 'Extraction skipped after 60 seconds.', confirmed: null,
    values: { number: { value: '', override: 'A-1000' } } };
  const comparison = compareAgainstReference([failed], baseline);
  assert.equal(comparison.failed, 1);
  assert.deepEqual(comparison.drawings.map(item => item.kind), ['review', 'provisional', 'provisional']);
  const results = [failed];
  checkRegister(results, { drawingChecks: [] });
  failed.confirmed = { issueKey: failed.issueKey };
  assert.equal(packCoverage([pdf], results, new Map()).failed, 1);
  assert.equal(issueReadiness([pdf], results, connected, [pdf.name]).ready, false);
});

test('the duplicate check and reference comparison agree on spacing and hidden characters', () => {
  for (const value of ['A - 1000', 'A–1000', 'A-1000\u200b']) {
    const candidate = { ...row, values: { number: { value } } };
    const checks = checkConfiguredDrawings([row, candidate], { drawingChecks: [{ field: 'number', kind: 'unique' }] });
    assert.equal(checks.flat().length, 2);
    assert.deepEqual(compareAgainstReference([row, candidate], baseline.slice(0, 1)).drawings.map(item => item.kind), ['review', 'review']);
  }
});

test('passed drawings are ready without a manual acknowledgement; warnings stay unresolved',()=>{
  const clean={...row,confirmed:null,issues:[]};
  assert.equal(issueReadiness([pdf],[clean],connected,[]).ready,true);
  assert.equal(issueReadiness([pdf],[clean],connected,[]).unreviewed,1);
  const warning={...clean,issues:[{field:'number',text:'Check read',blocking:false}]};
  assert.equal(issueReadiness([pdf],[warning],connected,[]).warnings,1);
  assert.equal(issueReadiness([pdf],[warning],connected,[]).ready,false);
});
