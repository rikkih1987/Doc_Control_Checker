// Browser-local performance preference. A run takes an immutable snapshot so
// changed limits can never alter an in-flight attempt.
export const defaultRetryTimeouts=Object.freeze({fastLoad:10,fastText:10,fastOcr:15,retry:60,final:120});
const keys=Object.keys(defaultRetryTimeouts);
export function validateRetryTimeouts(value){
  if(!value||typeof value!=='object')return null;
  const settings={};
  for(const key of keys){
    const raw=value[key], n=Number(raw);
    const [min,max]=key==='final'?[15,300]:key==='retry'?[10,180]:[2,60];
    if(raw===''||raw==null||!Number.isInteger(n)||n<min||n>max)return null;
    settings[key]=n;
  }
  if(settings.retry<=Math.max(settings.fastLoad,settings.fastText,settings.fastOcr)||settings.final<=settings.retry)return null;
  return settings;
}
export function retryTimeoutMs(settings,stage,attempt=0){
  const key=attempt===0?({load:'fastLoad',text:'fastText',ocr:'fastOcr'}[stage]??'fastText'):attempt===1?'retry':'final';
  return (validateRetryTimeouts(settings)??defaultRetryTimeouts)[key]*1000;
}
export function installRetryTimeoutPreference(ui,{isBusy=()=>false,storage}={}){
  const storageKey='hdr.doc-control.retry-timeouts.v1';
  if(storage===undefined)try{storage=globalThis.localStorage;}catch{}
  let settings={...defaultRetryTimeouts};
  try{settings=validateRetryTimeouts(JSON.parse(storage?.getItem(storageKey)??'null'))??settings;}catch{}
  const input=key=>ui['retry-timeout-'+key];
  const show=()=>{for(const key of keys)input(key).value=String(settings[key]);};
  const save=(next)=>{settings=next;try{storage?.setItem(storageKey,JSON.stringify(settings));}catch{}show();};
  const status=ui['retry-timeout-status'];
  ui['retry-timeout-apply'].addEventListener('click',()=>{
    if(isBusy()){show();return;}
    const next=validateRetryTimeouts(Object.fromEntries(keys.map(key=>[key,input(key).value])));
    if(!next){status.textContent='Use whole seconds: fast 2–60, retry 10–180, final 15–300. Each retry must be longer than the previous attempt. Current settings remain unchanged.';return;}
    save(next);status.textContent='Saved for the next extraction run.';
  });
  ui['retry-timeout-reset'].addEventListener('click',()=>{if(isBusy())return;save({...defaultRetryTimeouts});status.textContent='Default timings restored.';});
  show();
  return ()=>({...settings});
}
