import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultRetryTimeouts, retryTimeoutMs, validateRetryTimeouts } from '../src/retry-timeouts.js';
test('default deadlines are stage-specific and later attempts are monotonic',()=>{
 assert.deepEqual(['load','text','ocr'].map(s=>[0,1,2].map(i=>retryTimeoutMs(defaultRetryTimeouts,s,i))),[[10000,60000,120000],[10000,60000,120000],[15000,60000,120000]]);
 assert.equal(validateRetryTimeouts({...defaultRetryTimeouts,fastOcr:60}),null);
 assert.equal(validateRetryTimeouts({...defaultRetryTimeouts,final:61}).final,61);
 assert.equal(validateRetryTimeouts({...defaultRetryTimeouts,retry:'',final:120}),null);
 assert.equal(retryTimeoutMs({},'ocr',0),15000);
});
