import test from 'node:test';
import assert from 'node:assert/strict';
import {deriveReplacementSnapshot,replacementRecord} from '../src/drawing-replacements.js';
import {publishSharedReview,readSharedReview,sharedSheetKey,writeSharedReviewEvent,writeSharedReplacements} from '../src/shared-review.js';
const missing = () => new DOMException('Missing', 'NotFoundError');
class Directory {
  constructor(store = new Map(), behavior = {}) { this.store = store; this.behavior = behavior; this.kind = 'directory'; }
  async *entries() { for (const [name, entry] of this.store) yield [name, entry]; }
  async getDirectoryHandle(name, { create } = {}) {
    if (!this.store.has(name)) {
      if (!create) throw missing();
      this.store.set(name, new Directory(new Map(), this.behavior));
    }
    return this.store.get(name);
  }
  async getFileHandle(name, { create } = {}) {
    if (!this.store.has(name)) {
      if (!create) throw missing();
      const state = { text: '', revision: Date.now() };
      const behavior = this.behavior;
      this.store.set(name, {
        kind: 'file', state,
        async getFile() { return { size: state.text.length, lastModified: state.revision, text: async () => state.text }; },
        async createWritable() {
          if (behavior.denyWrite && name.startsWith('decision-')) throw new DOMException('Test share unavailable', 'NotAllowedError');
          let draft;
          return {
            write: async text => { draft = text; },
            close: async () => { state.text = draft; state.revision++; },
            abort: async () => { draft = undefined; },
          };
        },
      });
    }
    return this.store.get(name);
  }
  async removeEntry(name) { this.store.delete(name); }
}


const layout={version:4,name:'Test layout',boxes:{number:{x:.1,y:.1,width:.2,height:.2}}};
const base={type:'hdr-doc-control-session',version:1,templates:[layout],rules:{drawingChecks:[]},
 expected:['A.pdf','B.pdf'],inputs:[
 {key:'a',name:'A.pdf',hash:'a'.repeat(64),pages:1},
 {key:'b',name:'B.pdf',hash:'b'.repeat(64),pages:1}],
 rows:[{inputKey:'a',number:1,template:layout,values:{number:{value:'A'}}},{inputKey:'b',number:1,template:layout,values:{number:{value:'B'}},confirmed:{actor:'Rikki',at:'2026-12-23T10:00:00Z'}}]};
function replacement(packId,from=base.inputs[0],key='a2',sha='c',resolves=[]){
 const input={key,name:'A-new.pdf',hash:sha.repeat(64),pages:1};
 const reading={inputKey:input.key,number:1,template:layout,values:{number:{value:'A'}},decisions:{},confirmed:null};
 return replacementRecord({packId,actor:'Jordan',actorName:'Jordan',from,previous:{input:from,number:'A',findings:[{message:'Before correction'}]},reading,input,resolves});
}
test('replacement forks retain original, explicit resolution applies only chosen version, preserves other QA',()=>{
 const x=replacement(null),y=replacement(null,base.inputs[0],'a3','d');
 const conflict=deriveReplacementSnapshot(base,[x,y]);
 assert.equal(conflict.conflicts.length,1);assert.deepEqual(conflict.snapshot.inputs.map(i=>i.key),['a','b']);
 const resolved=replacement(null,base.inputs[0],'a4','e',[x.id,y.id]);
 const latest=deriveReplacementSnapshot(base,[x,y,resolved]);
 assert.equal(latest.invalid.length,0);assert.equal(latest.conflicts.length,0);
 assert.deepEqual(latest.snapshot.inputs.map(i=>i.key),['a4','b']);
 assert.equal(latest.snapshot.rows[1].confirmed.actor,'Rikki');assert.equal(latest.snapshot.rows[0].confirmed,null);
 assert.deepEqual(latest.snapshot.expected,['A-new.pdf','B.pdf']);assert.equal(latest.snapshot.replacementHistory.length,3);
});
test('shared reviewers can replace a drawing; stale old actions are rejected and unrelated approval remains',async()=>{
 const folder=new Directory(),other=new Directory(folder.store);
 const team=[{id:'Rikki',name:'Rikki',active:true,role:'reviewer'},{id:'Jordan',name:'Jordan',active:true,role:'reviewer'}];
 const {pack}=await publishSharedReview(folder,{snapshot:base,lead:'Rikki',publisher:'Rikki',team});
 const a=sharedSheetKey(base.rows[0]),b=sharedSheetKey(base.rows[1]);
 await writeSharedReviewEvent(folder,pack,{kind:'confirm',actor:'Rikki',sheetKey:b,confirmed:true,reviewBasis:[]});
 await writeSharedReviewEvent(folder,pack,{kind:'confirm',actor:'Rikki',sheetKey:a,confirmed:true,reviewBasis:[]});
 const rec=replacement(pack.id);
 await writeSharedReplacements(other,pack,'Jordan',[rec]);
 const latest=await readSharedReview(folder,{verify:true});
 assert.equal(latest.pack.id,pack.id);assert.deepEqual(latest.pack.snapshot.inputs.map(i=>i.key),['a2','b']);
 assert.equal(latest.confirmations[a],undefined);assert.equal(latest.confirmations[b].actor,'Rikki');
 await assert.rejects(writeSharedReplacements(folder,pack,'Jordan',[replacement(pack.id)]),/already replaced/);
 await assert.rejects(writeSharedReviewEvent(folder,pack,{kind:'confirm',actor:'Rikki',sheetKey:a,confirmed:true,reviewBasis:[]}),/no longer part/);
 const next=sharedSheetKey(latest.pack.snapshot.rows[0]);
 await writeSharedReviewEvent(other,latest.pack,{kind:'confirm',actor:'Jordan',sheetKey:next,confirmed:true,reviewBasis:[]});
 assert.equal((await readSharedReview(folder)).confirmations[next].actor,'Jordan');
});
test('competing concurrent uploads do not overwrite each other and can be resolved by any reviewer',async()=>{
 const folder=new Directory(),other=new Directory(folder.store);
 const team=[{id:'Rikki',name:'Rikki',active:true,role:'reviewer'},{id:'Jordan',name:'Jordan',active:true,role:'reviewer'}];
 const {pack}=await publishSharedReview(folder,{snapshot:base,lead:'Rikki',publisher:'Rikki',team});
 const x=replacement(pack.id),y=replacement(pack.id,base.inputs[0],'a3','d');
 const writes=await Promise.allSettled([writeSharedReplacements(folder,pack,'Rikki',[x]),writeSharedReplacements(other,pack,'Jordan',[y])]);
 const latest=await readSharedReview(folder,{verify:true});
 if(writes.every(r=>r.status==='fulfilled')){
  assert.equal(latest.replacementConflicts.length,1);
  assert.deepEqual(latest.pack.snapshot.inputs.map(i=>i.key),['a','b']);
  const resolved=replacement(pack.id,base.inputs[0],'a4','e',latest.replacementConflicts[0].records.map(r=>r.id));
  await writeSharedReplacements(other,latest.pack,'Jordan',[resolved]);
  const after=await readSharedReview(folder);assert.equal(after.conflicts.length,0);
  assert.deepEqual(after.pack.snapshot.inputs.map(i=>i.key),['a4','b']);
  assert.equal(after.replacements.length,3);
 }else{
  assert.equal(writes.filter(r=>r.status==='fulfilled').length,1);
  assert.equal(latest.pack.snapshot.inputs.length,2);
 }
});
