import test from 'node:test';
import assert from 'node:assert/strict';
import {createPdfCache} from '../src/pdf-cache.js';
test('cache bounds the decoded working set, pins the preview, and reopens verified files on demand', async () => {
  let decoded = 0, reopen;
  const source = (name,numPages=1) => {
    decoded++;
    return {pdf:{name,numPages},async close(){decoded--;}};
  };
  let preview;
  const cache = createPdfCache(async (file,options) => {
    reopen = options;
    return source(file.name);
  },{limit:3,pinned:entry => entry===preview});
  preview = cache.register({hash:'preview',pages:1},{name:'preview',size:42},source('preview'));
  const entries = [];
  for (let i=0;i<30;i++) {
    entries.push(cache.register({hash:String(i),pages:1},{name:String(i),size:42},source(String(i))));
    await cache.trim();
    assert.equal(decoded,Math.min(i+2,3));
  }
  const lease = await entries[0].acquire();
  assert.equal(lease.pdf.name,'0');
  assert.equal(reopen.knownHash,'0');
  assert.equal(reopen.ranged,true);
  await cache.trim();
  assert.equal(decoded,3);
  lease.release();
  lease.release();
  for (const entry of [preview,...entries]) await entry.close();
  assert.equal(decoded,0);
});
test('cache evicts oversized unpinned PDFs and refuses a changed page count on reopen', async () => {
  const cache = createPdfCache(async () => ({pdf:{numPages:2},close:async()=>{}}),{limit:6,byteLimit:30});
  let closed = false;
  const entry = cache.register({hash:'one',pages:1},{size:100},{pdf:{numPages:1},close:async()=>{closed=true;}});
  await cache.trim();
  assert(closed);
  await assert.rejects(entry.acquire(),/changed or was disconnected/);
});
