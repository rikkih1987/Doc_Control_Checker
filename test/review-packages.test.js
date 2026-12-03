import assert from 'node:assert/strict';
import test from 'node:test';
import {
  filterReviewIssues, matchesReviewFacets, matchesReviewSearch, reviewDrawingGroup,
  reviewGroups, reviewIssue, reviewPackageValue, reviewUnpackaged, sheetReviewMeta,
} from '../src/review-workbench.js';

const row = (number, packages) => ({
  input: { key: 'input', name: `sheet-${number}.pdf` }, number, packages,
  values: { number: { value: `TEST-${number}` }, revision: { value: 'P01' } },
  template: { name: 'Layout' },
});

const issue = row => reviewIssue(row, { field: 'number', text: 'Check number', group: 'Identity' }, {}, true, sheetReviewMeta(row));

test('package membership is trimmed, deduplicated and searchable', () => {
  const meta = sheetReviewMeta(row(1, [' North Wing ', 'Structure', 'north wing', null, '', 1]));
  assert.deepEqual(meta.packages, ['North Wing', 'Structure']);
  assert.equal(matchesReviewSearch('TEST-1 north wing', meta.search), true);
  assert.equal(matchesReviewSearch('unpackaged', sheetReviewMeta(row(2)).search), true);
  assert.equal(matchesReviewFacets(meta, { package: reviewPackageValue('Structure'), revision: 'P01' }), true);
  assert.equal(matchesReviewFacets(meta, { package: reviewPackageValue('Structure'), revision: 'P02' }), false);
  assert.equal(matchesReviewFacets(meta, { package: reviewUnpackaged }), false);
  assert.equal(matchesReviewFacets(sheetReviewMeta(row(2)), { package: reviewUnpackaged }), true);
});

test('multi-package issue groups overlap, but filters and all matching never duplicate an issue', () => {
  const multi = issue(row(1, ['Structure', 'North Wing']));
  const single = issue(row(2, ['North Wing']));
  const unassigned = issue(row(3, []));
  const entries = [multi, single, unassigned];
  const result = filterReviewIssues(entries, { package: '', state: 'attention' });
  assert.deepEqual(result, entries);
  assert.deepEqual(reviewGroups(result, 'package').map(([name, items]) => [name, items.length]),
    [['North Wing', 2], ['Structure', 1], ['Unpackaged', 1]]);
  const selected = reviewPackageValue('Structure');
  const filtered = filterReviewIssues(entries, { package: selected });
  assert.deepEqual(filtered, [multi]);
  assert.deepEqual(reviewGroups(filtered, 'package', selected).map(([name]) => name), ['Structure']);
  assert.deepEqual(filterReviewIssues(entries, { package: reviewUnpackaged }), [unassigned]);
});

test('the Drawings grid uses a stable combined group without duplicating rows', () => {
  const alphaBeta = sheetReviewMeta(row(1, ['Beta', 'Alpha']));
  const betaAlpha = sheetReviewMeta(row(2, ['Alpha', 'Beta']));
  assert.equal(reviewDrawingGroup(alphaBeta, 'package'), 'Alpha + Beta');
  assert.equal(reviewDrawingGroup(betaAlpha, 'package'), 'Alpha + Beta');
  assert.equal(reviewDrawingGroup(alphaBeta, 'package', reviewPackageValue('Beta')), 'Beta');
  assert.equal(reviewDrawingGroup(alphaBeta, 'template'), 'Layout');
  assert.equal(reviewDrawingGroup(sheetReviewMeta(row(3)), 'package'), 'Unpackaged');
  assert.equal(reviewDrawingGroup(sheetReviewMeta(row(4)), ''), null);
});

test('an actual package named Unpackaged is distinct from missing membership', () => {
  const actual = issue(row(1, ['Unpackaged']));
  const unassigned = issue(row(2));
  const results = reviewGroups([actual, unassigned], 'package');
  assert.deepEqual(new Set(results.map(([, , key]) => key)), new Set([reviewPackageValue('Unpackaged'), reviewUnpackaged]));
  assert.deepEqual(filterReviewIssues([actual, unassigned], { package: reviewUnpackaged }), [unassigned]);
  assert.deepEqual(filterReviewIssues([actual, unassigned], { package: reviewPackageValue('Unpackaged') }), [actual]);
});
