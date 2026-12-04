import test from 'node:test';
import assert from 'node:assert/strict';
import { scanPdfFolders } from '../src/folder-scan.js';
import { packCoverage } from '../src/issue-pack.js';

const wait = ms => new Promise(resolve => setTimeout(resolve,ms));
const pdf = name => ({kind:'file',name,getFile() { throw new Error('Discovery must not read PDF bytes.'); }});
function folder(name, values, {delay = 0, hooks, stall = false} = {}) {
  return {
    kind:'directory',name,
    async *values() {
      hooks?.start();
      try {
        for (const value of values) { if (delay) await wait(delay); yield value; }
        if (stall) await new Promise(() => {});
      } finally { hooks?.finish(); }
    },
  };
}

test('scans 500 PDFs across subfolders with bounded concurrency and keeps stable paths', async () => {
  let active = 0, peak = 0;
  const hooks = {start() { peak = Math.max(peak,++active); },finish() { active--; }};
  const children = Array.from({length:10},(_,i) => folder(`Discipline-${i}`,
    Array.from({length:50},(_,j) => pdf(`S-${j}.pdf`)), {delay:2,hooks}));
  const root = folder('Issue',[{kind:'file',name:'register.xlsx'},...children]);
  const result = await scanPdfFolders(root,{concurrency:4,idleMs:500});
  assert.equal(result.files.length,500);
  assert.equal(result.files[0].path,'Issue/Discipline-0/S-0.pdf');
  assert.equal(result.files.at(-1).path,'Issue/Discipline-9/S-49.pdf');
  assert.equal(peak,4);
  assert.equal(result.completed.size,11);
  assert.equal(result.failed.size,0);
});

test('a stalled branch is recorded without hiding healthy sibling PDFs', async () => {
  const root = folder('Issue', [folder('Stalled',[pdf('found-first.pdf')],{stall:true}), folder('Healthy',[pdf('S-1.pdf')])]);
  const result = await scanPdfFolders(root,{idleMs:30});
  assert.deepEqual(result.files.map(file => file.name),['S-1.pdf','found-first.pdf']);
  assert.match(result.failed.get('Issue/Stalled'),/Folder scan timed out/);
  assert(result.completed.has('Issue/Healthy'));
  assert(!result.completed.has('Issue/Stalled'));
  const skipped = packCoverage([],[],result.failed);
  assert.equal(skipped.items[0].stage,'Folder scan');
  assert.equal(skipped.incomplete,true);
});

test('stop preserves found PDFs and flags incomplete discovery even if a provider never responds', async () => {
  const signal = new AbortController();
  const timer = setTimeout(() => signal.abort(),40);
  try {
    const result = await scanPdfFolders(folder('Issue',[pdf('S-1.pdf'),folder('Stalled',[],{stall:true})]),{
      idleMs:5_000,signal:signal.signal,
    });
    assert.equal(result.stopped,true);
    assert.deepEqual(result.files.map(file => file.name),['S-1.pdf']);
    assert.match(result.failed.get('Issue'),/Folder scan stopped early/);
  } finally {clearTimeout(timer);}
});

test('flat-folder mode never calls nested folder iterators', async () => {
  let entered = false;
  const nested = {kind:'directory',name:'Archives',values(){entered = true; throw new Error('Do not open');}};
  const result = await scanPdfFolders(folder('Issue',[pdf('S-1.pdf'),nested]),{includeSubfolders:false});
  assert.equal(entered,false);
  assert.equal(result.childFolders,1);
  assert.deepEqual(result.files.map(file => file.name),['S-1.pdf']);
});
