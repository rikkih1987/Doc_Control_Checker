import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {recogniseLayout} from '../src/layout-recognition.js';
import {createDrawingPipeline} from '../src/drawing-pipeline.js';
import {parseTemplate} from '../src/templates.js';
import {parseRules,checkRegister,ruleFieldKey} from '../src/checks.js';
import {issueKey,openIssues} from '../src/review-decisions.js';
import {publishSharedReview,readSharedReview,sharedSheetKey,sharedDecisionKey,writeSharedReviewEvent,writeSharedReviewEvents} from '../src/shared-review.js';
import {captureSharedBaseline,applySharedReviewState} from '../src/shared-review-projection.js';

const count=5000;
const fields=[{id:'number',label:'Drawing number'},{id:'title',label:'Drawing title'},{id:'revision',label:'Revision'},{id:'status',label:'Status'}];
for(let i=1;i<=6;i++) fields.push({id:'field-00000000-0000-4000-8000-'+String(i).padStart(12,'0'),label:'Synthetic field '+i});
const sizes={'A0':{width:1189*72/25.4,height:841*72/25.4},'A1':{width:841*72/25.4,height:594*72/25.4}};
const labelBox={x:.25,y:.72,width:.5,height:.03};
const layouts=[];
for(const size of ['A0','A1']) for(const specialist of [false,true]) {
  layouts.push(parseTemplate({version:4,name:size+' '+(specialist?'Civils':'Default'),sheetFormat:size,size:sizes[size],fields,
    boxes:Object.fromEntries(fields.map((field,index)=>[field.id,{x:specialist?.66:.05,y:.10+index*.05,width:.28,height:.04}])),
    recognition:specialist?[{source:'area',value:'CIVILS',box:labelBox}]:[]}));
}
const rules=parseRules({drawingChecks:[...fields.map(field=>({field:ruleFieldKey(field),kind:field.id==='status'?'allowed':'required',...(field.id==='status'?{values:['S1']}: {})})),{field:'number',kind:'unique'}]});
const inputs=[],fixture=[];
for(let i=0;i<count;i++){
  const size=i%4<2?'A0':'A1',specialist=i%2===1,expected=layouts.find(l=>l.name===size+' '+(specialist?'Civils':'Default'));
  const drawing='S-'+String(i).padStart(5,'0');
  const input={key:'synthetic-'+i,name:drawing+'.pdf',hash:i.toString(16).padStart(64,'0'),pages:1};
  const values={number:drawing,title:'Title '+i,revision:'P01',status:i>=100&&i<125?'INVALID':'S1'};
  for(let k=1;k<=6;k++) values[fields[k+3].id]='F'+k+'-'+i;
  const needsSlow=i<40||i>=count-20,unreadable=i>=count-20;
  inputs.push(input);
  fixture.push({i,size,specialist,input,values,expected,needsSlow,unreadable});
}
const rows=new Array(count);
let probes=0,slow=0,firstSlow=null,firstReview=null,completed=0,firstReviewTime;
const start=performance.now();
function makeRow(job,recognition){
  const template=recognition.template;
  if(!template)return {input:job.input,number:1,template:null,values:{},layoutRecognition:{why:recognition.why,evidence:recognition.evidence},templateWarning:recognition.warning,pendingOcr:[]};
  const values={};
  for(const field of template.fields) {
    values[field.id]={value:template.name===job.expected.name?job.values[field.id]:'WRONG BOX',source:'Synthetic native reading'};
  }
  return {input:job.input,number:1,template,values,layoutRecognition:{why:recognition.why,evidence:recognition.evidence},pendingOcr:[]};
}
const pipeline=createDrawingPipeline({textFirst:true,slowLimit:2,
  async probe(job){
    probes++;
    const recognition=await recogniseLayout(layouts,{size:sizes[job.size],name:job.input.name,readText:()=>job.needsSlow?'':job.specialist?'CIVILS':'STANDARD'});
    return recognition.needsOcr?{next:job}:{row:{job,row:makeRow(job,recognition)}};
  },
  async recognise(job){
    if(firstSlow===null)firstSlow=probes;
    slow++;
    const recognition=await recogniseLayout(layouts,{size:sizes[job.size],name:job.input.name,readText:()=>'',readOcr:async()=>job.unreadable?{value:'',confidence:10}:{value:job.specialist?'CIVILS':'STANDARD',confidence:95}});
    return {job,row:makeRow(job,recognition)};
  },complete({job,row}){
    assert.equal(rows[job.i],undefined);
    rows[job.i]=row;completed++;
    if(firstReview===null){firstReview=job.i;firstReviewTime=performance.now()-start}
  }});
let next=0;
await Promise.all(Array.from({length:6},async()=>{while(next<count)await pipeline.submit(fixture[next++]);}));
await pipeline.finish();
assert.equal(firstSlow,count,'OCR simulator ran before all native probes');
assert.equal(completed,count);
assert.equal(slow,60);
let exact=0,unassigned=0,correctLayouts=0;
for(let i=0;i<count;i++){
  const job=fixture[i],row=rows[i];
  if(job.unreadable){assert.equal(row.template,null);assert.equal(row.layoutRecognition.why,'unreadable');unassigned++;continue;}
  assert.equal(row.template.name,job.expected.name);correctLayouts++;
  for(const field of fields){assert.equal(row.values[field.id].value,job.values[field.id]);exact++;}
}
const recognitionMs=performance.now()-start;
let a=performance.now();checkRegister(rows,rules);const qaMs=performance.now()-a;
const flagged=rows.filter(row=>openIssues(row).length);
assert.equal(flagged.length,45);
assert.equal(unassigned,20);
assert.equal(exact,49800);
const clean=rows.filter(row=>row.template&&!openIssues(row).length);
assert.equal(clean.length,4955);
const snapshot={type:'hdr-doc-control-session',version:1,templates:layouts,inputs,rows:rows.map(row=>({inputKey:row.input.key,number:row.number,values:row.values,template:row.template?.name??null}))};

// Browser FileSystemDirectoryHandle-compatible in-memory adapter. Four distinct
// handles share one journal; there is no SMB, real filesystem, or network delay.
const missing=()=>new DOMException('Missing','NotFoundError');
class Directory {
  constructor(store=new Map()){this.store=store;this.kind='directory';}
  async *entries(){for(const [name,entry] of this.store)yield[name,entry];}
  async getDirectoryHandle(name,{create}={}){if(!this.store.has(name)){if(!create)throw missing();this.store.set(name,new Directory())}return this.store.get(name);}
  async getFileHandle(name,{create}={}){
    if(!this.store.has(name)){
      if(!create)throw missing();
      const state={text:'',revision:0};
      this.store.set(name,{kind:'file',state,async getFile(){return {size:state.text.length,lastModified:state.revision,text:async()=>state.text}},
        async createWritable(){let draft;return {write:async text=>{draft=text},close:async()=>{state.text=draft;state.revision++},abort:async()=>{draft=undefined}}}});
    }
    return this.store.get(name);
  }
  async removeEntry(name){this.store.delete(name)}
}
const folder=new Directory(),people=['Rikki','Alex','Priya','Jordan'],handles=people.map(()=>new Directory(folder.store));
a=performance.now();
const {pack}=await publishSharedReview(folder,{snapshot,publisher:people[0],reviewers:people.slice(1)});
const publishMs=performance.now()-a;
const baseline=captureSharedBaseline(rows), targets=clean.map(sharedSheetKey);
a=performance.now();
await Promise.all(people.map((actor,i)=>writeSharedReviewEvents(handles[i],pack,targets.filter((_,ix)=>ix%people.length===i).map(sheetKey=>({kind:'confirm',actor,sheetKey,confirmed:true,reviewBasis:[]})))));
const writeMs=performance.now()-a;
a=performance.now();
const views=await Promise.all(handles.map(handle=>readSharedReview(handle,{verify:true})));
const syncMs=performance.now()-a;
for(const view of views){assert.equal(Object.keys(view.confirmations).length,4955);assert.equal(view.events.length,4955);assert.equal(view.conflicts.length,0);}
for(const view of views.slice(1)) assert.deepEqual(view.confirmations,views[0].confirmations);
a=performance.now();const stale=applySharedReviewState(rows,baseline,views[0],rules,undefined);const projectionMs=performance.now()-a;
assert.equal(stale,0);
assert.equal(rows.filter(row=>row.confirmed).length,4955);
const bad=rows[100],bad2=rows[101],key=sharedSheetKey(bad),checkKey=issueKey(bad,bad.issues[0]);
const action=(actor,outcome)=>({kind:'decision',actor,sheetKey:key,issueKey:checkKey,decision:{outcome,reason:'Synthetic concurrency test'}});
await Promise.all([writeSharedReviewEvent(handles[0],pack,action(people[0],'approve')),writeSharedReviewEvent(handles[1],pack,action(people[1],'reject'))]);
const conflict=await readSharedReview(handles[2],{verify:true});
assert.equal(conflict.conflicts.length,1);
assert.equal(conflict.decisions[sharedDecisionKey(key,checkKey)],undefined);
assert.equal(Object.keys(conflict.confirmations).length,4955);
await writeSharedReviewEvent(handles[2],pack,{...action(people[2],'approve'),resolve:conflict.conflicts[0].events.map(event=>event.id)});
const resolved=await readSharedReview(handles[3],{verify:true});
assert.equal(resolved.conflicts.length,0);
assert.equal(resolved.decisions[sharedDecisionKey(key,checkKey)].actor,'Priya');
assert.equal(resolved.events.length,4958);
applySharedReviewState(rows,baseline,resolved,rules,undefined);
assert.equal(rows.filter(row=>row.confirmed).length,4955);
assert.equal(openIssues(bad).length,0);
assert.ok(openIssues(bad2).length>0);
console.log(JSON.stringify({test:'Synthetic module benchmark (not PDF extraction, filesystem or network)',count,layouts:layouts.map(l=>l.name),fields:fields.length,correctLayouts,unassigned,exactFieldValues:exact,qaFlagged:flagged.length,firstReviewMs:+firstReviewTime.toFixed(2),pipelineMs:+recognitionMs.toFixed(2),qaMs:+qaMs.toFixed(2),simulatedOcrJobs:slow,firstOcrAfterProbes:firstSlow,reviewers:people.length,confirmedDrawingCount:4955,concurrentWriteMs:+writeMs.toFixed(2),initialPublishMs:+publishMs.toFixed(2),fourVerifiedSyncMs:+syncMs.toFixed(2),projectionMs:+projectionMs.toFixed(2),journalEventsAfterResolution:resolved.events.length,conflictHeldThenExplicitlyResolved:true,unaffectedConfirmationsPreserved:true},null,2));
