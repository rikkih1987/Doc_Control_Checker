import test from 'node:test';
import assert from 'node:assert/strict';
import {recentWorkspaces,rememberWorkspace,sharedResumeTarget,usableFolder} from '../src/recent-workspaces.js';
test('same name projects and shared review are distinct and stable by identity',()=>{
 const profiles=[{name:'MOR1A'},{name:'Old',archived:true,projectPin:{projectId:'old'}}];
 const records=[{kind:'project',id:'project-a',name:'MOR1A',openedAt:5},
   {kind:'review',id:'review-a',name:'MOR1A',openedAt:8,originId:'origin-a'},
   {kind:'project',id:'old',name:'Old',openedAt:9}];
 const rows=recentWorkspaces(profiles,records);
 assert.deepEqual(rows.map(r=>r.kind),['review','project','solo']);
 const updated=rememberWorkspace(records,{kind:'review',id:'review-a',name:'Renamed',openedAt:10});
 assert.equal(updated.filter(r=>r.id==='review-a').length,1);
 assert.equal(updated[0].name,'Renamed');
 assert.equal(sharedResumeTarget({reviewOriginId:'origin-a'},records).id,'review-a');
 assert.equal(sharedResumeTarget({reviewOriginId:'different'},records),null);
 assert.equal(sharedResumeTarget(null,records).id,'review-a');
});
test('saved folder requests access when needed; denial cannot select a different folder',async()=>{
 const folder={queryPermission:async()=> 'prompt',requestPermission:async()=> 'granted'};
 assert.equal(await usableFolder(folder,'readwrite'),folder);
 assert.equal(await usableFolder({requestPermission:async()=> 'denied'},'readwrite'),null);
 assert.equal(await usableFolder(null,'read'),null);
});
