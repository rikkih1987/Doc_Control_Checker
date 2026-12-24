import test from 'node:test';
import assert from 'node:assert/strict';
import {mergePdfFolderSources,matchingPdfFolders,savedPdfFiles} from '../src/pdf-folder-reconnect.js';
test('saved reconnect enumerates only exact missing identities, and directory permissions remain local',async()=>{
 const calls=[];
 const root={name:'Drawings',async getDirectoryHandle(name){calls.push(name);return {async getFileHandle(name){calls.push(name);return {getFile:async()=>name}}}}};
 const inputs=[{key:'one',name:'A.pdf',path:'Original/nested/A.pdf'},{key:'two',name:'B.pdf',path:'Original/nested/B.pdf'},{key:'new',name:'C.pdf'}];
 const sources=mergePdfFolderSources([],root,[{key:'one',parts:['nested','A.pdf']},{key:'two',parts:['nested','B.pdf']},{key:'unsafe',parts:['..','other.pdf']}]);
 const chosen=matchingPdfFolders(sources,inputs,new Map([['two',{}]]));
 assert.equal(chosen.length,1);assert.equal(chosen[0].entries.length,1);
 const [file]=savedPdfFiles(chosen[0],inputs);
 assert.equal(file.sourceInputKey,'one');assert.equal(file.path,inputs[0].path);
 assert.equal(await file.getFile(),'A.pdf');assert.deepEqual(calls,['nested','A.pdf']);
 const changed=mergePdfFolderSources(sources,{name:'Moved'},[{key:'one',parts:['A.pdf']}]);
 assert.equal(changed.length,2);assert.deepEqual(changed[0].entries.map(e=>e.key),['two']);
 assert.equal(changed[1].name,'Moved');
});
