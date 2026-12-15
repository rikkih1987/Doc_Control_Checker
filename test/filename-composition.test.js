import test from 'node:test';
import assert from 'node:assert/strict';
import { checkConfiguredDrawings, checkOptions, checkRegister, parseDrawingCheck, parseRules } from '../src/checks.js';
import { checkRuleSummary, evaluateDraftCheck } from '../src/check-builder-model.js';
import { makeQaReport } from '../src/qa-report-model.js';

const rule = {
  field: 'filename', kind: 'filenameComposition',
  filenameParts: [{ field:'number', separator:'' }, { field:'title', separator:' - ' }],
};
const sheet = (name, title = 'Site plan', extra = {}) => ({
  input:{name, key:name, pages:1}, number:1, template:{name:'Example', boxes:{}},
  values:{ number:{value:'A-101'}, title:{value:title} }, ...extra,
});

test('filename combinations round-trip with literal separators, and are only available for filename', () => {
  const parsed = parseRules({drawingChecks:[rule]});
  assert.deepEqual(parseRules(JSON.parse(JSON.stringify(parsed))), parsed);
  assert.equal(checkRuleSummary(parsed.drawingChecks[0]), '[Drawing number] - [Drawing title].pdf');
  assert.ok(checkOptions('filename').some(([id]) => id === rule.kind));
  assert.ok(!checkOptions('title').some(([id]) => id === rule.kind));
  assert.throws(() => parseDrawingCheck({...rule, filenameParts:[{field:'filename'}, rule.filenameParts[1]]}), /drawing field/);
  assert.throws(() => parseDrawingCheck({...rule, filenameParts:[rule.filenameParts[0], {field:'title',separator:'/'}]}), /filename-safe/);
});

test('filename composition uses effective values, ignores extension and reports mismatch or missing inputs', () => {
  const pass = sheet('a-101 - site plan.PDF');
  const fail = sheet('A-101_Site plan.pdf');
  const corrected = sheet('A-101 - Corrected.pdf', '', {values:{number:{value:'A-101'}, title:{value:'Old',override:'Corrected'}}});
  const missing = sheet('A-101.pdf', '');
  const multi = sheet('A-101 - Site plan.pdf', 'Site plan', {input:{name:'A-101 - Site plan.pdf',pages:2}});
  const report = evaluateDraftCheck(rule,[pass,fail,corrected,missing,multi]);
  assert.equal(report.passed,2);
  assert.match(report.failed[0].reason,/A-101_Site plan\.pdf.*A-101 - Site plan\.pdf/);
  assert.equal(report.notEvaluated.length,2);
  assert.match(report.notEvaluated[0].reason,/Drawing title/);
  const findings = checkConfiguredDrawings([fail,missing],parseRules({drawingChecks:[rule]}));
  assert.equal(findings[0][0].expected,'A-101 - Site plan.pdf');
  assert.equal(findings[0][0].observed,fail.input.name);
  assert.equal(findings[1][0].blocking,true);
  assert.match(findings[1][0].text,/Missing.*Drawing title/);
});

test('ordered custom mapped fields work without separate validation checks', () => {
  const custom = {...rule, filenameParts:[{field:'custom:ZONE'}, {field:'number',separator:''}]};
  const row = sheet('WestA-101.pdf', '', {
    template:{name:'Example',fields:[{id:'field-a1234567-1234-1234-1234-123456789abc',label:'Zone'}]},
    values:{number:{value:'A-101'},'field-a1234567-1234-1234-1234-123456789abc':{value:'West'}},
  });
  assert.equal(evaluateDraftCheck(custom,[row]).passed,1);
});

test('HTML QA data exposes expected and observed filenames and never passes a missing component', () => {
  const rules = parseRules({drawingChecks:[rule]});
  const rows = [sheet('A-101_Site plan.pdf'),sheet('A-101.pdf','')];
  checkRegister(rows,rules);
  const {report} = makeQaReport({rows,rules,coverage:{pending:0,incomplete:false,items:[]},
    getEvidence:(row,issue)=>({value:issue.observed,expected:issue.expected})});
  assert.equal(report.rows[0].issues[0].expected,'A-101 - Site plan.pdf');
  assert.equal(report.rows[0].issues[0].observed,'A-101_Site plan.pdf');
  assert.equal(report.rows[1].status,'unchecked');
});

