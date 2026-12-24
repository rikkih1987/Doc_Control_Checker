import {mkdir,readFile,writeFile,rename,rm,access} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {CENTRAL_ROOT, RELEASE_MANIFEST, nextVersion, validateManifest} from './release-config.mjs';
const repo=resolve(import.meta.dirname,'..');
const hash=b=>createHash('sha256').update(b).digest('hex');
export async function currentRelease(root) {
  try{return validateManifest(JSON.parse(await readFile(join(root,RELEASE_MANIFEST),'utf8')));}
  catch(e){if(e.code==='ENOENT')return null;throw e;}
}
async function replaceFile(dest,bytes){
  const tmp=dest+'.tmp-'+randomUUID();
  try{await writeFile(tmp,bytes,{flag:'wx'});await rename(tmp,dest);}
  finally{await rm(tmp,{force:true});}
}
export async function publishRelease(root,{build,guide,launcher,cmd,guideCmd,now=()=>new Date()}){
  // mkdir lock rather than overwriting another publisher's files. Stale locks
  // are deliberately not stolen: inspect before removing an abandoned lock.
  await access(root);
  const lock=join(root,'.publish.lock');
  try{await mkdir(lock);}catch(e){if(e.code==='EEXIST')throw new Error('Another release is publishing (or an abandoned .publish.lock needs admin review).');throw e;}
  let staging;
  try{
    const latest=await currentRelease(root), version=nextVersion(latest?.version);
    const dir=join(root,'Releases',version);
    await mkdir(join(root,'Releases'),{recursive:true});
    // Never overwrite a version even after an interrupted publication.
    try{await access(dir);throw new Error('Version folder already exists; inspect incomplete publication before retrying.');}catch(e){if(e.code!=='ENOENT')throw e;}
    const htmlBytes=await build(version), guideBytes=await readFile(guide);
    if(!htmlBytes.length||!guideBytes.subarray(0,5).equals(Buffer.from('%PDF-')))throw new Error('Release HTML or PDF guide is missing/invalid.');
    staging=dir+'.staging-'+randomUUID();await mkdir(staging);
    const htmlName='DC_Wizard.html', guideName='DC Wizard - Illustrated workflow guide.pdf';
    await writeFile(join(staging,htmlName),htmlBytes,{flag:'wx'});
    await writeFile(join(staging,guideName),guideBytes,{flag:'wx'});
    const manifest=validateManifest({schema:1,version,publishedUtc:now().toISOString(),
      html:{path:`Releases/${version}/${htmlName}`,sha256:hash(htmlBytes)},
      guide:{path:`Releases/${version}/${guideName}`,sha256:hash(guideBytes)}});
    // Verify the bytes on the share, not just the in-memory source.
    for(const [name,spec] of [[htmlName,manifest.html],[guideName,manifest.guide]])if(hash(await readFile(join(staging,name)))!==spec.sha256)throw new Error('Network copy verification failed: '+name);
    await rename(staging,dir); staging=undefined;
    await replaceFile(join(root,'Launch DC Wizard.ps1'),await readFile(launcher));
    await replaceFile(join(root,'Launch DC Wizard.cmd'),await readFile(cmd));
    if(guideCmd)await replaceFile(join(root,'Open latest DC Wizard guide.cmd'),await readFile(guideCmd));
    // Only the manifest switches the active release. Old version directories are retained.
    await replaceFile(join(root,RELEASE_MANIFEST),JSON.stringify(manifest,null,2)+'\n');
    return manifest;
  }finally{
    if(staging)await rm(staging,{force:true,recursive:true});
    await rm(lock,{recursive:true,force:true});
  }
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
  if(process.platform!=='win32')throw new Error('Central release publication is Windows-only. Use npm run build:html for a local build.');
  const root=process.env.DCW_RELEASE_ROOT||CENTRAL_ROOT;
  const result=await publishRelease(root,{
    async build(version){
      const run=spawnSync('npm.cmd',['run','build:html'],{cwd:repo,shell:true,stdio:'inherit',env:{...process.env,DCW_BUILD_VERSION:version,DCW_BUILD_CHANNEL:'release'}});
      if(run.status!==0)throw new Error('Standalone release build failed.');
      return readFile(join(repo,'release','DC_Wizard.html'));
    },
    guide:join(repo,'ZZ_Documents','DC Wizard - Illustrated workflow guide.pdf'),
    launcher:join(repo,'scripts','Launch DC Wizard.ps1'),
    cmd:join(repo,'scripts','Launch DC Wizard.cmd'),
    guideCmd:join(repo,'scripts','Open latest DC Wizard guide.cmd'),
  });
  console.log(`Published DC Wizard ${result.version} and workflow guide to ${root}`);
}
