// This script runs only inside the downloaded, offline HTML.
(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const report=JSON.parse($('qa-data').textContent);
  $('qa-data').remove();
  const e=value=>String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const states={fail:['✕','Failed'],pass:['✓','Passed'],warning:['!','Warning'],exception:['↳','Exception'],unchecked:['–','Not checked'],na:['–','Not applicable']};
  const labels={approve:'Exception approved',reject:'QA rejected',return:'Returned for review',ignore:'Warning skipped'};
  const num=value=>Number(value).toLocaleString('en-GB');
  const countLabel=(value,singular,plural=singular+'s')=>num(value)+' '+(value===1?singular:plural);
  const byId=new Map(report.rows.map(row=>[row.id,row]));
  const date=value=>value ? value.replace('T',' ').slice(0,16)+' UTC' : '';
  const stats=report.stats;
  const completed=Boolean(report.shared?.submission);
  const acceptedException=row=>row.status==='exception'&&(completed||row.issues.some(issue=>issue.state==='exception')&&row.issues.filter(issue=>issue.state==='exception').every(issue=>issue.decision?.outcome==='approve'));
  const acceptedPass=row=>row.status==='pass'||acceptedException(row);
  const approvedCount=report.rows.filter(acceptedException).length;
  let evidenceOpen=false,filter=stats.fail?'fail':stats.unchecked?'unchecked':stats.warning?'warning':stats.exception?'exception':'all';
  let page=0,selected=report.rows[0]?.id,detailKey='';
  let pageSize=25;const hiddenChecks=new Set();
  const pill=(state,short=false)=>{
    const [icon,label]=states[state] ?? ['–','Not flagged'];
    return '<span class="pill '+e(state)+'"><span aria-hidden="true">'+icon+'</span>'+e(short && state==='pass'?'Pass':short && state==='fail'?'Fail':label)+'</span>';
  };
  const rowPill=row=>acceptedException(row)?'<span class="pill pass">✓ Passed · exceptions</span>':pill(row.status);
  const value=(label,text,state='')=>'<div class="value '+state+'"><span>'+e(label)+'</span><strong>'+e(text || 'Not available')+'</strong></div>';
  function norm(txt){return String(txt ?? '').normalize('NFKC').replace(/[–—]/g,'-').toLocaleLowerCase('en-GB');}
  function nodeOptions(target,list) {
    for(const [key,text] of list) $(target).add(new Option(text,key));
  }
  $('report-meta').textContent=[report.profile,report.standards?('Standards: '+report.standards.name+' v'+report.standards.revision+(report.standards.overrides?' (project overrides)':'')):'',date(report.exportedAt)].filter(Boolean).join(' · ');
  $('report-submission-meta').hidden=!report.submission;
  if(report.submission)$('report-submission-meta').textContent=[['Milestone / Submission ref',[report.submission.reference,report.submission.milestone!==report.submission.reference?report.submission.milestone:''].filter(Boolean).join(' · ')],['Package',report.submission.package],['Purpose',report.submission.purpose]].filter(([,v])=>v).map(([k,v])=>k+': '+v).join(' · ');
  $('report-state').textContent=report.shared?.status || (report.coverage.incomplete || report.coverage.pending ? 'DRAFT · drawing processing incomplete' : 'QA snapshot');
  if (report.comparison && $('report-comparison')) {
    const item=report.comparison;
    const checkState=stats.fail?'Failures found':stats.unchecked || report.coverage.pending || report.coverage.incomplete || !report.rows.length?'Not complete':stats.warning?'No blocking failures; see warnings and exceptions':stats.exception?(completed?'Passed · recorded exceptions':'No blocking failures; see exceptions'):'Passed';
    const compareState=item.status==='matched'?'pass':item.status==='differences'?(item.mode==='required'?'fail':'warning'):'unchecked';
    const drawingState=checkState.startsWith('Passed')?'pass':stats.fail?'fail':stats.warning || stats.exception?'warning':'unchecked';
    const count=item.checked?(' · '+num(item.matches)+' of '+num(item.checked)+' submitted drawings match.'):'';
    const untied=item.referenceOnly ? '<details><summary>'+countLabel(item.referenceOnly,'register-only drawing')+' (outside this submission)</summary><p>'+item.registerOnly.map(e).join(', ')+'</p></details>':'';
    const source=item.source?'<p class="subtle">'+e(item.source)+' · '+e(item.readAt?'Snapshot read '+date(item.readAt):'Read time not recorded')+'</p>':'';
    $('report-comparison').innerHTML='<p><strong>Drawing checks:</strong> <span class="pill '+drawingState+'">'+e(checkState)+'</span></p><p><strong>Register comparison:</strong> <span class="pill '+compareState+'">'+e(item.label)+'</span>'+e(count)+'</p>'+source+untied;
    $('report-comparison').hidden=false;
  }
  $('metric-total').textContent=num(report.rows.length);
  $('metric-failed').textContent=num(stats.fail);
  $('metric-passed').textContent=num(stats.pass+approvedCount);
  $('metric-other').textContent=num(stats.warning+stats.unchecked+stats.exception-approvedCount);
  if(approvedCount){
    $('metric-passed').parentElement.querySelector('span').textContent='Passed / accepted';
    $('metric-passed').parentElement.querySelector('small').textContent=num(approvedCount)+' drawing(s) with approved exceptions';
    $('metric-other').parentElement.querySelector('small').textContent='Warnings, other exceptions or not checked';
  }
  $('metric-issues').textContent=countLabel(report.failingChecks,'failing check');
  const supplementary=['warning','exception','unchecked','na'];
  const hasResult=(row,key,check='')=>{
    if (key==='register-differences') return Boolean(row.registerComparison && row.registerComparison.kind!=='complete');
    if (key==='all') return !check || Object.hasOwn(row.cells,check);
    if (key==='pass'||key==='fail') {
      if (key==='pass'?!acceptedPass(row):row.status!==key) return false;
      return !check || row.cells[check]===key || (acceptedException(row)&&key==='pass'&&row.cells[check]==='exception') || row.issues.some(issue=>issue.key===check&&issue.state===key);
    }
    return (!check&&row.status===key) || (check&&row.cells[check]===key) ||
      row.issues.some(issue=>issue.state===key&&(!check||issue.key===check));
  };
  const filterCounts={...stats,pass:stats.pass+approvedCount};
  for(const key of supplementary)filterCounts[key]=report.rows.filter(row=>hasResult(row,key)).length;
  filterCounts['register-differences']=report.comparison?.unresolved??0;
  const filterOptions=[['fail','✕ Failed'],['pass','✓ Passed'],['all','All drawings'],['warning','Warnings'],['exception','Exceptions'],['unchecked','Not checked'],['na','Not applicable'],['register-differences','Register differences']];
  $('filters').innerHTML=filterOptions.filter(([key])=>['fail','pass','all'].includes(key)||filterCounts[key]).map(([key,label])=>
    '<button type="button" class="filter" data-filter="'+key+'" aria-pressed="false">'+label+' <span class="count">'+num(key==='all'?report.rows.length:filterCounts[key])+'</span></button>').join('');
  const shortType=check=>check.type||'Drawing check';
  nodeOptions('check-filter',report.checks.map(check=>[check.id,check.title+' · '+shortType(check)]));
  $('column-options').innerHTML=report.checks.map(check=>'<label><input type="checkbox" data-column="'+e(check.id)+'" checked> '+e(check.title+' · '+shortType(check))+'</label>').join('');
  const evidenceMode=({failures:'Failure screenshots only',all:'All finding screenshots (within report limits)',none:'Text-only report'})[report.evidenceMode]||'Finding screenshots';
  $('evidence-summary').textContent=evidenceMode+' · '+countLabel(report.images.length,'crop');
  const packages=[...new Set(report.rows.flatMap(row=>row.packageNames))].sort((a,b)=>a.localeCompare(b,'en-GB',{numeric:true}));
  $('package-filter').hidden=!packages.length;
  nodeOptions('package-filter',packages.map(name=>[name,name]));
  const coverage=report.coverage;
  if(coverage.expectedCount===0)$('report-meta').textContent+=' · Loaded PDFs only; no expected list';
  $('coverage-warning').hidden=!coverage.incomplete && !coverage.expectedMissing.length;
  $('coverage-warning').textContent='Coverage is incomplete. Missing, skipped and unprocessed drawings are not passes. See coverage and exclusions below.';
  const coverageDetails=[coverage.label,countLabel(coverage.pending,'sheet awaiting extraction','sheets awaiting extraction')].filter(Boolean).map(s=>'<p>'+e(s)+'</p>');
  if(coverage.expectedCount===0)coverageDetails.push('<p><strong>Expected PDF list not supplied (optional).</strong> QA covers the loaded drawing set only; completeness against an independent list was not checked.</p>');
  if(coverage.expectedMissing.length)coverageDetails.push('<p><strong>Expected PDFs not received</strong></p><ul class="check-list">'+coverage.expectedMissing.map(x=>'<li>'+e(x)+'</li>').join('')+'</ul>');
  if(coverage.priorMissing.length)coverageDetails.push('<p><strong>Previous register entries not found in this set</strong></p><ul class="check-list">'+coverage.priorMissing.map(x=>'<li>'+e(x.number)+' · '+e(x.title)+'</li>').join('')+'</ul>');
  if(coverage.items.length)coverageDetails.push('<ul class="check-list">'+coverage.items.map(x=>'<li>'+[x.excluded?'Excluded':x.stage,x.file,x.page?'Page '+x.page:'',x.reason,x.note].filter(Boolean).map(e).join(' · ')+'</li>').join('')+'</ul>');
  if(report.audit?.length)coverageDetails.push('<details class="audit"><summary>Submission and correction history</summary><ul class="check-list">'+
    report.audit.map(item=>'<li>'+[date(item.at),item.actor,item.kind,item.reason].filter(Boolean).map(e).join(' · ')+'</li>').join('')+'</ul></details>');
  $('coverage-content').innerHTML=coverageDetails.join('');
  if(report.shared)$('report-footer').textContent=[report.shared.status,(report.shared.submission?'Submission ':'Shared pack ')+report.shared.pack,
    report.shared.synced?'Snapshot: '+date(report.shared.synced):report.shared.submission?'':'Sync not confirmed',report.shared.actor?(report.shared.submission?'Completed by ':'Exported by ')+report.shared.actor:'',report.shared.submission&&report.shared.mode?report.shared.mode==='solo'?'Solo review':'Shared review':'','This report is not formal issue authorisation.'].filter(Boolean).join(' · ');

  const tokens=report.rows.map(row=>norm([row.number,row.title,row.filename,...row.packageNames,...row.issues.flatMap(issue=>[issue.title,issue.reason,issue.expected,issue.observed])].join(' ')));
  const sortOrder=['fail','unchecked','warning','exception','pass','na'];
  function primary(row){return [...row.issues].sort((a,b)=>sortOrder.indexOf(a.state)-sortOrder.indexOf(b.state))[0];}
  function selectedFinding(row,check){
    return row.issues.find(item=>item.state===filter&&(!check||item.key===check)) ??
      row.issues.find(item=>item.key===check) ?? primary(row);
  }
  function finding(row,issue,open) {
    const image=Number.isSafeInteger(issue.image) ? report.images[issue.image] : '';
    const isJpeg=typeof image==='string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(image);
    return '<details class="finding"'+(open?' open':'')+'><summary>'+pill(issue.state)+' '+e(issue.title)+'</summary><div class="finding-body">'+
      '<p>'+e(issue.reason)+'</p>'+
      (issue.expected || issue.observed ? '<div class="kv">'+value(issue.expectedLabel,issue.expected)+
        value(issue.observedLabel,issue.observed,issue.state==='fail'?'red':'')+'</div>' : '')+
      (issue.observedOriginal?'<p class="subtle">Original reading before manual edit: '+e(issue.observedOriginal)+'</p>':'')+
      '<div class="crop"><div class="caption-line"><strong>Evidence · page '+e(row.page)+'</strong><span>'+e([issue.source,issue.confidence].filter(Boolean).join(' · '))+'</span></div>'+
      (isJpeg?'<img loading="lazy" src="'+image+'" alt="Cropped source PDF with the mapped field outlined">':
        '<p class="no-image">'+e(issue.evidenceNote || 'No drawing crop is included for this check.')+'</p>')+
      '<div class="source"><span><strong>Source:</strong> '+e(row.filename)+'</span></div></div>'+
      (issue.decision?'<p class="subtle"><strong>'+e(labels[issue.decision.outcome] || issue.decision.outcome)+'</strong> · '+[issue.decision.actor||((completed&&['approve','ignore'].includes(issue.decision.outcome))?'Unnamed local decision; attested at completion by '+report.shared.actor:''),date(issue.decision.at),issue.decision.reason].filter(Boolean).map(e).join(' · ')+'</p>':'')+
      (issue.action?'<div class="action-box"><strong>What to do</strong>'+e(issue.action)+'</div>':'')+'</div></details>';
  }
  function details(row,check){
    if(!row){$('details').innerHTML='<p class="empty">Select a matching drawing to see its evidence.</p>';return;}
    const selectedPass=check && row.cells[check]==='pass';
    const issue=selectedPass ? null : selectedFinding(row,check);
    const checkItem=report.checks.find(item=>item.id===check);
    const checkTitle=checkItem?.title;
    const summary=(selectedPass ? (checkTitle||'Selected check')+' · Passed' : issue?.title) || (row.status==='pass'?'All drawing checks passed':'There is no completed QA result');
    let body=rowPill(row)+'<h3>'+e(summary)+'</h3><div class="identity"><strong>'+e(row.number || 'No drawing number')+'</strong> · '+e(row.title || row.filename)+'</div>';
    body+='<p class="subtle">'+[row.filename,'Page '+row.page,row.layout,...row.packageNames].filter(Boolean).map(e).join(' · ')+'</p>';
    if(row.reviewed)body+='<p class="subtle">Explicit sheet acknowledgement · '+[row.reviewed.actor,date(row.reviewed.at)].filter(Boolean).map(e).join(' · ')+'</p>';
    else if(completed&&acceptedPass(row))body+='<p class="subtle">'+e(row.status==='exception'?'Applicable checks passed with recorded exceptions.':'Applicable checks passed.')+' Submission sign-off by '+e(report.shared.actor)+'; no separate manual sheet acknowledgement recorded.</p>';
    if(checkItem)body+='<details class="audit" open><summary>Full rule · '+e(shortType(checkItem))+'</summary><p class="rule-full">'+e(checkItem.requirement)+'</p></details>';
    if(selectedPass)body+='<p class="subtle">The selected check passed. The drawing’s overall result is shown above.</p>';
    if(row.issues.length)body+=row.issues.map(item=>finding(row,item,item===issue)).join('');
    else if(!selectedPass) body+='<div class="action-box"><strong>'+e(row.status==='pass'?'No design action on this drawing':'No verified check recorded')+'</strong>'+e(row.status==='pass'?'Passed against the configured checks in this snapshot.':'Configure or complete QA before treating this as a pass.')+'</div>';
    if(row.registerComparison){
      const result=row.registerComparison;
      body+='<details class="audit"'+(result.kind==='complete'?'':' open')+'><summary>Register comparison · '+e(result.label)+'</summary>'+
        (result.detail?'<p>'+e(result.detail)+'</p>':'')+result.fields.map(field=>'<p><strong>'+e(field.label)+' · '+e(field.result)+'</strong></p><div class="kv">'+
          value('Reference register',field.expected)+value('Extracted / reviewed drawing value',field.extracted,'red')+'</div>').join('')+'</details>';
    }
    if(row.fields.length)body+='<details class="audit"><summary>Export fields</summary><dl>'+row.fields.map(([name,x])=>'<dt><strong>'+e(name)+'</strong></dt><dd>'+e(x || '–')+'</dd>').join('')+'</dl></details>';
    if(row.manualVerifications?.length)body+='<details class="audit"><summary>Manually verified fields</summary><ul class="check-list">'+row.manualVerifications.map(item=>'<li>'+[item.field,(item.value || '(blank)'),item.actor,date(item.at),item.previousReadings?.length?'Competing readings: '+item.previousReadings.map(reading=>reading.source+(reading.confidence==null?'':' '+reading.confidence+'%')+' “'+reading.value+'”').join(' vs '):''].filter(Boolean).map(e).join(' · ')+'</li>').join('')+'</ul></details>';
    if(row.audit.length)body+='<details class="audit"><summary>Shared review history</summary><ul class="check-list">'+row.audit.map(item=>'<li>'+[date(item.at),item.actor,labels[item.outcome]||item.outcome||item.kind,item.reason].filter(Boolean).map(e).join(' · ')+'</li>').join('')+'</ul></details>';
    $('details').innerHTML=body;
  }
  function listing(rows, check) {
    if(!rows.length)return '<p class="empty">No drawings match these filters.</p>';
    const columns=report.checks.filter(check=>!hiddenChecks.has(check.id));
    return '<div class="grid-wrap"><table class="matrix"><thead><tr><th scope="col">Drawing</th><th scope="col">QA result</th>'+
      columns.map(item=>'<th scope="col" title="'+e(item.requirement)+'"><span class="column-title">'+e(item.title)+'</span><small>'+e(shortType(item))+'</small></th>').join('')+'</tr></thead><tbody>'+
      rows.map(row=>'<tr aria-current="'+(row.id===selected)+'"><td><button class="number" type="button" data-id="'+row.id+'">'+e(row.number || row.filename)+'</button><div class="title">'+e(row.title)+'</div></td><td>'+rowPill(row)+'</td>'+
        columns.map(item=>{
          const state=row.cells[item.id];if(!state)return '<td>—</td>';
          const [icon,name]=states[state] ?? ['',''];
          const hit=Boolean(state);
          const label='<span aria-hidden="true">'+icon+'</span> '+e(state==='pass'?'Pass':state==='fail'?'Fail':name);
          return '<td>'+(hit?'<button type="button" class="checkmark '+state+'" data-id="'+row.id+'" data-check="'+item.id+'" aria-label="'+e(item.title+' — '+name+' — '+(row.number||row.filename))+'">'+label+'</button>':
            '<span class="checkmark '+state+'">'+label+'</span>')+'</td>';
        }).join('')+'</tr>').join('')+'</tbody></table></div>';
  }
  function render(){
    const q=norm($('search').value.trim()).split(/\s+/).filter(Boolean);
    const ck=$('check-filter').value,pkg=$('package-filter').value;
    const shown=report.rows.filter(row=>hasResult(row,filter,ck)&&
      (!pkg || row.packageNames.includes(pkg))&&q.every(term=>tokens[Number(row.id)].includes(term)));
    const last=Math.max(0,Math.ceil(shown.length/pageSize)-1);page=Math.min(page,last);
    const rows=shown.slice(page*pageSize,(page+1)*pageSize);
    if(!rows.some(row=>row.id===selected)){selected=rows[0]?.id;detailKey='';}
    $('panels').classList.toggle('with-evidence',evidenceOpen);
    $('evidence-panel').hidden=!evidenceOpen;
    $('toggle-evidence').setAttribute('aria-expanded',String(evidenceOpen));
    $('toggle-evidence').textContent=evidenceOpen?'Hide evidence':'Show evidence';
    $('shown').textContent=countLabel(shown.length,'drawing');
    const priorGrid=$('listing').querySelector?.('.grid-wrap');
    const left=priorGrid?.scrollLeft??0,top=priorGrid?.scrollTop??0;
    $('listing').innerHTML=listing(rows,ck);
    const grid=$('listing').querySelector?.('.grid-wrap');if(grid){grid.scrollLeft=left;grid.scrollTop=top;}
    $('pagination').textContent=shown.length?num(page*pageSize+1)+'–'+num(Math.min((page+1)*pageSize,shown.length))+' of '+num(shown.length):'No results';
    $('back').disabled=page===0;$('next').disabled=page===last;
    for(const b of document.querySelectorAll('[data-filter]'))b.setAttribute('aria-pressed',String(b.dataset.filter===filter));
    details(byId.get(selected),detailKey||ck);
  }
  $('toggle-evidence').onclick=()=>{evidenceOpen=!evidenceOpen;render();};
  $('close-evidence').onclick=()=>{evidenceOpen=false;render();$('toggle-evidence').focus?.();};
  $('column-options').addEventListener('change',event=>{const control=event.target;if(!control.dataset?.column)return;if(control.checked)hiddenChecks.delete(control.dataset.column);else hiddenChecks.add(control.dataset.column);render();});
  $('show-all-columns').onclick=()=>{hiddenChecks.clear();for(const input of $('column-options').querySelectorAll('input'))input.checked=true;render();};
  $('page-size').onchange=()=>{pageSize=[25,50,100].includes(Number($('page-size').value))?Number($('page-size').value):25;page=0;render();};
  for(const b of document.querySelectorAll('[data-filter]')) b.onclick=()=>{filter=b.dataset.filter;page=0;detailKey='';render();};
  $('listing').addEventListener('click',ev=>{
    const button=ev.target.closest('[data-id]');
    if(!button)return;
    selected=button.dataset.id;detailKey=button.dataset.check||'';evidenceOpen=true;render();
    [...$('listing').querySelectorAll('[data-id]')].find(x=>x.dataset.id===selected && (x.dataset.check||'')===detailKey)?.focus({preventScroll:true});
    if(matchMedia('(max-width:850px)').matches)$('evidence-panel').scrollIntoView({block:'start'});
  });
  $('jump-list').onclick=()=>{evidenceOpen=true;render();$('evidence-panel').scrollIntoView({block:'start'});};
  $('check-filter').onchange=$('search').oninput=$('package-filter').onchange=()=>{page=0;detailKey='';render();};
  $('back').onclick=()=>{page--;render();};$('next').onclick=()=>{page++;render();};
  render();
})();
