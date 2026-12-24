import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkConfiguredDrawings, checkOptions, requiresSinglePage, parseRules, singlePageIssue } from '../src/checks.js';
import { parseTemplate } from '../src/templates.js';
import { validateExportHeadings } from '../src/register-files.js';

const source = new URL('../ZZ_Documents/Vandelay/Vandelay - Drawing QC.profile.json',import.meta.url);
const profile = JSON.parse(readFileSync(source,'utf8'));
test('Vandelay profile keeps an unmapped title block with portable custom fields and valid checks', () => {
  assert.equal(profile.type,'hdr-doc-control-profile');
  const draft = parseTemplate(profile.draftLayout,{draft:true});
  assert.deepEqual(draft.boxes,{});
  assert.throws(() => parseTemplate(profile.draftLayout),/no capture boxes/);
  assert.ok(draft.fields.some(field => field.label === 'Project number'));
  assert.ok(draft.fields.some(field => field.label === 'Issue date'));
  const rules = parseRules(profile.rules);
  validateExportHeadings(rules);
  assert.equal(rules.drawingChecks.length,9);
  assert.equal(requiresSinglePage(rules),true);
  assert.deepEqual(checkOptions('pdfPages').map(([kind]) => kind),['singlePage','pageCountRange']);
  assert.equal(requiresSinglePage(parseRules({})),false);
});

test('Vandelay filename and revision rules use sheet values, not guessed filename tokens', () => {
  const rules = parseRules(profile.rules);
  const row = {input:{name:'S-1000_P01.pdf',pages:1},values:{number:{value:'S-1000'},title:{value:'General Arrangement'},
    revision:{value:'P01'},status:{value:'95% EP DESIGN'}},history:{revision:'P01',date:'2026-12-04',description:'95% EP DESIGN'}};
  assert.deepEqual(checkConfiguredDrawings([row],rules),[[]]);
  const mismatched = {...row,input:{name:'S-1000_P02.pdf',pages:1},history:{revision:'P03'}};
  const [issues] = checkConfiguredDrawings([mismatched],rules);
  assert(issues.some(issue => issue.group === 'Filename revision'));
  assert(issues.some(issue => /History shows/.test(issue.text)));
  assert.match(singlePageIssue(2),/Split into single-sheet PDFs/);
  assert.match(checkConfiguredDrawings([{...row,input:{...row.input,pages:2}}],rules)[0][0].text,/Split into single-sheet PDFs/);
});
