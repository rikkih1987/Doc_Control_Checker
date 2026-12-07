import test from 'node:test';
import assert from 'node:assert/strict';
import { parseReferenceMapping } from '../src/reference-mapping.js';
import { savedReferenceMappingDetails, referenceColumnLetter } from '../src/saved-reference-mapping.js';

test('saved mapping describes worksheet, every field including skips, exact columns, modes and scope without a workbook', () => {
  const mapping = parseReferenceMapping({
    sourceFile: 'Riverside Issue Register.xlsx', sheet: 'GA drawings', header: 3, first: 5, last: 20,
    columns: {
      number: { index: 2, heading: 'Drawing Number' },
      title: { index: 3, heading: 'Title Of Drawing', mode: 'exact' },
      'custom:scale': { index: 27, heading: 'Scale', label: 'Drawing scale', mode: 'compact' },
      status: { index: 8, heading: 'Status' },
    },
    scope: { index: 29, heading: 'Discipline', values: ['Steel, Roof', 'Concrete'] },
  });
  assert.deepEqual(savedReferenceMappingDetails(mapping, [['title', 'Drawing title'], ['revision', 'Revision'],
    ['number', 'Drawing number']]), {
    setup: [['Mapped file', 'Riverside Issue Register.xlsx'], ['Worksheet', 'GA drawings'], ['Header row','3'], ['First data row','5'], ['Last data row','20']],
    fields: [
      ['Drawing title', 'C · Title Of Drawing (column 3)', 'Exact text'],
      ['Revision', 'Skip this field', '—'],
      ['Drawing number', 'B · Drawing Number (column 2)', 'Drawing number match'],
      ['Drawing scale', 'AA · Scale (column 27)', 'Ignore all whitespace and case'],
      ['status', 'H · Status (column 8)', 'Ignore case and extra spacing'],
    ],
    scope: 'AC · Discipline (column 29)', values: ['Steel, Roof', 'Concrete'],
  });
});

test('saved mapping makes an open-ended unscoped register explicit', () => {
  const mapping = parseReferenceMapping({sheet:'',header:2,first:3,columns:{number:{index:1, heading:'Number'}}});
  const details = savedReferenceMappingDetails(mapping, [['number', 'Drawing number']]);
  assert.equal(details.setup.at(-1)[1], 'End of worksheet');
  assert.equal(details.scope, 'All selected rows');
  assert.deepEqual(details.values, []);
  assert.equal(referenceColumnLetter(16384), 'XFD');
});

test('reference mapping stores only a filename, not a local path, share URL or link token', () => {
  const settings = {sheet:'CSV',header:1,first:2,columns:{number:{index:1, heading:'Number'}}};
  assert.equal(parseReferenceMapping({...settings,sourceFile:'  Issue 05.csv  '}).sourceFile,'Issue 05.csv');
  for (const sourceFile of ['P:/Projects/Register.xlsx', 'https://example.org/register.xlsx?token=abc',
    String.raw`\\Server\Share\Register.xlsx`, 'Register\n.xlsx', 'Unlabelled'])
    assert.ok(!Object.hasOwn(parseReferenceMapping({...settings,sourceFile}), 'sourceFile'));
  assert.deepEqual(savedReferenceMappingDetails(parseReferenceMapping(settings), []).setup[0],
    ['Mapped file', 'Not recorded for this mapping']);
});
