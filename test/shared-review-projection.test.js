import test from 'node:test';
import assert from 'node:assert/strict';
import { checkRegister, parseRules } from '../src/checks.js';
import { issueKey, openIssues } from '../src/review-decisions.js';
import { captureSharedBaseline, applySharedReviewState } from '../src/shared-review-projection.js';
import { sharedSheetKey, sharedSheetReviewBasis } from '../src/shared-review.js';

function fixture(revision = 'P02') {
  const row = { input: { key: 'pdf-key', name: 'S-1001.pdf', pages: 1 }, number: 1,
    template: { name: 'Layout' }, values: { number: { value: 'S-1001' }, revision: { value: revision } } };
  const rules = parseRules({ drawingChecks: [{ field: 'revision', kind: 'allowed', values: ['P03', 'P04'] }] });
  checkRegister([row], rules);
  return { row, rules, baseline: captureSharedBaseline([row]), sheetKey: sharedSheetKey(row) };
}

test('apply a named decision without losing the immutable solo baseline', () => {
  const { row, rules, baseline, sheetKey } = fixture();
  const key = issueKey(row, row.issues[0]);
  const state = { decisions: { x: { id: 'decision-01', sheetKey, issueKey: key, decision: { outcome: 'approve', reason: 'Prior issue' }, actor: 'Alex', at: '2026-12-03T20:00:00Z' } } };
  assert.equal(applySharedReviewState([row], baseline, state, rules), 0);
  assert.equal(openIssues(row).length, 0);
  assert.equal(row.decisions[key].actor, 'Alex');
  applySharedReviewState([row], baseline, {}, rules);
  assert.equal(openIssues(row).length, 1);
});

test('a correction invalidates an earlier clean-sheet confirmation even when the new value passes', () => {
  const { row, rules, baseline, sheetKey } = fixture('P03');
  const state = { confirmations: { x: { sheetKey, confirmed: true, actor: 'Alex', at: '2026-12-03', reviewBasis: [] } } };
  applySharedReviewState([row], baseline, state, rules);
  assert.equal(row.confirmed.actor, 'Alex');
  state.corrections = { x: { id: 'correction-01', sheetKey, correction: { field: 'revision', value: 'P04' } } };
  applySharedReviewState([row], baseline, state, rules);
  assert.equal(row.values.revision.override, 'P04');
  assert.equal(openIssues(row).length, 0);
  assert.equal(row.confirmed, null);
  state.confirmations.x.reviewBasis = sharedSheetReviewBasis(state, sheetKey);
  applySharedReviewState([row], baseline, state, rules);
  assert.equal(row.confirmed.actor, 'Alex');
});
