// Preferences stay on this browser, never in a project or submission.
export function installPerformanceChoice(control,key,allowed,fallback,{storage,isBusy=()=>false,onChange=()=>{}}={}) {
  if(storage===undefined)try{storage=globalThis.localStorage;}catch{}
  const parse=value=>allowed.includes(Number(value))&&value!==null&&value!==''?Number(value):fallback;
  let selected=fallback;
  try{selected=parse(storage?.getItem(key));}catch{}
  control.value=String(selected);onChange(selected);
  control.addEventListener('change',()=>{
    if(isBusy()){control.value=String(selected);return;}
    selected=parse(control.value);control.value=String(selected);onChange(selected);
    try{storage?.setItem(key,String(selected));}catch{}
  });
  return ()=>selected;
}
// Keep review updates frequent early on, then avoid repeated full-set work.
export const reviewPublishThreshold = count => Math.max(25,Math.ceil(count/35));
