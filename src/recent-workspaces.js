// Published project setup and live shared review are different destinations.
// Never substitute a solo profile for a shared review, even with the same name.
export function rememberWorkspace(existing, record) {
  return [{...record},...(existing??[]).filter(item=>item.kind!==record.kind||item.id!==record.id)].slice(0,30);
}
export function recentWorkspaces(profiles,shared) {
  const archivedIds=new Set(profiles.filter(profile=>profile.archived&&profile.projectPin).map(profile=>profile.projectPin.projectId));
  const stored=(shared??[]).filter(record=>record.kind!=='project'||!archivedIds.has(record.id));
  const projects=profiles.filter(profile=>!profile.archived);
  const migrated=projects.filter(profile=>profile.projectPin&&!stored.some(record=>record.kind==='project'&&record.id===profile.projectPin.projectId))
    .map(profile=>({kind:'project',id:profile.projectPin.projectId,name:profile.name,projectPin:profile.projectPin,folder:profile.projectRoot,openedAt:profile.openedAt??0}));
  const solo=projects.filter(profile=>!profile.projectPin).reverse().map(profile=>({kind:'solo',id:profile.name,name:profile.name,profile,openedAt:profile.openedAt??0}));
  return [...stored,...migrated,...solo].sort((a,b)=>(b.openedAt??0)-(a.openedAt??0));
}
export async function usableFolder(folder,mode) {
  if(!folder)return null;
  try {
    if(typeof folder.queryPermission==='function'&&await folder.queryPermission({mode})==='granted')return folder;
    if(typeof folder.requestPermission==='function'&&await folder.requestPermission({mode})==='granted')return folder;
  }catch{/* Permission may need a fresh picker gesture. */}
  return null;
}

// When the local checkpoint is the one that became a shared review, it is
// only a historical copy. Resume the authoritative folder instead. A
// different solo submission (even with the same name/PDFs) remains separate.
export function sharedResumeTarget(checkpoint,records){
  const reviews=(records??[]).filter(item=>item.kind==='review');
  if(!checkpoint)return reviews[0]??null;
  if(checkpoint.reviewOriginId)return reviews.find(item=>item.originId===checkpoint.reviewOriginId)??null;
  if(checkpoint.submissionDetails?.id)return reviews.find(item=>item.submissionId===checkpoint.submissionDetails.id)??null;
  return null;
}
