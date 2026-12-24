import test from 'node:test';
import assert from 'node:assert/strict';
import { checkOptions, checkRegister, parseDrawingCheck, parseRevisionHistory, parseRules } from '../src/checks.js';
import { checkEvaluationBlocker, evaluateDraftCheck } from '../src/check-builder-model.js';
import { saveDecision } from '../src/review-decisions.js';
import { submissionBlockers } from '../src/project-register.js';
import { makeQaReport } from '../src/qa-report-model.js';
import { revisionFormatResult, revisionSequenceResult } from '../src/revision-rules.js';

const seq = {field:'revision',kind:'revisionSequence'};
const stages = {decimal:['Pre-IFC','Tender'], whole:['Final IFC','As built'], redline:['Redline']};
const format = {field:'revision',kind:'revisionFormat',revisionFormat:{mode:'field',source:'status',stages}};
const drawing = (revision,status,history) => ({
  input:{name:'A-001.pdf',pages:1,hash:'a'.repeat(64)}, number:1, history,
  values:{number:{value:'A-001'}, revision:{value:revision}, status:{value:status}},
});
const rules = parseRules({drawingChecks:[format,seq]});
const emptyReadiness = { missingPdfs:[], coverage:{failed:0} };
const blockers = rows => submissionBlockers({rows,rules,readiness:emptyReadiness,expected:['A-001.pdf']});

test('revision-only check kinds, exact format matching, case normalization and no leading zero', () => {
  assert.ok(checkOptions('revision').some(([id]) => id === 'revisionFormat'));
  assert.ok(!checkOptions('title').some(([id]) => id === 'revisionFormat'));
  const test = (value, stage) => revisionFormatResult(rules.drawingChecks[0].revisionFormat,value,stage).issue;
  for (const [stage, valid, invalid] of [
    [' pre-ifc ', ['0.1','0.10','0.1000000000000000000'], ['0.0','0.01','0.1ABC','1','0.1.1']],
    ['FINAL IFC', ['1','20'], ['0','01','1.0','-1','RL1']],
    ['Redline', ['RL','rl1','RL10'], ['RL0','RL01','RL-1','RL 1','RLA']],
  ]) {
    for (const value of valid) assert.equal(test(value, stage), '');
    for (const value of invalid) assert.ok(test(value, stage));
  }
  assert.match(test('0.2','unknown'), /No revision format/);
  assert.match(test('0.2',''), /blank/);
  const fixed = parseDrawingCheck({...format,revisionFormat:{mode:'fixed',format:'whole'}});
  assert.equal(revisionFormatResult(fixed.revisionFormat,'12').issue,'');
  assert.throws(() => parseDrawingCheck({...format,revisionFormat:{...format.revisionFormat,stages:{...stages,whole:[' tender ']}}}),/more than one/);
  assert.deepEqual(parseRules(JSON.parse(JSON.stringify(rules))),rules);
});
test('uses mapped custom milestones or reviewer corrections, never substitutes an unrecognised status', () => {
  const customRules = parseRules({drawingChecks:[{...format,revisionFormat:{...format.revisionFormat,source:'custom:MILESTONE'}}]});
  const row=drawing('01','IFC');
  row.template={fields:[{id:'field-11111111-1111-4111-8111-111111111111',label:'Milestone'}]};
  row.values['field-11111111-1111-4111-8111-111111111111']={value:'Pre-IFC',override:'Final IFC'};
  checkRegister([row],customRules);
  assert.equal(row.issues[0].blocking,true);
  assert.match(row.issues[0].expected,/Final IFC/);
});
test('makes a gap a nonblocking warning and uses integer ordinals inside the same series', () => {
  const row=drawing('0.3','Pre-IFC');
  checkRegister([row],rules,[{number:'A-001',revision:'0.1'}]);
  assert.deepEqual(row.issues.map(({blocking,expected,qaCheck})=>[blocking,expected,qaCheck]), [[false,'0.2',1]]);
  assert.ok(blockers([row]).some(reason=>reason.includes('unresolved warnings')));
  saveDecision(row,row.issues[0],'ignore','Sequence gap expected in this submission');
  assert.deepEqual(blockers([row]),[]);
  assert.equal(revisionSequenceResult('0.10','0.9').issue,undefined);
  assert.equal(revisionSequenceResult('0.11','0.9').expected,'0.10');
  assert.equal(revisionSequenceResult('RL3','RL').expected,'RL1');
  assert.equal(revisionSequenceResult('10000000000000000003','10000000000000000001').expected,'10000000000000000002');
  assert.ok(revisionSequenceResult('1','0.10').reason);
  assert.equal(evaluateDraftCheck(seq,[row]).failed.length,1);
});
test('reads bare RL and supports both history orders without guessing when latest does not match', () => {
  const a='REV DATE DESCRIPTION\nRL 2026-12-21 Redline\n2 2026-12-20 IFC';
  assert.equal(parseRevisionHistory(a,'top').revision,'RL');
  assert.equal(parseRevisionHistory(a,'top',true).previousRevision,'2');
  assert.equal(parseRevisionHistory(a.split('\n').reverse().join('\n'),'bottom',true).revision,'RL');
  const row = drawing('0.3','Tender',parseRevisionHistory('0.3 2026-12-21 Issue C\n0.1 2026-12-20 Issue A','top',true));
  checkRegister([row],rules);
  assert.equal(row.issues[0].expected,'0.2');
  checkRegister([row],rules,[{number:'A-001',revision:'0.2'}]);
  assert.equal(row.issues.length,0);
  row.history.revision='0.4'; checkRegister([row],rules);
  assert.ok(checkEvaluationBlocker(seq,row));
  assert.equal(row.issues.length,0);
  assert.equal(evaluateDraftCheck(seq,[row]).notEvaluated.length,1);
  assert.deepEqual(blockers([row]),[]);
  const {report}=makeQaReport({rows:[row],rules,coverage:{},getEvidence:()=>({})});
  assert.equal(report.rows[0].cells[1],'unchecked');
  assert.equal(report.rows[0].status,'pass');
});

test('custom named formats support milestone mapping, fixed masks and exact literal separators', () => {
  const customFormats={'custom-1':{name:'Preliminary',mask:'P##'},'custom-2':{name:'Construction',mask:'C##'},'custom-3':{name:'Letters',mask:'@'},'custom-4':{name:'Compound',mask:'P##.##'}};
  const config={mode:'field',source:'status',customFormats,stages:{'custom-1':['S0','S1'],'custom-2':['A1'],'custom-3':['Draft'],'custom-4':['Review']}};
  const check=parseDrawingCheck({...format,revisionFormat:config});
  for(const [v,stage,pass] of [['P01','S0',true],['P1','S0',false],['C01','S0',false],['C01','A1',true],['A','Draft',true],['AA','Draft',false],['P01.02','Review',true],['P01X02','Review',false],['P01','unknown',false]]) {
    assert.equal(!revisionFormatResult(check.revisionFormat,v,stage).issue,pass);
  }
  assert.deepEqual(parseDrawingCheck(JSON.parse(JSON.stringify(check))),check);
  assert.throws(()=>parseDrawingCheck({...format,revisionFormat:{...config,stages:{'custom-1':['S0'],'custom-2':['s0']}}}),/more than one/);
  assert.throws(()=>parseDrawingCheck({...format,revisionFormat:{...config,customFormats:{'custom-1':{name:'Invalid',mask:'P(.*)'}}}}),/valid mask/);
  assert.equal(revisionFormatResult(parseDrawingCheck({...format,revisionFormat:{mode:'fixed',format:'custom-1',customFormats}}).revisionFormat,'P03').issue,'');
});

test('custom sequence check preserves padding and skips incomparable revision series', () => {
  const customFormats={'custom-1':{name:'Preliminary',mask:'P##'},'custom-2':{name:'Letters',mask:'@'},'custom-3':{name:'Compound',mask:'P##.##'},'custom-4':{name:'Variable',mask:'C{N}'}};
  const selected=id=>({mode:'fixed',format:id,customFormats});
  assert.equal(revisionSequenceResult('P03','P01',selected('custom-1')).expected,'P02');
  assert.ok(revisionSequenceResult('P03','C01',selected('custom-1')).reason);
  assert.equal(revisionSequenceResult('D','B',selected('custom-2')).expected,'C');
  assert.equal(revisionSequenceResult('C12','C9',selected('custom-4')).expected,'C10');
  assert.ok(revisionSequenceResult('P01.03','P01.01',selected('custom-3')).reason);
  const customSeq=parseDrawingCheck({...seq,revisionFormat:selected('custom-1')});
  const row=drawing('P03','S0',{revision:'P03',previousRevision:'P01'});
  const rules=parseRules({drawingChecks:[customSeq]});
  checkRegister([row],rules);
  assert.equal(row.issues[0].expected,'P02');
  assert.equal(row.issues[0].blocking,false);
  assert.equal(evaluateDraftCheck(customSeq,[row]).failed.length,1);
  assert.equal(checkEvaluationBlocker(customSeq,row),'');
});
