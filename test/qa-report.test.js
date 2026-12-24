import test from 'node:test';
import assert from 'node:assert/strict';
import { checkRegister, parseRules } from '../src/checks.js';
import { saveDecision } from '../src/review-decisions.js';
import { makeQaReport, serialiseQaReport } from '../src/qa-report-model.js';

const box={x:.63,y:.67,width:.2,height:.1};
const layout={name:'Demo',boxes:{number:box,revision:box,title:box}};
const r=(name,number,revision,extra={})=>({
  input:{key:name,path:'/private/project/'+name,name,pages:1},number:1,template:layout,
  values:{number:{value:number},revision:{value:revision},title:{value:'Drawing title'}},...extra,
});
const rules=parseRules({drawingChecks:[
  {field:'number',kind:'unique'},{field:'revision',kind:'allowed',values:['P03']},
]});
const coverage={pending:0,incomplete:false,label:'Complete',items:[]};
const model=(rows,opts={})=>makeQaReport({
  rows,rules,coverage,exportedAt:'2026-12-12T12:00:00Z',profile:'Test QA',
  getEvidence:(row,issue)=>({value:issue.observed,expected:issue.expected}),...opts,
});

test('QA snapshot differentiates failed, passed, unmatched, approved and rejected',()=>{
  const pass=r('a.pdf','A-100','P03');
  const fail=r('b.pdf','A-200','P02');
  const approved=r('c.pdf','A-300','P02');
  const unchecked=r('d.pdf','A-400','P03',{template:{name:'Other',boxes:{number:box}},values:{number:{value:'A-400'}}});
  const skipped=r('e.pdf','A-500','P03',{error:'Could not read'});
  const rows=[pass,fail,approved,unchecked,skipped];
  checkRegister(rows,rules);
  saveDecision(approved,approved.issues[0],'approve','Accepted by reviewer');
  const {report,captures}=model(rows);
  assert.deepEqual(report.stats,{fail:1,pass:1,warning:0,exception:1,unchecked:2});
  assert.equal(report.failingChecks,1);
  assert.equal(report.checks[1].type,'Allowed values');
  assert.deepEqual(report.rows.find(x=>x.number==='A-200').cells,{'0':'pass','1':'fail'});
  const failed=report.rows[1].issues[0];
  assert.equal(failed.expected,'P03');
  assert.equal(failed.observed,'P02');
  assert.equal(captures[0].item,failed);
  assert.equal(report.rows[2].issues[0].decision.reason,'Accepted by reviewer');
  saveDecision(approved,approved.issues[0],'reject','Needs correction');
  assert.equal(model(rows).report.stats.fail,2);
});

test('a reviewer assigned one duplicate still sees the full-set result',()=>{
  const first=r('1.pdf','A-001','P03'), second=r('2.pdf','A-001','P03');
  checkRegister([first,second],rules);
  const scoped=model([first]).report;
  assert.equal(scoped.stats.fail,1);
  assert.equal(scoped.rows[0].cells[0],'fail');
  assert.doesNotMatch(JSON.stringify(scoped),/2\.pdf/);
});

test('missing attempt is not a pass, including multi-page filename checks',()=>{
  const row=r('bundle.pdf','A-001','P03',{input:{key:'x',name:'bundle.pdf',pages:2}});
  const names=parseRules({drawingChecks:[{field:'filename',kind:'filenameNumber'}]});
  checkRegister([row],names);
  const {report,captures}=model([row],{rules:names});
  assert.equal(report.rows[0].status,'unchecked');
  assert.match(report.rows[0].issues[0].reason,/single-sheet/);
  assert.equal(captures.length,0);
  assert.equal(model([row],{rules:{drawingChecks:[]}}).report.stats.pass,0);
});

test('QA JSON cannot close the data element and omits directory paths',()=>{
  const bad='</script><script>throw Error("injected")</script>';
  const row=r('a.pdf','A-001','P03');
  checkRegister([row],rules);
  const {report}=model([row],{
    profile:bad, expectedMissing:['C:\\private\\other.pdf'],
    coverage:{...coverage,items:[{file:'//server/private/issue.pdf',stage:'PDF load',reason:'Unreadable'}]},
    audit:[{sheetKey:'scope',kind:'decision',actor:'Rikki',outcome:'approve',reason:bad}],auditKey:()=> 'scope',
  });
  const json=serialiseQaReport(report);
  assert.doesNotMatch(json, /<\/?script|\bprivate\b|\bserver\b/);
  assert.equal(JSON.parse(json).profile,bad);
  assert.equal(JSON.parse(json).rows[0].audit[0].reason,bad);
  assert.equal(report.coverage.items[0].file,'issue.pdf');
});

test('metadata evidence clearly compares filename and title block',()=>{
  const row=r('typo_P03.pdf','A-001','P03');
  const nameRules=parseRules({drawingChecks:[{field:'filename',kind:'filenameNumber'}]});
  checkRegister([row],nameRules);
  const {report}=model([row],{rules:nameRules});
  const issue=report.rows[0].issues[0];
  assert.equal(issue.observed,'typo_P03.pdf');
  assert.equal(issue.expected,'A-001');
  assert.equal(issue.observedLabel,'Source PDF filename');
});

test('offline report filters find secondary warnings and Keep Passed in the register',async()=>{
  const {readFile}=await import('node:fs/promises');
  const src=await readFile(new URL('../src/qa-report-client.js',import.meta.url),'utf8');
  const counts={fail:1,pass:1,unchecked:0,warning:0,exception:0};
  const common={title:'Drawing',filename:'plan.pdf',packageNames:[],fields:[],audit:[]};
  const data={
    rows:[
      {...common,id:'0',number:'A-001',status:'fail',cells:{0:'fail',1:'warning',2:'exception',3:'unchecked'},issues:[
        {key:'0',state:'fail',title:'Revision failed'},{key:'1',state:'warning',title:'Title needs review'},
        {key:'2',state:'exception',title:'Recorded exception'},{key:'3',state:'unchecked',title:'Field not checked'},
      ]},
      {...common,id:'1',number:'A-002',status:'pass',cells:{0:'pass',1:'pass',2:'pass',3:'pass'},issues:[]},
    ],
    checks:['Revision','Title','Status','Note'].map((title,i)=>({id:String(i),title,requirement:'Check'})),
    stats:counts,audit:[],images:[],coverage:{pending:0,expectedMissing:[],priorMissing:[],items:[]},
  };
  const elements=new Map();
  const el=id=>{
    if(!elements.has(id))elements.set(id,{id,value:'',classList:{toggle(){}},remove(){},add(){},setAttribute(){},addEventListener(){}});
    return elements.get(id);
  };
  el('qa-data').textContent=JSON.stringify(data);
  const document={getElementById:el,querySelectorAll:()=>[...el('filters').innerHTML.matchAll(/data-filter="([^"]+)"/g)].map(([,key])=>{
    const b=el('filter-'+key);b.dataset={filter:key};return b;
  })};
  new Function('document','Option',src)(document,function(){});
  assert.equal(el('metric-failed').textContent,'1');
  for(const [key,text] of [['warning','Title needs review'],['exception','Recorded exception'],['unchecked','Field not checked']]){
    el('filter-'+key).onclick();
    assert.equal(el('shown').textContent,'1 drawing');
    assert.match(el('details').innerHTML,new RegExp('<h3>'+text+'</h3>'));
  }
  el('filter-all').onclick();
  el('check-filter').value='1';
  el('check-filter').onchange();
  assert.equal(el('shown').textContent,'2 drawings');
  assert.match(el('listing').innerHTML,/A-002/);
});
