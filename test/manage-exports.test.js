import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRules } from '../src/checks.js';
import { exportColumnDraft } from '../src/manage-exports.js';

test('automatic export includes mapped fields and editing the draft does not mutate applied columns', () => {
  const rules = parseRules();
  const draft = exportColumnDraft(rules, new Map([['number', 'Number'], ['custom:ZONE', 'Zone']]));
  assert.equal(draft.filter(({ id }) => id === 'number').length, 1);
  assert.deepEqual(draft.at(-1), { id: 'custom:ZONE', label: 'Zone' });
  draft[0].label = 'Temporary heading';
  assert.notEqual(rules.columns[0].label, 'Temporary heading');
  assert.equal(rules.columns.some(({ id }) => id === 'custom:ZONE'), false);
});

test('explicit columns stay ordered and are not repopulated until reset', () => {
  const fields = new Map([['number', 'Number'], ['title', 'Title'], ['custom:ZONE', 'Zone']]);
  const onlyTitle = parseRules({ columnsConfigured: true, columns: [{ id: 'title', label: 'Sheet title' }] });
  assert.deepEqual(exportColumnDraft(onlyTitle, fields), [{ id: 'title', label: 'Sheet title' }]);
  const reset = exportColumnDraft(parseRules(), fields);
  assert.ok(reset.some(({ id }) => id === 'number'));
  assert.ok(reset.some(({ id }) => id === 'custom:ZONE'));
});

test('saved export-only changes preserve drawing checks, packages and reference mapping', () => {
  const original = parseRules({ drawingChecks: [{ field: 'number', kind: 'required' }],
    drawingPackages: [{ name: 'East', phrases: ['East wing'] }] });
  const changed = parseRules({ ...original, columnsConfigured: true, columns: [
    { id: 'title', label: 'Sheet title' }, { id: 'number', label: 'Sheet code' },
  ]});
  assert.deepEqual(changed.drawingChecks, original.drawingChecks);
  assert.deepEqual(changed.drawingPackages, original.drawingPackages);
  assert.deepEqual(changed.referenceMapping, original.referenceMapping);
  assert.deepEqual(changed.columns.map(c => c.label), ['Sheet title', 'Sheet code']);
  assert.throws(() => parseRules({ ...changed, columns: [
    { id: 'number', label: 'Same title' }, { id: 'title', label: 'same title' },
  ]}), /different export heading/);
});
