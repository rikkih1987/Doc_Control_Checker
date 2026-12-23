import test from 'node:test';
import assert from 'node:assert/strict';
import {createPdfDiskStage} from '../src/pdf-disk-stage.js';
const key='a'.repeat(64),other='b'.repeat(64);
function fixture(){
  const dirs=new Map();
  const root={async getDirectoryHandle(name){
    const files=new Map();dirs.set(name,files);
    return {async getFileHandle(name,{create=false}={}){
      if(!files.has(name)&&!create)throw new Error('missing');
      return {async getFile(){return files.get(name);},
        async createWritable(){let data;return {async write(x){data=x;},async close(){files.set(name,data);},async abort(){}};}};
    },async removeEntry(name){files.delete(name);}};
  },async removeEntry(name){dirs.delete(name);}};
  return {root,dirs};
}
test('staging is opt-in, bounded, deduplicated and clears only owned scratch folder',async()=>{
  const {root,dirs}=fixture();
  dirs.set('unrelated',new Map());
  const stage=createPdfDiskStage({limit:6});
  const f=new File(['abc'],'original.pdf');
  await stage.put(key,f);assert.equal(dirs.size,1);
  await stage.start(root);const name=stage.name;
  await stage.put(key,f);await stage.put(key,f);
  assert.equal(stage.bytes,3);
  assert.equal(await (await stage.get(key,3)).text(),'abc');
  assert.equal(await stage.get(key,4),undefined);
  await stage.put(other,new File(['abcd'],'other.pdf'));assert.equal(stage.bytes,3);
  assert.equal(await stage.get(other,4),undefined);
  await stage.clear();assert.equal(stage.active,false);assert.equal(dirs.has(name),false);assert.equal(dirs.has('unrelated'),true);
});
test('disk write failure leaves original usable; deletion failure reports the owned folder',async()=>{
  const {root,dirs}=fixture();
  const orig=root.getDirectoryHandle;
  root.getDirectoryHandle=async name=>{const d=await orig(name);d.getFileHandle=async()=>{throw new Error('disk full');};return d;};
  const stage=createPdfDiskStage();await stage.start(root);
  const name=stage.name;await stage.put(key,new File(['abc'],'a.pdf'));assert.equal(stage.bytes,0);assert.equal(stage.failures,1);
  const remove=root.removeEntry;root.removeEntry=async()=>{throw new Error('denied');};
  assert.equal(await stage.clear(),false);assert.deepEqual(stage.cleanupFailures,[name]);
  root.removeEntry=remove;assert.equal(await stage.clear(),true);assert.equal(dirs.size,0);
});
