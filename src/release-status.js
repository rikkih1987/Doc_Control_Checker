import {CENTRAL_ROOT, RELEASE_MANIFEST, validateManifest, parseVersion} from '../scripts/release-config.mjs';

export function compareVersion(left,right) {
  const a=parseVersion(left),b=parseVersion(right);
  return Math.sign((a[0]-b[0]) || (a[1]-b[1]) || (a[2]-b[2]));
}
export function launchStatus(hash,build){
  if(build.channel!=='release') return {state:'development'};
  try{
    if(!hash.startsWith('#dcw-launch='))return {state:'unchecked'};
    const [local,state,latest,checked,...extra]=decodeURIComponent(hash.slice(12)).split('|');
    if(extra.length || local!==build.version || !['current','update','offline'].includes(state) || !Number.isFinite(Date.parse(checked)))return {state:'unchecked'};
    if(state!=='offline' && (state==='current'?compareVersion(latest,local)!==0:compareVersion(latest,local)<=0))return {state:'unchecked'};
    return {state,latest,checked};
  }catch{return {state:'unchecked'};}
}
export function installReleaseStatus(mount,build) {
  let status=launchStatus(location.hash,build);
  const summary=document.createElement('button');
  summary.type='button';
  summary.style.cssText='color:inherit;background:transparent;border:1px solid currentColor;padding:.25rem .55rem;font-size:inherit;white-space:normal;text-align:right';
  mount.replaceChildren(summary);
  const labels={current:'✓ Current at last check',update:'Update available',offline:'Central check unavailable',unchecked:'Not checked',development:'Debug / local build'};
  const render=()=>{
    summary.textContent=`Build ${build.version} · ${labels[status.state]}${status.state==='update'?' ('+status.latest+')':''}`;
    summary.style.color=({current:'#adf1cf',update:'#ffdc8b',offline:'#d2dde0',unchecked:'#d2dde0',development:'#dae9e7'})[status.state];
    summary.dataset.releaseState=status.state;
    summary.title=status.checked?'Checked '+new Date(status.checked).toLocaleString():'Open version information';
  };
  render();
  summary.onclick=()=>{
    const dialog=document.createElement('dialog');
    dialog.style.maxWidth='min(550px,90vw)';
    const title=document.createElement('h2');title.textContent='DC Wizard version';
    const info=document.createElement('p'),details=document.createElement('p');
    const paint=()=>{
      info.textContent=summary.textContent;
      details.textContent=status.checked?'Version checked '+new Date(status.checked).toLocaleString()+'.':'No central check in this session.';
    };
    const path=document.createElement('input');
    path.readOnly=true;path.value=CENTRAL_ROOT;path.style.width='100%';path.setAttribute('aria-label','Central release folder');
    const help=document.createElement('p');help.textContent='Save your work and close DC Wizard before updating. Open this folder in File Explorer and run Launch DC Wizard.cmd, or use the DC Wizard desktop shortcut. The launcher checks the latest version and updates the verified local copy. Run Open latest DC Wizard guide.cmd in the same central folder to view the guide.';
    const check=document.createElement('button');check.type='button';check.textContent='Check central folder';
    check.disabled=typeof window.showDirectoryPicker!=='function'||build.channel!=='release';
    check.onclick=async()=>{
      try{
        const folder=await window.showDirectoryPicker({mode:'read',id:'dcw-central-release'});
        const file=await (await folder.getFileHandle(RELEASE_MANIFEST)).getFile();
        const manifest=validateManifest(JSON.parse(await file.text()));
        const cmp=compareVersion(manifest.version,build.version);
        status={state:cmp===0?'current':cmp>0?'update':'unchecked',latest:manifest.version,checked:new Date().toISOString()};
      }catch(e){if(e.name==='AbortError')return;status={state:'offline',checked:new Date().toISOString()};}
      render();paint();
    };
    const copy=document.createElement('button');copy.type='button';copy.textContent='Copy central folder path';
    const copied=document.createElement('p');copied.className='hint';copied.setAttribute('role','status');
    copy.onclick=async()=>{
      try{await navigator.clipboard.writeText(path.value);copied.textContent='Copied. Paste into File Explorer, then open Launch DC Wizard.cmd.';}
      catch{path.focus();path.select();copied.textContent='Press Ctrl+C to copy the selected path, then paste into File Explorer.';}
    };
    const close=document.createElement('button');close.type='button';close.textContent='Close';close.onclick=()=>dialog.close();
    const actions=document.createElement('div');actions.className='actions';actions.append(copy,check,close);
    dialog.append(title,info,details,help,path,actions,copied);
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});
    document.body.append(dialog);paint();dialog.showModal();
  };
}
