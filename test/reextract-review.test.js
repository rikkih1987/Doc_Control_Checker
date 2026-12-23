import test from 'node:test';
import assert from 'node:assert/strict';
import {uniqueExtractionQueue,reviewFresh,interruptedReExtraction} from '../src/reextract-review.js';
test('one extraction job per sheet, retaining the existing manual values',()=>{
  const old={input:{key:'a'},number:1,values:{number:{value:'A',override:'B'}}};
  const pending={input:{key:'a'},number:1};
  const other={input:{key:'a'},number:2};
  assert.deepEqual(uniqueExtractionQueue([old,pending,other]),[old,other]);
});
test('only fresh rows are reviewable and an interruption cannot resurrect old decisions',()=>{
  const old={input:{key:'a'},number:1,values:{number:{override:'B'}},confirmed:{at:'before'},decisions:{k:{outcome:'approve'}},pendingOcr:['title']};
  const fresh={...old,confirmed:null,decisions:{}};
  const run={reextracting:new Set([old])};
  assert.equal(reviewFresh(old,run),false);assert.equal(reviewFresh(fresh,run),true);
  const stale=interruptedReExtraction(old);
  assert.equal(stale.confirmed,null);assert.deepEqual(stale.decisions,{});assert.deepEqual(stale.pendingOcr,[]);
  assert.match(stale.error,/Retry skipped extraction/);assert.equal(stale.values.number.override,'B');assert.ok(old.confirmed);
});
