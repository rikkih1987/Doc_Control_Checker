import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {publishRelease,currentRelease} from '../scripts/publish-release.mjs';
import {launchStatus,compareVersion} from '../src/release-status.js';
import {CENTRAL_ROOT,validateManifest} from '../scripts/release-config.mjs';
test('publication increments and preserves immutable releases, failed build leaves manifest unchanged',async()=>{
 const root=await mkdtemp(join(tmpdir(),'dcw-release-'));
 try{
  const guide=join(root,'guide.pdf'), launcher=join(root,'launcher.ps1'),cmd=join(root,'launcher.cmd');
  await writeFile(guide,'%PDF-test');await writeFile(launcher,'launcher');await writeFile(cmd,'cmd');
  const opts={guide,launcher,cmd,build:async version=>Buffer.from('html '+version)};
  assert.deepEqual(CENTRAL_ROOT.split(String.fromCharCode(92)),['','','omesrv3','ASMECServiceCenter','BIMdev','DC Wizard']);
  const first=await publishRelease(root,opts);assert.equal(first.version,'0.0.2');
  const second=await publishRelease(root,opts);assert.equal(second.version,'0.0.3');
  assert.equal(await readFile(join(root,first.html.path),'utf8'),'html 0.0.2');
  await assert.rejects(publishRelease(root,{...opts,build:async()=>{throw Error('build failed')}}),/build failed/);
  assert.deepEqual(await currentRelease(root),second);
  await assert.rejects(async()=>validateManifest({...second,html:{...second.html,path:'../../bad.html'}}),/Invalid release artifact/);
 }finally{await rm(root,{recursive:true,force:true});}
});
test('version comparison and launcher status never claim current without matching release and check',()=>{
 const b={version:'0.0.2',channel:'release'};
 const status=(s)=>launchStatus('#dcw-launch='+encodeURIComponent(s),b).state;
 assert.equal(status('0.0.2|current|0.0.2|2026-12-24T09:00:00Z'),'current');
 assert.equal(status('0.0.2|update|0.0.3|2026-12-24T09:00:00Z'),'update');
 assert.equal(status('0.0.2|current|0.0.3|2026-12-24T09:00:00Z'),'unchecked');
 assert.equal(launchStatus('',b).state,'unchecked');
 assert.equal(launchStatus('',{channel:'development'}).state,'development');
 assert.equal(compareVersion('0.0.10','0.0.9'),1);
});
