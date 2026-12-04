import assert from 'node:assert/strict';
import test from 'node:test';
import {parseCsvRows, previewList} from '../src/list-dialog.js';
import {normaliseRoster, personKey, validatePerson} from '../src/review-team.js';

test('CSV import reads quoted commas, escaped quotes, column headers and Excel line endings', () => {
  assert.deepEqual(parseCsvRows('\uFEFFTitle,Filename\r\n"Plan, level 1","S-1000.pdf"\r\n"Plan ""A""",S-1001.pdf\r\n'),
    [['Title','Filename'],['Plan, level 1','S-1000.pdf'],['Plan "A"','S-1001.pdf']]);
  assert.deepEqual(parseCsvRows('Title;Filename\rLevel A;S-1000.pdf'),[['Title','Filename'],['Level A','S-1000.pdf']]);
  assert.throws(() => parseCsvRows('"unclosed'), /not closed/);
  assert.throws(() => parseCsvRows('"a"broken'), /unexpected text/);
});

test('paste preview keeps the first valid unique entry and reports invalid, existing and overflow rows', () => {
  const preview = previewList([' S-2.pdf ', 's-1.PDF', 's-2.PDF','S-3.dwg','S-4.PDF'], ['S-1.pdf'], {
    key:value => value.toLowerCase(), validate:value => /\.pdf$/i.test(value) ? '' : 'Not a PDF', limit:2,
  });
  assert.deepEqual(preview.map(row => row.note),['','Already listed','Duplicate in this import','Not a PDF','Limit of 2 reached']);
});

test('review roster names remain readable and case-insensitively unique', () => {
  assert.deepEqual(normaliseRoster({lead:' Alex ',reviewers:['alex',' Priya ','PRIYA','Sam, Jr.']}),
    {lead:'Alex',reviewers:['Priya','Sam, Jr.']});
  assert.equal(personKey('Ａlex'),'alex');
  assert.match(validatePerson('Sam\nTaylor'), /without line breaks/);
});
