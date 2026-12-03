import test from 'node:test';
import assert from 'node:assert/strict';
import { addCoverageColumns } from '../src/register-files.js';
import { parseTemplate } from '../src/templates.js';

test('shared draft CSVs include status and scope stamp without changing solo export columns', () => {
  const coverage = { label: 'No outstanding extraction gaps', pending: 0, failed: 0, items: [] };
  const rows = [['Drawing no.'], ['S-001'], ['S-002']];
  const solo = addCoverageColumns(rows, coverage);
  assert.equal(solo[0].length, 3);
  const sharedExport = { status: 'DRAFT · sync unavailable', pack: 'pack-test / v1', synced: '2026-12-03T21:00:00.000Z', actor: 'Lead' };
  const shared = addCoverageColumns(rows, { ...coverage, sharedExport });
  assert.equal(shared[0][3], 'Shared review export status');
  assert.deepEqual(shared[1].slice(3), Object.values(sharedExport));
  assert.deepEqual(shared[2].slice(3), shared[1].slice(3));
});

test('a session can keep an unmapped template draft without accepting it for extraction', () => {
  const template = { version: 4, name: 'Draft work', boxes: {}, criteria: [{ scope: 'area', text: 'TITLE' }] };
  const draft = parseTemplate(template, { draft: true });
  assert.equal(draft.name, 'Draft work');
  assert.equal(draft.criteria[0].text, 'TITLE');
  assert.deepEqual(draft.boxes, {});
  assert.throws(() => parseTemplate(template), /no capture boxes/);
});
