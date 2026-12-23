// A manual layout choice belongs to one exact PDF page in the current submission.
// The row travels in review backups; project layouts themselves never carry a choice.
export const AUTOMATIC_LAYOUT=Symbol('use automatic layout recognition');
const validHash=hash=>typeof hash==='string' && /^[a-f0-9]{64}$/i.test(hash);
export function parseManualLayoutAssignment(value){
  if(!value||typeof value.name!=='string'||!value.name.trim()||value.name.trim().length>80||
    !validHash(value.hash)||!Number.isSafeInteger(value.number)||value.number<1)return undefined;
  return {name:value.name.trim(),hash:value.hash.toLowerCase(),number:value.number};
}
function bind(row,name){
  return parseManualLayoutAssignment({name,hash:row.input?.hash,number:row.number});
}
export function manualLayoutAssignment(row){
  const recognition=row?.layoutRecognition;
  if(recognition?.why!=='manual')return undefined;
  if(Object.hasOwn(recognition,'assignment')){
    const assignment=parseManualLayoutAssignment(recognition.assignment);
    const page=bind(row,assignment?.name);
    return assignment&&page&&assignment.hash===page.hash&&assignment.number===page.number?assignment:undefined;
  }
  // Migrate earlier review backups whose explicit manual marker included the
  // chosen layout snapshot but no separate assignment identity.
  return bind(row,row.template?.name);
}
export function resolveManualLayout(row,candidates=[],chosen){
  if(chosen===AUTOMATIC_LAYOUT)return null;
  if(chosen){
    const assignment=bind(row,chosen.name);
    return {template:chosen,recognition:{why:'manual',evidence:[],...(assignment?{assignment}:{})},warning:''};
  }
  const assignment=manualLayoutAssignment(row);
  if(!assignment)return null;
  // Use the current layout definition (including updated mapped areas), not
  // a stale saved row snapshot. If renamed/deleted, require explicit action.
  const matches=candidates.filter(layout=>layout.name===assignment.name);
  const template=matches.length===1?matches[0]:null;
  const warning=template?'':'Manually assigned layout “'+assignment.name+'” is no longer available. Choose a layout or use automatic recognition.';
  return {template,recognition:{why:'manual',evidence:[],assignment},warning};
}
