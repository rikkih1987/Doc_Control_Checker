// Submission details belong to a drawing set, not to a reusable standards
// profile or the published project setup. Missing details are supported for
// old backups and ad-hoc draft reviews.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const text=(value,name,optional=false)=>{
  if(typeof value!=='string'||value.length>100||/[\r\n\x00-\x1f\x7f]/.test(value)||(!optional&&!value.trim()))
    throw new Error('Enter '+name+' (up to 100 characters).');
  return value.trim();
};
export function parseSubmissionDetails(value){
  if(value==null)return null;
  if(!uuid.test(value.id??'')||!Number.isFinite(Date.parse(value.startedAt)))throw new Error('Invalid submission identity.');
  const reference=text(value.reference,'a milestone / submission ref');
  return {id:value.id,startedAt:new Date(value.startedAt).toISOString(),
    reference,
    // Old records may contain two distinct labels. Retain their original
    // value for history; new submissions use one field for both.
    milestone:text(value.milestone??reference,'a milestone',true)||reference,
    package:text(value.package??'','a package',true),
    purpose:text(value.purpose??'','an issue purpose',true)};
}
export function buildSubmissionDetails(values,previous=null){
  const reference=text(values.reference,'a milestone / submission ref');
  const milestone=previous?.reference===reference?previous.milestone??reference:reference;
  return parseSubmissionDetails({...values,reference,milestone,id:previous?.id??crypto.randomUUID(),startedAt:previous?.startedAt??new Date().toISOString()});
}
export function submissionReference(details,fallback=''){
  const reference=details?.reference||fallback;
  const milestone=details?.milestone;
  return [reference,milestone!==reference?milestone:''].filter(Boolean).join(' · ');
}
export function submissionLabel(details){
  return details?[submissionReference(details),details.package,details.purpose].filter(Boolean).join(' · '):'';
}
