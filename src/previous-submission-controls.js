import {submissionReference} from './submission-details.js';
import { comparePreviousSubmission, submissionOutcomes } from './previous-submission-comparison.js';
import { canonical } from './drawing-identity.js';

const create=(tag,content,cls)=>{
  const item=document.createElement(tag);
  if(content!==undefined)item.textContent=content;
  if(cls)item.className=cls;
  return item;
};
const action=(label,run,cls)=>{
  const item=create('button',label,cls);item.type='button';item.addEventListener('click',run);return item;
};
const phrase={new:'review',revised:'matches',unchanged:'matches',changed:'inconsistent',missing:'not-found',review:'review'};
const countLabel=count=>count.toLocaleString('en-GB');
const pageSize=100;
const display=value=>value??'—';

export function installPreviousSubmissionCompare({ui,getState,loadRecords,onTabChange,onOpenPdf,exportCsv,exportWorkbook}) {
  const get=id=>ui[id];
  let tab='reference',records=[],selectedId='',selectedKey='',filter='all',query='',page=0,epoch=0,loading=false,model;
  let unreadable=0,loaded=false,notice='';
  const select=get('previous-submission-picker');
  const workbookExport=action('Export previous comparison Excel',()=>{
    const record=records.find(item=>item.id===selectedId);
    if(!record||!model||getState().busy)return;
    void exportWorkbook(record,model);
  });
  workbookExport.id='previous-submission-export-excel';workbookExport.classList.add('primary');
  workbookExport.disabled=true;
  if(exportWorkbook)get('previous-submission-export').before(workbookExport);
  function selectTab(next,notify=true) {
    tab=next;
    get('compare-reference-tab').setAttribute('aria-pressed',String(next==='reference'));
    get('compare-previous-tab').setAttribute('aria-pressed',String(next==='previous'));
    get('compare-reference-view').hidden=next!=='reference';
    get('previous-submission-view').hidden=next!=='previous';
    if(notify)onTabChange(next);
  }
  function reset() {
    epoch++;records=[];selectedId=selectedKey='';filter='all';query='';page=0;loading=false;loaded=false;unreadable=0;notice='';model=undefined;
    get('previous-submission-search').value='';
    select.replaceChildren(new Option('Choose a completed submission',''));
    selectTab('reference',false);
  }
  async function load() {
    const state=getState();
    if(loading||state.busy)return;
    if(!state.projectId) {notice='Open a published project to access its completed submissions.';render();return;}
    const request=++epoch;
    loading=true;notice='Reading verified completed submissions…';render();
    try {
      const result=await loadRecords(state.projectId);
      if(request!==epoch||getState().projectId!==state.projectId)return;
      records=result.submissions;unreadable=result.unreadable;
      if(!records.some(record=>record.id===selectedId))selectedId='';
      loaded=true;notice=records.length?'':'No completed submissions are available in this project yet.';
      select.replaceChildren(new Option('Choose a completed submission',''),...records.map(record=>new Option(
        [submissionReference(record.submissionDetails,record.name),record.submissionDetails?.package].filter(Boolean).join(' · ')+' · '+new Date(record.completedAt).toLocaleString('en-GB')+' · '+countLabel(record.drawings.length)+' drawings · '+record.id.slice(0,8),record.id)));
      select.value=selectedId;
    }catch(error){if(request===epoch){notice=error?.name==='AbortError'?'Project folder not connected.':error.message;records=[];selectedId='';loaded=false;select.replaceChildren(new Option('Choose a completed submission',''));}}
    finally{if(request===epoch){loading=false;draw();}}
  }
  function detail(item,state) {
    const panel=get('previous-submission-details');
    if(!item){panel.replaceChildren(create('p','Select a drawing to see its recorded revisions, fields and PDF identity.','hint'));return;}
    const current=item.current,previous=item.previous;
    const badge=create('span',submissionOutcomes[item.kind],'comparison-badge');badge.dataset.outcome=phrase[item.kind];
    panel.replaceChildren(create('h3',item.number),badge,create('p',item.reason));
    if(item.evidence)panel.append(create('p',item.evidence,'register-note'));
    const sides=create('div',undefined,'comparison-value-pair');
    for(const [heading,drawing,style] of [['Completed submission',previous,'comparison-reference-value'],['Current drawings',current,'comparison-pdf-value']]) {
      const box=create('div',undefined,style);
      box.append(create('strong',heading));
      if(!drawing)box.append(create('p','No unique match','hint'));
      else {
        box.append(create('p',drawing.title||'Untitled drawing'),create('p','Revision: '+(drawing.revision||'Not verified')),create('p',(drawing.filename||'Filename unavailable')+' · page '+display(drawing.page),'hint'));
        const hash=create('p','PDF SHA-256: '+(drawing.hash||'Unavailable'),'hint previous-submission-hash');box.append(hash);
      }
      sides.append(box);
    }
    panel.append(sides);
    if(current&&state.canOpen(current.row))panel.append(action('View current PDF',event=>onOpenPdf(current.row,event.currentTarget),'selection-action'));
    if(item.fields.length) {
      const table=create('table',undefined,'comparison-field-table');
      const head=create('thead'),tr=create('tr');
      ['Recorded field','Previous','Current'].forEach(label=>tr.append(create('th',label)));head.append(tr);table.append(head);
      const body=create('tbody');
      for(const field of item.fields) {
        const row=create('tr');row.append(create('th',field.label),create('td',field.previous),create('td',field.current));
        if(field.changed)row.className='previous-field-different';
        body.append(row);
      }
      table.append(body);
      panel.append(create('h4','Comparable recorded fields'),create('p','Only fields read on both versions are compared. Different readings are not proof of a drawing change.','hint'),table);
    }
    if(previous)panel.append(create('p','The central record stores metadata and PDF hashes, not previous PDF content. Use Compare previous PDFs in Review for visual title-block comparison.','hint'));
  }
  function render() {
    if(tab!=='previous')return;
    const state=getState(),record=records.find(item=>item.id===selectedId);
    get('load-previous-submissions').disabled=loading||state.busy||!state.projectId;
    select.disabled=loading||!records.length||state.busy;
    get('previous-submission-status').textContent=!state.projectId?'Open a published project to access its completed submissions.':
      [notice,unreadable?'Warning: '+unreadable+' unreadable register record(s) omitted.':'',!loaded&&!loading&&!notice?'Load the completed records to choose a baseline.':''].filter(Boolean).join(' ');
    get('previous-submission-status').hidden=!get('previous-submission-status').textContent;
    get('previous-submission-results').hidden=!record;
    if(!record||!model)return;
    get('previous-submission-description').textContent=submissionReference(record.submissionDetails,record.name)+' · '+(record.purpose||'No issue purpose recorded')+' · QA complete '+new Date(record.completedAt).toLocaleString('en-GB')+' · '+(record.actor||'Reviewer not recorded')+'. Comparison is optional and does not change any review decisions.';
    get('previous-submission-coverage').textContent=!model.fullScope?'Only current drawings in your review scope are compared. Previous-only drawings are omitted.':
      model.provisional?'Provisional: finish loading, extraction and unique drawing identification before relying on absent matches.':'Missing means absent from this drawing set, which may be an intentional partial submission.';
    const chips=get('previous-submission-filters');chips.replaceChildren();
    for(const [key,label] of [['all','All drawings'],...Object.entries(submissionOutcomes)]) {
      const button=action(label+' · '+countLabel(key==='all'?model.results.length:model.counts[key]),()=>{filter=key;page=0;render();});
      button.dataset.outcome=phrase[key]||'review';
      button.setAttribute('aria-pressed',String(filter===key));chips.append(button);
    }
    const search=canonical(query);
    const filtered=model.results.filter(item=>(filter==='all'||item.kind===filter)&&(!search||
      canonical([item.number,item.current?.title,item.previous?.title,item.current?.filename,item.previous?.filename,item.current?.revision,item.previous?.revision].filter(Boolean).join(' ')).includes(search)));
    const lastPage=Math.max(0,Math.ceil(filtered.length/pageSize)-1);
    page=Math.min(page,lastPage);
    const start=page*pageSize,end=Math.min(filtered.length,start+pageSize),visible=filtered.slice(start,end);
    if(!visible.some(item=>item.key===selectedKey))selectedKey=visible[0]?.key||'';
    const rows=get('previous-submission-rows');rows.replaceChildren();
    for(const item of visible) {
      const tr=create('tr'),drawing=create('td'),outcome=create('td'),prev=create('td',item.previous?.revision||'—'),now=create('td',item.current?.revision||'—');
      const button=action(item.number,()=>{selectedKey=item.key;render();},'value-link');
      button.setAttribute('aria-pressed',String(item.key===selectedKey));
      drawing.append(button,create('p',item.current?.title||item.previous?.title||'','hint comparison-row-title'));
      const badge=create('span',submissionOutcomes[item.kind],'comparison-badge');badge.dataset.outcome=phrase[item.kind];outcome.append(badge);
      tr.append(drawing,outcome,prev,now);
      tr.classList.toggle('result-selected',item.key===selectedKey);
      rows.append(tr);
    }
    get('previous-submission-page').textContent=filtered.length?(start+1)+'–'+end+' of '+countLabel(filtered.length)+' results':'0 results';
    get('previous-submission-prev').disabled=!page;
    get('previous-submission-next').disabled=page===lastPage;
    get('previous-submission-export').disabled=!model.results.length||state.busy;
    workbookExport.disabled=!model.results.length||state.busy;
    detail(visible.find(item=>item.key===selectedKey),state);
  }
  function draw() {
    if(tab!=='previous')return false;
    const state=getState(),record=records.find(item=>item.id===selectedId);
    model=record?comparePreviousSubmission(state.rows,record,{incomplete:state.incomplete,fullScope:state.fullScope}):undefined;
    render();return true;
  }
  get('compare-reference-tab').addEventListener('click',()=>selectTab('reference'));
  get('compare-previous-tab').addEventListener('click',()=>selectTab('previous'));
  get('load-previous-submissions').addEventListener('click',()=>void load());
  select.addEventListener('change',()=>{selectedId=select.value;selectedKey='';filter='all';query='';page=0;get('previous-submission-search').value='';draw();});
  get('previous-submission-search').addEventListener('input',event=>{query=event.target.value;page=0;render();});
  get('previous-submission-prev').addEventListener('click',()=>{page=Math.max(0,page-1);render();});
  get('previous-submission-next').addEventListener('click',()=>{page++;render();});
  get('previous-submission-export').addEventListener('click',()=>{
    const record=records.find(item=>item.id===selectedId);
    if(!record||!model)return;
    const rows=[['Drawing number','Outcome','Previous revision','Current revision','Previous filename','Current filename','Previous PDF SHA-256','Current PDF SHA-256','Reason','Evidence','Previous submission','Scope','Coverage','Recorded field differences']];
    for(const item of model.results)rows.push([item.number,submissionOutcomes[item.kind],item.previous?.revision,item.current?.revision,item.previous?.filename,item.current?.filename,item.previous?.hash,item.current?.hash,
      item.reason,item.evidence,record.id,model.fullScope?'All current drawings':'Current review scope',model.provisional?'Provisional':'Available readings',
      item.fields.filter(field=>field.changed).map(field=>field.label+': '+field.previous+' → '+field.current).join('; ')]);
    exportCsv('previous-submission-'+record.id.slice(0,12)+'.csv',rows);
  });
  reset();
  return {draw,reset,selectReference:()=>selectTab('reference',false)};
}
