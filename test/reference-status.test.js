import test from 'node:test';
import assert from 'node:assert/strict';
import {referenceStatusMetrics} from '../src/reference-status.js';

test('reference intake metrics distinguish duplicate groups and all skipped rows',()=>{
  const rows=[{number:'A-001'},{number:'A-002'},{number:' a-002 '},{number:'A-003'},{number:'A-003'},{number:'A-003'},{number:''}];
  const metrics=referenceStatusMetrics(rows,{blank:1,excluded:1,scanned:8});
  assert.deepEqual(metrics.map(({label,value,tone,detail})=>[label,value,tone,detail]),[
    ['Expected drawings',1,'ready',undefined],
    ['Duplicate numbers',2,'warning','5 rows skipped'],
    ['Blank numbers',1,'warning',undefined],
    ['Outside scope',1,'neutral',undefined],
    ['Rows read',8,'neutral',undefined],
  ]);
});

test('reference intake without raw read stats shows only known counts',()=>{
  const metrics=referenceStatusMetrics([{number:'A-001'}]);
  assert.equal(metrics.length,2);
  assert.equal(metrics[0].value,1);
  assert.equal(metrics[1].value,0);
  assert.equal(metrics[1].tone,'neutral');
});
