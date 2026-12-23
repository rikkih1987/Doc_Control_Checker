import assert from 'node:assert/strict';
import test from 'node:test';
import {filterIntakeItems,intakeConnection,intakeExtraction,intakeSkipped,intakePageSize} from '../src/intake-dashboard.js';
test('large intake filters leave expensive rule getters lazy and keep reconnects separate',()=>{
  const items=Array.from({length:5000},(_,i)=>({name:'Drawing-'+i,loaded:'done',extraction:'done',row:{confirmed:true,issues:[],number:'X'+i},get result(){throw Error('detailed result should be lazy');}}));
  items[10]={name:'Old.pdf',loaded:'notRun',extraction:'done',row:{confirmed:true,issues:[]}};
  items[11]={name:'Skip.pdf',loaded:'skipped',extraction:'notRun'};
  items[12]={name:'Partial.pdf',loaded:'done',extraction:'waiting'};
  const num=row=>row.number;
  assert.equal(filterIntakeItems(items,'all','',num).length,5000);
  assert.deepEqual(filterIntakeItems(items,'needs','',num).map(i=>i.name),['Old.pdf','Skip.pdf','Partial.pdf']);
  assert.deepEqual(filterIntakeItems(items,'skipped','',num).map(i=>i.name),['Skip.pdf']);
  assert.equal(filterIntakeItems(items,'all','x4999',num)[0].name,'Drawing-4999');
  assert.equal(intakePageSize,25);
  assert.deepEqual(intakeConnection(items[10]),['Needs reconnect','amber']);
  assert.deepEqual(intakeExtraction(items[10]),['Saved extraction','blue']);
  assert.equal(intakeSkipped(items[10]),false);
});
