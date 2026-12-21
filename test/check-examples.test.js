import test from 'node:test';
import assert from 'node:assert/strict';
import { draftFromExamples, exampleLines } from '../src/check-examples.js';
import { parseDrawingCheck, parseRules, testDrawingCheck, checkConfiguredDrawings } from '../src/checks.js';

const build = (field, ...examples) => draftFromExamples(field, examples);
const parsed = (field, ...examples) => parseDrawingCheck(build(field, ...examples).check);
const good = 'S-2000-A100.5.0';

test('drawing number examples create editable masks and exact separators', () => {
  const { check, observed } = build('number', good, 'A-1500-B240.2.1');
  assert.deepEqual(check.segments.map(x => x.rule.value), ['@', '####', '@###', '#', '#']);
  assert.deepEqual(check.segments.map(x => x.separator), ['', '-', '-', '.', '.']);
  assert.deepEqual(observed[0], ['S', 'A']);
  assert.equal(testDrawingCheck(parseDrawingCheck(check), 'Z-0000-X001.0.9'), '');
  check.segments[0].rule = {kind:'allowed', value:'S,A'};
  const rule = parseDrawingCheck(check);
  assert.match(testDrawingCheck(rule, 'Z-2000-A100.5.0'), /Segment 1.*must be one of/);
  assert.match(testDrawingCheck(rule, 'S-2000-A100-5.0'), /Expected separator/);
  assert.match(testDrawingCheck(rule, 'S-20-A100.5.0'), /Segment 2.*must match/);
});
test('adds no inferred suffixes, numeric ranges or conditions', () => {
  const rule = parsed('number', good);
  assert.ok(rule.segments.every(x => !x.suffixes && !x.conditions.length && x.rule.kind === 'mask'));
  assert.match(testDrawingCheck(rule, 'S-2000A-A100.5.0'), /Segment 2/);
  rule.segments[1].suffixes = 'A';
  rule.segments[1].conditions = [{source:0, values:'S', rule:{kind:'range', digits:4, min:1000, max:2000}}];
  assert.equal(testDrawingCheck(rule, 'S-2000A-A100.5.0'), '');
  assert.match(testDrawingCheck(rule, 'S-2001-A100.5.0'), /between 1000 and 2000/);
});
test('mixed-length codes are not assumed to be suffixes; incompatible structures error', () => {
  const rule = parsed('number', 'S/2000', 'FP/2000A');
  assert.ok(rule.segments.every(x => x.rule.kind === 'allowed' && !x.suffixes));
  assert.equal(testDrawingCheck(rule, 'FP/2000A'), '');
  assert.throws(() => build('number', good, 'A/1500-B240.2.1'), /different separators/);
  assert.throws(() => build('number', 'S-2000.pdf'), /Leave out the PDF extension/);
  assert.throws(() => build('number'), /Paste 1 to 50/);
  assert.deepEqual(exampleLines(' S-2000 \r\n \n A-1500 '), ['S-2000','A-1500']);
});
test('title examples infer a prefix and descriptions; user may allow any description', () => {
  const rule = parsed('title', 'Level 02 – General Arrangement', 'Level 03 — General Arrangement', 'Level 04 - Demolition Plan');
  assert.deepEqual(rule.values, ['LEVEL ## -','GENERAL ARRANGEMENT','DEMOLITION PLAN']);
  assert.equal(testDrawingCheck(rule, 'Level 99 – Demolition Plan'), '');
  assert.match(testDrawingCheck(rule, 'Level 2 - Demolition Plan'), /prefix/);
  assert.match(testDrawingCheck(rule, 'Level 02 - Ceiling Plan'), /description must equal/);
  assert.match(testDrawingCheck(rule, 'Level 02 -'), /Add a space and a description/);
  assert.throws(() => parseDrawingCheck({...rule, values: rule.values.slice(0,1), titleEndingRequired:true}), /at least one approved/);
  rule.values = rule.values.slice(0,1);
  assert.equal(testDrawingCheck(rule, 'Level 02 – Räck layout'), '');
  assert.equal(testDrawingCheck(parsed('title', 'Zone 02: Plan'), 'Zone 11: Plan'), '');
});
test('unstructured title examples fall back to nonempty; title patterns round trip and flag real rows', () => {
  assert.equal(parsed('title','General Arrangement','Dry Riser Schematic').kind, 'required');
  const rule = parsed('title','Level 02 – General Arrangement');
  assert.throws(() => parseDrawingCheck({...rule,field:'number'}), /Choose a field and rule/);
  const stored = parseRules(JSON.parse(JSON.stringify({drawingChecks:[rule]})));
  assert.deepEqual(stored.drawingChecks, [rule]);
  const findings = checkConfiguredDrawings([{ input:{name:'test.pdf',pages:1}, values:{title:{value:'Level 03 – Roof Plan'}} }], stored);
  assert.match(findings[0][0].text, /description must equal/);
});

test('builds both check types from 50 distinct examples and rejects 51', () => {
  const numbers = Array.from({length:50}, (_, i) => `S/${1000+i}${i % 2 ? 'A' : ''}`);
  const titles = Array.from({length:50}, (_, i) => `Level 02 – Approved description ${i+1}`);
  for (const [field, examples, extra] of [
    ['number', numbers, 'S/2099'],
    ['title', titles, 'Level 02 – Another description'],
  ]) {
    const rule = parsed(field, ...examples, examples[0]);
    for (const example of examples) assert.equal(testDrawingCheck(rule, example), '');
    assert.ok(testDrawingCheck(rule, extra));
    assert.throws(() => build(field, ...examples, extra), /Paste 1 to 50 distinct/);
  }
  assert.throws(() => build('title', 'A'.repeat(301)), /300 characters/);
});
