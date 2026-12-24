import test from 'node:test';
import assert from 'node:assert/strict';
import {digest, findPublication, latestDrawings, latestPublication, listSubmissions, openProject, publishProfile, readSubmissionReport, saveSubmission, submissionBlockers, submissionDrawings,submissionIdentityFindings} from '../src/project-register.js';

import {saveDecision,issueKey} from '../src/review-decisions.js';

function memory() {
  let fail;
  const files=new Map(), dirs=new Set(['']), writers=new Set();
  const missing=()=>new DOMException('Missing','NotFoundError');
  function dir(path) {
    const child=name=>path+'/'+name;
    return {
      async *entries(){
        const paths=[...dirs,...files.keys()];
        for(const name of paths.filter(name=>name.startsWith(path+'/')&&!name.slice(path.length+1).includes('/')))
          yield [name.slice(path.length+1),{kind:dirs.has(name)?'directory':'file'}];
      },
      async getDirectoryHandle(name,{create=false}={}) {
        const p=child(name);
        if(create)dirs.add(p);
        if(!dirs.has(p))throw missing();
        return dir(p);
      },
      async getFileHandle(name,{create=false}={}) {
        const p=child(name);
        if(create&&!files.has(p))files.set(p,'');
        if(!files.has(p))throw missing();
        return {
          async getFile(){return new File([files.get(p)],name);},
          async createWritable(){
            if(writers.has(p))throw new Error('Write already open');
            writers.add(p);let pending;
            return {
              async write(value){pending=value;},
              async close(){writers.delete(p);if(fail&&p.includes(fail)){fail=undefined;throw new Error('Connection went away');}files.set(p,pending);},
              async abort(){writers.delete(p);},
            };
          }
        };
      },
    };
  }
  return {root:dir(''),failAt(value){fail=value;},files};
}
const profile={name:'Example'};
const html='<!doctype html><title>Final QA</title>';
const item=(key,revision)=>({key,number:key,revision});
test('publish on a dedicated folder and keep the original version readable',async()=>{
  const {root}=memory();
  const a=await openProject(root,true);
  const p1=await publishProfile(a,profile);
  const other=await openProject(root);
  assert.equal((await latestPublication(other)).hash,p1.hash);
  assert.equal((await publishProfile(a,profile,p1)).version,1);
  const p2=await publishProfile(other,{...profile,rules:['check']},p1);
  assert.equal(p2.version,2);
  assert.equal((await findPublication(a,p1)).hash,p1.hash);
  await assert.rejects(publishProfile(a,{...profile,rules:['stale']},p1),/changed/);
});
test('interrupted register commit stays invisible; retry and repeated clicks record the set only once',async()=>{
  const m=memory(),p=await openProject(m.root,true);
  const pub=await publishProfile(p,profile);
  const basis={name:'Issue 01',projectId:pub.projectId,drawings:[item('S01','P01')]};
  m.failAt('Issue Register');
  await assert.rejects(saveSubmission(p,{basis,actor:'Lead',html}),/went away/);
  assert.deepEqual(await listSubmissions(p,pub.projectId),{submissions:[],unreadable:0});
  const one=await saveSubmission(p,{basis,actor:'Lead',html});
  const two=await saveSubmission(p,{basis,actor:'Another lead',html:'New rendering'});
  assert.equal(two.existing,true);
  assert.equal(one.record.id,two.record.id);
  assert.equal((await listSubmissions(p,pub.projectId)).submissions.length,1);
  assert.equal(await readSubmissionReport(p,one.record),html);
  m.files.set('/HTML Reports/'+one.record.reportName,'damaged');
  await assert.rejects(readSubmissionReport(p,one.record),/changed/);
});
test('a partial reissue updates only the included drawing; both submissions stay available',()=>{
  const all=[{id:'second',drawings:[item('S01','P02')]},{id:'first',drawings:[item('S01','P01'),item('S02','P01')]}];
  assert.deepEqual(latestDrawings(all).map(({drawing,submission})=>[drawing.number,drawing.revision,submission.id]),
    [['S01','P02','second'],['S02','P01','first']]);
});
test('explicitly approved exceptions count, but ignored blocking, rejected, unverified and incomplete checks do not',async()=>{
  const row={input:{name:'S01.pdf',hash:await digest('foo'),pages:1},number:1,values:{number:{value:'S01'},revision:{value:'P01'}},issues:[],confirmed:{}};
  const opts={rows:[row],rules:{drawingChecks:[{kind:'exists',field:'filename'}]},expected:['S01.pdf'],
    readiness:{missingPdfs:[],coverage:{failed:0}},excludedCount:0};
  assert.deepEqual(submissionBlockers(opts),[]);
  assert.deepEqual(submissionBlockers({...opts,expected:[]}),[]);
  assert.ok(submissionBlockers({...opts,expected:['S02.pdf'],readiness:{...opts.readiness,missingPdfs:['S02.pdf']}}).some(s=>s.includes('expected PDF(s) missing')));
  assert.deepEqual(submissionBlockers({...opts,expected:[],readiness:{...opts.readiness,unreviewed:1}}),[]);
  delete row.confirmed;
  assert.deepEqual(submissionBlockers(opts),[]);
  assert.equal(submissionDrawings([row])[0].qaDisposition,'passed-configured-checks');
  assert.equal(submissionDrawings([row])[0].reviewAcknowledgement,undefined);
  const finding={field:'filename',text:'Filename did not meet the pattern',group:'Filename',blocking:true,qaCheck:0};
  row.issues=[finding];
  assert.ok(submissionBlockers(opts).some(s=>s.includes('blocking finding')));
  saveDecision(row,finding,'approve','');
  assert.ok(submissionBlockers(opts).some(s=>s.includes('blocking finding')));
  saveDecision(row,finding,'ignore','Skipped');
  assert.ok(submissionBlockers(opts).some(s=>s.includes('blocking finding')));
  saveDecision(row,finding,'approve','Confirmed intentional exception');
  row.decisions[issueKey(row,finding)].actor='Named reviewer';
  assert.deepEqual(submissionBlockers(opts),[]);
  assert.equal(submissionDrawings([row])[0].qaDisposition,'accepted-exceptions');
  const record=submissionDrawings([row])[0].exceptions[0];
  assert.equal(record.finding,finding.text);
  assert.equal(record.severity,'blocking');
  assert.equal(record.reason,'Confirmed intentional exception');
  assert.equal(record.reviewer,'Named reviewer');
  assert.ok(record.decidedAt);
  saveDecision(row,finding,'reject','Incorrect');
  assert.ok(submissionBlockers(opts).some(s=>s.includes('blocking finding')));
  row.issues=[];
  assert.ok(submissionBlockers({...opts,referenceRequired:true}).some(s=>s.includes('reference register')));
  opts.rules.drawingChecks[0].field='sheetSize';
  assert.ok(submissionBlockers(opts).some(s=>s.includes('not run')));

  const graphic={field:'keyPlanPresence',text:'Uncertain graphic',group:'Key plan',blocking:false,qaCheck:0};
  row.issues=[graphic];row.template={name:'A1',boxes:{keyPlanPresence:{x:0,y:0,width:.1,height:.1}}};
  opts.rules.drawingChecks[0]={kind:'exists',field:'keyPlanPresence'};
  row.presence={keyPlanPresence:{status:'uncertain'}};
  saveDecision(row,graphic,'approve','Checked mapped PDF evidence');
  assert.deepEqual(submissionBlockers(opts),[]);
  assert.equal(submissionDrawings([row])[0].exceptions[0].attestedByCompletionReviewer,true);
  saveDecision(row,graphic,'ignore','Skipped');
  assert.ok(submissionBlockers(opts).some(s=>s.includes('not run')));
  row.presence.keyPlanPresence.status='untested';
  saveDecision(row,graphic,'approve','Claimed checked');
  assert.ok(submissionBlockers(opts).some(s=>s.includes('not run')));
});

test('simultaneous completion attempts preserve both writes but show one logical submission',async()=>{
  const {root}=memory();
  const left=await openProject(root,true),right=await openProject(root);
  const pub=await publishProfile(left,profile);
  const basis={name:'Same submission',projectId:pub.projectId,drawings:[item('S01','P01')]};
  const [one,two]=await Promise.all([saveSubmission(left,{basis,actor:'Lead A',html}),
                                   saveSubmission(right,{basis,actor:'Lead B',html:html+' updated'})]);
  assert.equal(one.record.id,two.record.id);
  const {submissions,unreadable}=await listSubmissions(left,pub.projectId);
  assert.equal(unreadable,0);
  assert.equal(submissions.length,1);
  assert.match(await readSubmissionReport(left,submissions[0]),/Final QA/);
});

test('multiple published setup PDFs keep distinct names, bytes and pages; missing file does not swap layouts',async()=>{
  const {savePublishedExample,loadPublishedLayoutExamples}=await import('../src/project-register.js');
  const m=memory(),p=await openProject(m.root,true);
  const a={name:'civil.pdf',data:btoa('%PDF Civil'),page:1},b={name:'mech.pdf',data:btoa('%PDF Mech'),page:2};
  const setupExamples=[{layout:'Civil',example:await savePublishedExample(p,a)},{layout:'Mechanical',example:await savePublishedExample(p,b)}];
  const published=await publishProfile(p,{...profile,templates:[{name:'Civil'},{name:'Mechanical'}],setupExamples});
  const latest=await latestPublication(await openProject(m.root));
  assert.equal(latest.hash,published.hash);
  const values=await loadPublishedLayoutExamples(p,latest.profile);
  assert.deepEqual(values.map(x=>x.drawing),[a,b]);
  m.files.delete('/Example Drawings/'+setupExamples[0].example.file);
  const missing=await loadPublishedLayoutExamples(p,latest.profile);
  assert.equal(missing[0].drawing,undefined);
  assert.deepEqual(missing[0].example,setupExamples[0].example);
  assert.deepEqual(missing[1].drawing,b);
});

test('exact identity diagnostics distinguish blanks, duplicate normalized numbers and explicit warning disposition',async()=>{
  const create=(number,name)=>({input:{name,hash:'a'.repeat(64),pages:1},number:1,values:{number:{value:number},revision:{value:'P01'}},issues:[]});
  const rows=[create('S-01','first.pdf'),create('S - 01','second.pdf'),create('','unknown.pdf')];
  const found=submissionIdentityFindings(rows);
  assert.deepEqual(found.map(({row,kind})=>[row.input.name,kind]),[['unknown.pdf','blank'],['first.pdf','duplicate'],['second.pdf','duplicate']]);
  const opts={rows,rules:{drawingChecks:[{kind:'exists',field:'filename'}]},expected:[],readiness:{missingPdfs:[],coverage:{failed:0}},excludedCount:0};
  const reasons=submissionBlockers(opts);assert.ok(reasons.some(s=>s.includes('1 drawing(s) have a blank')));assert.ok(reasons.some(s=>s.includes('2 drawing(s) share 1 duplicate')));
  const one=create('S-02','one.pdf'),warning={field:'filename',text:'Warning',blocking:false,qaCheck:0};one.issues=[warning];
  assert.ok(submissionBlockers({...opts,rows:[one]}).some(s=>s.includes('unresolved warnings')));
  saveDecision(one,warning,'ignore','Explicit non-blocking warning disposition');
  assert.deepEqual(submissionBlockers({...opts,rows:[one]}),[]);
});
