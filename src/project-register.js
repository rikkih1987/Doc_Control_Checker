import { drawingNumberKey } from './drawing-identity.js';
import { capturedSubmissionFields } from './previous-submission-comparison.js';
import { currentManualOcrVerification, manualOcrVerifications, uncertainReading } from './ocr-review.js';
import { reviewCheckBlocker } from './field-review-status.js';
import { decisionFor, blockingIssues, openIssues } from './review-decisions.js';
import { canonical, valueOf } from './checks.js';

export const projectFolders = {profiles:'Project Profile', examples:'Example Drawings', records:'Issue Register', reports:'HTML Reports'};
const notFound = e => e?.name === 'NotFoundError';
const hashPattern = /^[a-f0-9]{64}$/;
const uuidPattern = /^[a-f0-9-]{36}$/;
export async function digest(value) {
  const bytes = typeof value === 'string' ? new TextEncoder().encode(value) : value;
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), b => b.toString(16).padStart(2,'0')).join('');
}
export async function readEntry(dir,name) {
  try { return await (await (await dir.getFileHandle(name)).getFile()).text(); }
  catch (e) { if (notFound(e)) return null; throw e; }
}
async function writeOnce(dir,name,content) {
  const before = await readEntry(dir,name);
  if (before === content) return;
  // An interrupted create can leave an empty placeholder, never a committed record.
  if (before) throw new Error('A different record already exists at '+name+'. Nothing was overwritten.');
  const file = await dir.getFileHandle(name,{create:true});
  const stream = await file.createWritable({mode:"exclusive"});
  try {
    const locked=await readEntry(dir,name);
    if (locked===content) {await stream.abort();return;}
    if (locked) throw new Error('Another review saved this record first. Retry to verify the existing record.');
    await stream.write(content); await stream.close();
  }
  catch (e) { await stream.abort?.().catch(()=>{}); throw e; }
  if (await readEntry(dir,name) !== content) throw new Error('The saved file could not be verified: '+name);
}
export async function openProject(root, initialize = false) {
  const profiles = await root.getDirectoryHandle(projectFolders.profiles,{create:initialize});
  const records = await root.getDirectoryHandle(projectFolders.records,{create:initialize});
  const reports = await root.getDirectoryHandle(projectFolders.reports,{create:initialize});
  if (initialize) await root.getDirectoryHandle(projectFolders.examples,{create:true});
  return { root, profiles, records, reports };
}
const publicationPattern = /^profile-(\d+)-([a-f0-9]{64})\.json$/;
export async function latestPublication(project) {
  const found=[];
  for await (const [name,item] of project.profiles.entries()) {
    const m = publicationPattern.exec(name);
    if (m && item.kind === 'file') found.push({name,version:Number(m[1]),hash:m[2]});
  }
  found.sort((a,b)=>b.version-a.version);
  for (const version of [...new Set(found.map(x=>x.version))]) {
    const candidates=[];
    for (const f of found.filter(x=>x.version===version)) {
      const data=await readEntry(project.profiles,f.name);
      if (!data) continue;
      const entry=JSON.parse(data);
      if (await digest(data)!==f.hash || entry.version!==version || !uuidPattern.test(entry.projectId) || !entry.profile)
        throw new Error('A published profile could not be verified: '+f.name);
      candidates.push({...entry,hash:f.hash});
    }
    if (candidates.length>1) throw new Error('Two profiles were published at the same version. Resolve the conflicting publications with your review team.');
    if (candidates.length) return candidates[0];
  }
  return null;
}
export async function publishProfile(project,profile,previous) {
  const latest=await latestPublication(project);
  if ((latest?.hash ?? null)!==(previous?.hash ?? null)) throw new Error('The shared profile changed. Open the latest published version before publishing.');
  if (latest && JSON.stringify(latest.profile)===JSON.stringify(profile)) return latest;
  const entry={version:(latest?.version??0)+1,projectId:latest?.projectId??crypto.randomUUID(),publishedAt:new Date().toISOString(),profile};
  const data=JSON.stringify(entry),hash=await digest(data);
  await writeOnce(project.profiles,'profile-'+entry.version+'-'+hash+'.json',data);
  const saved=await latestPublication(project);
  if (saved?.hash!==hash) throw new Error('The publication could not be confirmed as current.');
  return saved;
}
export function submissionIdentityFindings(rows) {
  const groups=new Map(),findings=[];
  for(const row of rows){
    const number=valueOf(row,'number'),key=drawingNumberKey(number);
    if(uncertainReading(row,'number')){findings.push({row,number,key,kind:'uncertain'});continue;}
    if(!key){findings.push({row,number,key,kind:'blank'});continue;}
    const group=groups.get(key)??[];group.push(row);groups.set(key,group);
  }
  for(const [key,group] of groups)if(group.length>1)for(const row of group)
    findings.push({row,number:valueOf(row,'number'),key,kind:'duplicate',count:group.length});
  return findings;
}
export function submissionBlockers({rows,rules,readiness,expected,excludedCount,referencePending,hasReference,referenceRequired}) {
  const reasons=[];
  if (!rows.length) reasons.push('Add and check the submission PDFs.');
  const expectedNames=new Set(expected.map(canonical));
  if (expected.length && rows.some(row=>!expectedNames.has(canonical(row.input.name)))) reasons.push('Some PDFs are not on the expected list. Confirm the submission scope before completing.');
  if (readiness.missingPdfs.length) reasons.push(readiness.missingPdfs.length+' expected PDF(s) missing.');
  if (excludedCount) reasons.push('Resolve or remove explicit exclusions before completing this submission.');
  if (readiness.disconnected) reasons.push(readiness.disconnected+' PDF(s) need reconnecting.');
  if (readiness.coverage.failed || readiness.pending || readiness.unassigned) reasons.push('Finish extraction and resolve skipped or unmapped drawings.');
  // The completion reviewer signs off the submission as a whole. A clean sheet
  // does not need a redundant manual acknowledgement.
  if (!rules.drawingChecks.length) reasons.push('Apply at least one drawing check.');
  // Preserve approved findings as exceptions, but never count an ignored
  // blocking finding, a rejection, or an unverified required check as passed.
  const unresolved=rows.filter(row=>blockingIssues(row).length || (row.issues??[]).some(issue=>issue.blocking!==false && decisionFor(row,issue)?.outcome!=='approve')).length;
  if (unresolved || readiness.blocked) reasons.push(Math.max(unresolved,readiness.blocked??0)+' drawing(s) have an unresolved blocking finding or a rejected warning. Review the evidence and approve an exception or correct and recheck.');
  const outstandingWarnings=rows.filter(row=>!blockingIssues(row).length && openIssues(row).length).length;
  if(outstandingWarnings) reasons.push(outstandingWarnings+' drawing(s) have unresolved warnings. Review, approve or explicitly ignore those warnings before completing.');
  if (rows.some(row=>!Array.isArray(row.issues)||rules.drawingChecks.some((check,index)=>check.kind !== 'revisionSequence' && reviewCheckBlocker(check,row,index,{approvedOnly:true})))) reasons.push('One or more configured checks were not run or verified.');
  if (rows.some(row=>uncertainReading(row,'number')||uncertainReading(row,'revision'))) reasons.push('Verify conflicting drawing numbers and revisions from the PDF.');
  const identity=submissionIdentityFindings(rows);
  if (rows.some(row=>!valueOf(row,'revision'))) reasons.push('Every drawing needs a verified revision.');
  const blanks=identity.filter(item=>item.kind==='blank').length;
  const duplicated=identity.filter(item=>item.kind==='duplicate');
  if(blanks)reasons.push(blanks+' drawing(s) have a blank drawing number. Verify the real number against the PDF.');
  if(duplicated.length)reasons.push(duplicated.length+' drawing(s) share '+new Set(duplicated.map(item=>item.key)).size+' duplicate drawing number(s). A central issue register requires unique drawing identities.');
  if (rows.some(row=>!hashPattern.test(row.input?.hash??''))) reasons.push('Reconnect the original PDFs to verify their identity.');
  if (referencePending || (referenceRequired && !hasReference)) reasons.push('Load the mapped reference register and finish Compare first.');
  return reasons;
}
// Store the original finding and decision separately from the effective QA result.
export function submissionExceptions(row) {
  return (row.issues??[]).flatMap(issue=>{
    const decision=decisionFor(row,issue);
    if(!decision||!['approve','ignore'].includes(decision.outcome))return [];
    return [{field:issue.field??'',group:issue.group??'',finding:issue.text??'',
      severity:issue.blocking!==false?'blocking':'warning',expected:issue.expected??'',
      observed:issue.observed??valueOf(row,issue.field)??'',outcome:decision.outcome,
      reason:decision.reason??'',reviewer:decision.actor??'',decidedAt:decision.at??'',
      ...(decision.actor?{}:{attestedByCompletionReviewer:true})}];
  });
}
export function submissionDrawings(rows) {
  return rows.map(row=>({key:drawingNumberKey(valueOf(row,'number')),number:valueOf(row,'number'),
    title:valueOf(row,'title'),revision:valueOf(row,'revision'),filename:row.input.name,page:row.number,
    hash:row.input.hash,packages:row.packages??[],fieldValues:capturedSubmissionFields(row),exceptions:submissionExceptions(row),
    qaDisposition:submissionExceptions(row).length?'accepted-exceptions':'passed-configured-checks',
    ...(row.confirmed?{reviewAcknowledgement:{reviewer:row.confirmed.actor??'',at:row.confirmed.at??''}}:{}),manualReads:[
      ...Object.entries(row.values??{}).flatMap(([field,v])=>{
        if(v?.override===undefined||currentManualOcrVerification(row,field))return [];
        return [{field,original:v.value,confirmed:v.override}];
      }),
      ...manualOcrVerifications(row).map(verification=>({
        field:verification.field,original:row.values?.[verification.field]?.value,
        confirmed:verification.value,verifiedBy:verification.actor,verifiedAt:verification.at,
        ...(verification.previousReadings?.length?{previousReadings:verification.previousReadings}:{})
      })),
    ]})).sort((a,b)=>a.key.localeCompare(b.key));
}
const recordPattern = /^submission-([a-f0-9]{64})-([a-f0-9-]{36})\.json$/;

export async function listSubmissions(project,projectId) {
  const submissions=[];
  let unreadable=0;
  for await (const [name,item] of project.records.entries()) {
    const match=recordPattern.exec(name);
    if (!match || item.kind!=='file') continue;
    try {
      const raw=await readEntry(project.records,name);
      if (!raw) continue; // Pending or interrupted, not a final record.
      const r=JSON.parse(raw);
      if (r.id!==match[1] || !await validRecord(r) ||
          r.reportName!=='report-'+r.reportHash+'.html') throw new Error('Invalid record');
      if (r.projectId===projectId) submissions.push(r);
    } catch (e) {
      if (!(e instanceof SyntaxError) && e.message!=='Invalid record') throw e;
      unreadable++;
    }
  }
  // Two independent browsers can commit the same review basis concurrently.
  // Keep the first verified record for each logical ID, without overwriting files.
  submissions.sort((a,b)=>a.completedAt.localeCompare(b.completedAt)||a.reportName.localeCompare(b.reportName));
  const unique=new Map();
  for (const r of submissions) if (!unique.has(r.id)) unique.set(r.id,r);
  return {submissions:[...unique.values()].reverse(),unreadable};
}
export function latestDrawings(submissions) {
  const latest=new Map();
  for (const submission of submissions) for (const drawing of submission.drawings)
    if (!latest.has(drawing.key)) latest.set(drawing.key,{drawing,submission});
  return [...latest.values()].sort((a,b)=>a.drawing.key.localeCompare(b.drawing.key,undefined,{numeric:true}));
}
async function validRecord(record) {
  if (record?.format!==1 || !Array.isArray(record.drawings) || !record.drawings.length ||
      !Number.isFinite(Date.parse(record.completedAt)) || !hashPattern.test(record.reportHash??'') ||
      !record.drawings.every(d=>typeof d?.key==='string' && typeof d.number==='string')) return false;
  const {integrity,...data}=record;
  return integrity===await digest(JSON.stringify(data));
}
export async function saveSubmission(project,{basis,identity=basis,actor,html}) {
  const id=await digest(JSON.stringify(identity));
  const found=[];
  for await (const [name,entry] of project.records.entries()) {
    const m=recordPattern.exec(name);
    if (entry.kind!=='file' || m?.[1]!==id) continue;
    const prior=await readEntry(project.records,name);
    if (!prior) continue;
    const committed=JSON.parse(prior);
    if (committed.id!==id || !await validRecord(committed) || committed.reportName!=='report-'+committed.reportHash+'.html')
      throw new Error('The existing submission could not be verified.');
    found.push(committed);
  }
  if(found.length){
    found.sort((a,b)=>a.completedAt.localeCompare(b.completedAt)||a.reportName.localeCompare(b.reportName));
    const committed=found[0];
    const report=await readEntry(project.reports,committed.reportName);
    if (!report || await digest(report)!==committed.reportHash) throw new Error('The existing submission report could not be verified.');
    return {record:committed,existing:true};
  }
  const name='submission-'+id+'-'+crypto.randomUUID()+'.json';
  const reportHash=await digest(html),reportName='report-'+reportHash+'.html';
  const record={...basis,id,format:1,actor,completedAt:new Date().toISOString(),reportHash,reportName};
  record.integrity=await digest(JSON.stringify(record));
  await writeOnce(project.reports,reportName,html);
  try { await writeOnce(project.records,name,JSON.stringify(record)); }
  catch (err) {
    // This attempt owns its random name. Only remove our zero-byte placeholder.
    try { if (await readEntry(project.records,name)==='') await project.records.removeEntry?.(name); } catch { /* Keep the original failure. */ }
    throw err;
  }
  return {record,existing:false};
}
export async function readSubmissionReport(project,record) {
  const html=await readEntry(project.reports,record.reportName);
  if (!html || await digest(html)!==record.reportHash) throw new Error('The saved QA report is missing or has changed.');
  return html;
}

export async function savePublishedExample(project,attachment) {
  if (!attachment) return undefined;
  // Store the bytes separately so publishing the same layout does not duplicate its PDF.
  const bytes=Uint8Array.from(atob(attachment.data),c=>c.charCodeAt(0));
  const hash=await digest(bytes),file='example-'+hash+'.pdf';
  const folder=await project.root.getDirectoryHandle(projectFolders.examples,{create:true});
  const handle=await folder.getFileHandle(file,{create:true});
  const existing=await handle.getFile();
  if (!existing.size) {
    const stream=await handle.createWritable({mode:"exclusive"});
    try {await stream.write(bytes);await stream.close();}
    catch(e){await stream.abort?.().catch(()=>{});throw e;}
  }
  if (await digest(await (await handle.getFile()).arrayBuffer())!==hash) throw new Error('The example PDF could not be verified.');
  return {file,name:attachment.name,page:attachment.page,hash};
}
export async function loadPublishedExample(project,profile) {
  if (!profile.setupExample) return profile.setupDrawing;
  const example=profile.setupExample;
  if (!hashPattern.test(example.hash??'') || example.file!=='example-'+example.hash+'.pdf') throw new Error('The profile example pointer is invalid.');
  try {
    const folder=await project.root.getDirectoryHandle(projectFolders.examples);
    const handle=await folder.getFileHandle(example.file);
    const buffer=await (await handle.getFile()).arrayBuffer();
    if (await digest(buffer)!==example.hash) return undefined;
    const bytes=new Uint8Array(buffer);
    let chars='';
    for(let i=0;i<bytes.length;i+=8192) chars+=String.fromCharCode(...bytes.subarray(i,i+8192));
    return {name:example.name,page:example.page,data:btoa(chars)};
  } catch(e) {if (notFound(e)) return undefined;throw e;}
}
export async function findPublication(project,pin) {
  const raw=await readEntry(project.profiles,'profile-'+pin.version+'-'+pin.hash+'.json');
  if (!raw || await digest(raw)!==pin.hash) throw new Error('The original published profile could not be verified.');
  const entry=JSON.parse(raw);
  if (entry.projectId!==pin.projectId || entry.version!==pin.version) throw new Error('The original published profile does not match this review.');
  return {...entry,hash:pin.hash};
}

// Example PDFs are content-addressed and verified separately from the
// published project JSON. A missing file stays identified by its pointer.
export async function loadPublishedLayoutExamples(project, profile) {
  const names=new Set((profile.templates??[]).map(layout=>layout.name));
  const seen=new Set();
  const result=[];
  const entries=Array.isArray(profile.setupExamples)?profile.setupExamples:
    (names.size===1 && !profile.draftLayout && profile.setupExample?[{layout:[...names][0],example:profile.setupExample}]:[]);
  for(const entry of entries) {
    if(!names.has(entry?.layout)||seen.has(entry.layout)||!entry.example) continue;
    seen.add(entry.layout);
    const drawing=await loadPublishedExample(project,{setupExample:entry.example});
    result.push({layout:entry.layout,drawing,example:entry.example});
  }
  return result;
}
