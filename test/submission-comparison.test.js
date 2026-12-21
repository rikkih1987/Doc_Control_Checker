import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRules } from '../src/checks.js';
import { summariseSubmissionComparison as summary } from '../src/submission-comparison.js';
import { matchesReviewKinds, parseReviewKinds, toggleReviewKind } from '../src/review-workbench.js';

const a={number:1}, b={number:2};
const match={kind:'complete',number:'A-001',row:a,checks:[]};
const differs={kind:'partial',number:'A-002',row:b,checks:[{kind:'differs',label:'Revision',expected:'P04',extracted:'P03'}]};
const extra={kind:'referenceOnly',number:'A-003',row:null,checks:[]};
const complete={drawings:[match,extra],coverage:{pending:0,incomplete:false}};
const comparison={...complete,drawings:[match,differs,extra]};

test('saved Compare policy round-trips, older profiles remain optional',()=>{
  assert.equal(parseRules().referenceComparisonMode,'optional');
  assert.equal(parseRules(JSON.parse(JSON.stringify(parseRules({referenceComparisonMode:'required'})))).referenceComparisonMode,'required');
});
test('optional status does not block; a required missing, stale or pending comparison does',()=>{
  assert.equal(summary().label,'Not configured');
  assert.equal(summary({configured:true}).label,'Optional · Not run');
  assert.deepEqual(summary({configured:true}).blockers,[]);
  assert.match(summary({required:true}).blockers[0],/required reference register/);
  assert.equal(summary({required:true,seen:true,stale:true,comparison}).status,'stale');
  assert.equal(summary({required:true,seen:true,comparison:{...complete,coverage:{pending:20}},rows:[a]}).blockers.length,1);
});
test('mapped mismatches are reported independently and block only when required',()=>{
  const state=summary({configured:true,seen:true,comparison,rows:[a,b],details:true});
  assert.equal(state.status,'differences');
  assert.equal(state.matches,1);
  assert.deepEqual(state.drawings[1].fields,[{label:'Revision',result:'Values differ',expected:'P04',extracted:'P03'}]);
  assert.deepEqual(state.registerOnly,['A-003']);
  assert.deepEqual(state.blockers,[]);
  assert.equal(summary({required:true,seen:true,comparison,rows:[a,b]}).blockers.length,1);
});
test('a register-only row does not block a partial submission but a missing submitted result does',()=>{
  assert.deepEqual(summary({required:true,seen:true,comparison:complete,rows:[a]}).blockers,[]);
  assert.equal(summary({required:true,seen:true,comparison:complete,rows:[a,b]}).unresolved,1);
  assert.equal(summary({required:true,seen:true,comparison:complete,rows:[a,b]}).blockers.length,1);
});
test('assignment-scoped HTML loads only the allowed drawings, no other register-only numbers',()=>{
  const r=summary({configured:true,seen:true,comparison,rows:[a],details:true,globalScope:false});
  assert.equal(r.status,'matched');
  assert.equal(r.drawings.length,1);
  assert.deepEqual(r.registerOnly,[]);
});
test('counted status chips toggle independently and use OR within the group',()=>{
  const kinds=parseReviewKinds(toggleReviewKind('blocking','warning'));
  assert.deepEqual(kinds,['blocking','warning']);
  assert.ok(matchesReviewKinds(kinds,new Set(['warning'])));
  assert.ok(matchesReviewKinds(kinds,new Set(['blocking'])));
  assert.ok(!matchesReviewKinds(kinds,new Set(['pending'])));
  assert.equal(toggleReviewKind('blocking,warning','warning'),'blocking');
  assert.equal(toggleReviewKind('blocking',''),'');
});
