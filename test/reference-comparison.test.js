import assert from 'node:assert/strict';
import test from 'node:test';
import { compareAgainstReference, comparisonFieldDisplay } from '../src/reference-comparison.js';

const sheet = (number, revision = '') => ({
  input: { name: 'Drawing.pdf' }, number: 1, template: {},
  values: { number: { value: number }, revision: { value: revision } },
});
const field = (item, id) => comparisonFieldDisplay(item, item.checks.find(check => check.id === id));

test('similar drawing numbers are suggestions, with an explicit missing source on both results', () => {
  const [pdfOnly, referenceOnly] = compareAgainstReference(
    [sheet('S-MY2-2022A-6.1', '0.1')], [{ number: 'S-MY2-2022A-2.1', revision: '0.1', sourceRow: 554 }],
  ).drawings;
  assert.equal(pdfOnly.kind, 'pdfOnly');
  assert.equal(pdfOnly.candidates[0].sourceRow, 554);
  assert.equal(field(pdfOnly, 'revision').referenceMissing, 'No matching register row');
  assert.equal(field(pdfOnly, 'revision').pdf, '0.1');
  assert.equal(referenceOnly.kind, 'referenceOnly');
  assert.equal(field(referenceOnly, 'revision').pdfMissing, 'No matching PDF sheet');
  assert.equal(field(referenceOnly, 'revision').reference, '0.1');
});

test('comparison preserves the original reading separately from any correction used', () => {
  const row = sheet('S-MY2-2022A-2.1', 'O.1');
  row.values.revision.override = '0.1';
  const [item] = compareAgainstReference([row], [{ number: 'S-MY2-2022A-2.1', revision: '0.1' }]).drawings;
  assert.equal(item.kind, 'complete');
  assert.deepEqual(field(item, 'revision'), {
    reference: '0.1', referenceMissing: 'Blank in register',
    pdf: 'O.1', pdfMissing: 'No value read from PDF', corrected: true, reviewed: '0.1',
  });
});

test('paired blanks differ from an ambiguous or provisional counterpart', () => {
  const [paired] = compareAgainstReference([sheet('A-1001')], [{ number: 'A-1001', revision: '' }]).drawings;
  assert.equal(paired.checks.find(check => check.id === 'revision').kind, 'blank');
  assert.equal(field(paired, 'revision').referenceMissing, 'Blank in register');
  assert.equal(field(paired, 'revision').pdfMissing, 'No value read from PDF');
  const [duplicate] = compareAgainstReference([sheet('A-1001')], [{ number: 'A-1001' }, { number: 'A-1001' }]).drawings;
  assert.equal(field(duplicate, 'number').referenceMissing, 'No unique register row');
  const [provisional] = compareAgainstReference([], [{ number: 'A-1001' }], 1).drawings;
  assert.equal(field(provisional, 'number').pdfMissing, 'PDF match not yet verified');
});
