import test from 'node:test';
import assert from 'node:assert/strict';
import {createPdfParserPool} from '../src/pdf-parser-pool.js';

test('three parsers are reused with simultaneous leases and retired independently',()=>{
  let n=0;const destroyed=[];
  const pool=createPdfParserPool(()=>{const worker=++n;return {worker,destroy(){destroyed.push(worker);}}});
  const leases=Array.from({length:6},()=>pool.acquire());
  assert.deepEqual(leases.map(x=>x.worker),[1,2,3,1,2,3]);
  leases[0].retire();leases[0].release();assert.deepEqual(destroyed,[]);
  const replacement=pool.acquire();assert.equal(replacement.worker,4);
  leases[3].release();assert.deepEqual(destroyed,[1]);
  pool.setLimit(1);
  for(const l of [...leases,replacement])l.release();
  assert.equal(pool.acquire().worker,2);
  assert.deepEqual(destroyed,[1,3,4]);
});
