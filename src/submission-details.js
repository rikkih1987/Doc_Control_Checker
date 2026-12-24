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
  return {id:value.id,startedAt:new Date(value.startedAt).toISOString(),
    reference:text(value.reference,'a submission reference'),
    milestone:text(value.milestone,'a milestone'),
    package:text(value.package??'','a package',true),
    purpose:text(value.purpose,'an issue purpose')};
}
export function buildSubmissionDetails(values,previous=null){
  return parseSubmissionDetails({...values,id:previous?.id??crypto.randomUUID(),startedAt:previous?.startedAt??new Date().toISOString()});
}
export function submissionLabel(details){
  return details?[details.reference,details.milestone,details.package,details.purpose].filter(Boolean).join(' · '):'';
}
