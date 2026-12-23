import { parseLayoutRecognition } from './layout-recognition.js';
import { openPackageAreaDialog } from './package-area-dialog.js';
import { action, createManagementDialog, el, field, group } from './list-dialog.js';
import { pdfPaperSize } from './sheet-size.js';

const textArea='area', filename='filename';
const areaLabel=box=>box ? 'Area mapped' : 'No area mapped';
const amount=(number,noun)=>number+' '+noun+(number===1?'':'s');
const labelFor=(rule,index)=>`Recognition rule ${index+1}`;
const panel=()=>el('div','','section-card recognition-rule-card');

export function openLayoutRecognition({layout,layouts,hasSetup,loadPreview,save}) {
  const {dialog,body,footer,status,close,show}=createManagementDialog('Identify this layout',
    `Layout: ${layout.name}. DC Wizard checks the PDF size and then these clues before reading the drawing fields.`,'layout-recognition-dialog');
  const rules=structuredClone(layout.recognition ?? []);
  const knownSize=layout.sheetFormat || pdfPaperSize(layout.size);
  const choices=[
    ...layouts.filter(other=>other.name!==layout.name).flatMap(other=>(other.recognition??[])
      .flatMap((rule,index)=>rule.source==='area' && rule.box ? [{label:`${other.name} · Recognition area ${index+1}`,box:rule.box}]:[])),
    ...(layout.fields??[]).flatMap(field=>layout.boxes?.[field.id]?[{label:`${layout.name} · Mapped field: ${field.label}`,box:layout.boxes[field.id]}]:[]),
  ];
  const list=el('div','','recognition-rule-list');
  const add=action('Add recognition rule',()=>{
    rules.push({source:textArea,value:''});
    draw();
    list.lastElementChild?.querySelector('select')?.focus();
  });
  function draw(){
    status.textContent='';
    add.disabled=rules.length>=6;
    list.replaceChildren(...rules.map((rule,index)=>{
      const card=panel();card.append(el('h3',labelFor(rule,index)));
      const type=el('select');type.setAttribute('aria-label','Look in');
      type.add(new Option('Text in a mapped PDF area',textArea));type.add(new Option('Filename starts with',filename));
      type.value=rule.source;
      type.addEventListener('change',()=>{rule.source=type.value;draw();list.children[index]?.querySelector('select')?.focus();});
      const expected=el('input');expected.type='text';expected.maxLength=100;expected.value=rule.value;
      expected.placeholder=rule.source===textArea?'e.g. MECHANICAL SERVICES':'e.g. MEP-';
      expected.addEventListener('input',()=>{rule.value=expected.value;status.textContent='';});
      card.append(field('Look in',type),field(rule.source===textArea?'Exact printed label':'Filename prefix',expected));
      if(rule.source===textArea){
        const map=action(rule.box?'Redraw area':'Map an area',()=>openPackageAreaDialog({
          layout:layout.name, initial:rule.box, loadPreview,
          purpose:'recognition', save(box){rule.box={...box};draw();list.children[index]?.querySelector('select')?.focus();},
        }));
        map.disabled=!hasSetup;
        card.append(group(el('span',areaLabel(rule.box),'hint'),map));
        if(!hasSetup)card.append(el('p','Open a representative setup PDF to draw a new area.','hint'));
        if(choices.length){
          const reuse=el('select');reuse.setAttribute('aria-label','Reuse a mapped area');reuse.add(new Option('Choose a saved recognition area',''));
          choices.forEach((item,j)=>reuse.add(new Option(item.label,String(j))));
          const copy=action('Reuse area',()=>{
            const item=choices[Number(reuse.value)];
            if(!reuse.value||!item)return;
            rule.box={...item.box};draw();
            status.textContent=`Area copied from ${item.label}. The copy can be adjusted independently.`;
          });
          copy.disabled=true;reuse.addEventListener('change',()=>{copy.disabled=!reuse.value;});
          card.append(group(field('Reuse a mapped area',reuse),copy));
        }
      }
      const remove=action('Remove rule',()=>{rules.splice(index,1);draw();add.focus();},'destructive-action');
      remove.setAttribute('aria-label',`Remove recognition rule ${index+1}`);
      card.append(remove);return card;
    }));
    if(!rules.length)list.append(el('p',layout.defaultLayout?'No specialist rules. This layout is the explicit default for its compatible PDF size.':'No recognition rules. Set as default if appropriate; otherwise add a specialist identifier. A unique rule-free layout can serve as an automatic fallback.','hint'));
  }
  body.append(el('p',knownSize?`Expected sheet size: ${knownSize}.`:'No standard sheet size is set. In Project setup, use the preview sheet size to narrow matching.','hint'),
    el('p','For specialist layouts, all rules must agree. Set one default per compatible sheet size in Project setup. It is used only when every specialist is ruled out. Ties, unconfigured specialists or unreadable clues require manual assignment.','hint'),list,add);
  footer.append(action('Save recognition rules',()=>{
    try {
      const next=parseLayoutRecognition(rules.map(rule=>rule.source===filename?{source:filename,value:rule.value}:rule));
      if(save(next)!==false)dialog.close();
    }catch(error){status.textContent=error.message;}
  },'primary'));
  close.addEventListener('click',()=>dialog.close());
  dialog.addEventListener('cancel',event=>{event.preventDefault();dialog.close();});
  draw();show();
}

export function openProfilePreflight({report,layouts,rules,checkLabel,withSamples,onClose,savedSamples=[]}) {
  const {dialog,body,footer,status,close,show}=createManagementDialog('Project preflight',
    'Automatically check your saved setup PDFs and find mapping gaps before running the set. This does not change your review.','profile-preflight-dialog');
  const counts=el('p',!layouts.length?'No mapped layouts yet. Save a title block layout first.':
    `${amount(layouts.length,'layout')} · ${amount(rules.drawingChecks?.length??0,'applied check')} · ${report.missingCount} check/layout combinations need mapping`,'register-note');
  counts.id='profile-preflight-summary';
  const saved=el('section','','preflight-mappings');
  saved.append(el('h3','Mapping by layout'),el('p','Save layout changes and apply any edited drawing rules before running preflight. PDF properties such as filename and page count do not need a capture box.','hint'));
  for(const layout of report.layouts){
    const box=el('details','','section-card');box.open=Boolean(layout.missingCount);
    const summary=el('summary',`${layout.name} · ${layout.checks.length-layout.missingCount} of ${layout.checks.length} checks mapped`);
    box.append(summary);
    const missing=layout.checks.filter(check=>check.missing.length);
    if(!missing.length)box.append(el('p',layout.checks.length?'No missing capture areas were found for these checks.':'No applied checks need mapping.','hint'));
    else {
      const ul=el('ul');
      for(const item of missing)ul.append(el('li',`${checkLabel(item.index)}: ${item.missing.map(field=>field.label+' ('+field.reason+')').join('; ')}`));
      box.append(ul);
    }
    saved.append(box);
  }
  if(report.recognitionRisks.length){
    const risks=el('section','','register-note');risks.append(el('h3','Layouts that may be hard to tell apart'));
    const ul=el('ul');
    for(const risk of report.recognitionRisks)ul.append(el('li',risk.layouts.join(' / ')+': '+risk.reason));
    risks.append(ul);saved.append(risks);
  }
  const samples=el('section','','preflight-sample-settings');samples.append(el('h3','Try sample PDFs'),
    el('p','Add up to 12 samples. Set the intended layout and, optionally, whether the sample should pass or fail. Tests use the first page and skip set-wide and history-sequence checks. Keep a known good and a known bad example for each layout where possible.','hint'));
  const picker=el('input');picker.type='file';picker.multiple=true;picker.accept='.pdf,application/pdf';picker.id='preflight-pdfs';
  picker.disabled=!layouts.length;
  const sampleList=el('div','','preflight-sample-list');
  const outputs=el('div','','preflight-sample-results');outputs.id='preflight-results';
  outputs.setAttribute('aria-live','polite');
  let list=[],running=false;
  const controller=new AbortController();
  const setup=el('section','','preflight-sample-settings');
  setup.append(el('h3','Saved setup PDF readiness'),
    el('p','Each current layout is tested using its saved setup PDF and page. Readiness checks automatic layout selection and required readings; the sample QA result is separate. Inspect OCR values before trusting them.','hint'));
  const readinessSummary=el('p','','hint');readinessSummary.id='preflight-setup-summary';readinessSummary.setAttribute('aria-live','polite');
  const readinessList=el('div','','preflight-sample-results');readinessList.id='preflight-setup-results';
  const readiness=new Map();
  const display={
    waiting:['– Waiting','neutral'], checking:['Checking…','neutral'],
    missing:['! Missing setup PDF','warning'], unreadable:['! Unreadable setup PDF','warning'],
    attention:['! Needs attention','warning'], verify:['! Verify readings','warning'],
    ready:['✓ Ready','pass'], 'no-checks':['Layout detected · no applied checks','neutral'],
  };
  function drawReadiness() {
    const results=savedSamples.map(sample=>readiness.get(sample.layout)??{
      expected:sample.layout,name:sample.name,page:sample.page,
      readiness:sample.attachment?'waiting':'missing',
      reason:sample.example?'Saved example PDF unavailable. Reconnect or reattach it.':'No setup PDF saved. Attach one in Project setup.'
    });
    const checked=results.filter(item=>!['waiting','checking'].includes(item.readiness)).length;
    const ready=results.filter(item=>item.readiness==='ready').length;
    const noChecks=results.filter(item=>item.readiness==='no-checks').length;
    readinessSummary.textContent=results.length
      ? checked+' of '+results.length+' assessed · '+ready+' ready'+(noChecks?' · '+noChecks+' with no applied checks':'')+
        (checked-ready-noChecks?' · '+(checked-ready-noChecks)+' need attention':'')
      : 'No mapped layouts to test.';
    const opened=new Set([...readinessList.querySelectorAll('details[open]')].map(card=>card.dataset.setupLayout));
    readinessList.replaceChildren(...results.map(item=>{
      const card=el('details','','section-card');card.dataset.setupLayout=item.expected;card.dataset.readiness=item.readiness;
      card.open=opened.has(item.expected);
      const [label,kind]=display[item.readiness]??display.attention;
      const summary=el('summary');const badge=el('span',label,'review-badge');badge.dataset.kind=kind;
      summary.append(el('strong',item.expected),document.createTextNode(' · '),badge);card.append(summary);
      if(item.name)card.append(el('p',item.name+' · Page '+item.page,'hint'));
      if(item.layout)card.append(el('p','Layout selected: '+item.layout));
      if(item.reason&&item.readiness!=='waiting'&&item.readiness!=='checking')card.append(el('p',item.reason,'hint'));
      if(item.qa)card.append(el('p','Sample drawing checks: '+item.qa+'.'));
      if(item.fields?.length){
        const fields=el('ul');
        for(const field of item.fields){
          const mark=field.state==='readable'?'Readable':field.state==='verify'?'Verify':'Not ready';
          fields.append(el('li',field.label+': '+mark+(field.value?' · '+field.value:'')+(field.source?' · '+field.source:'')+(field.reason?' · '+field.reason:'')));
        }
        card.append(fields);
      }
      if(item.findings?.length){const issues=el('ul');item.findings.forEach(value=>issues.append(el('li',value)));card.append(issues);}
      return card;
    }));
  }
  let checkingSaved=false;
  async function checkSaved(){
    if(checkingSaved||running||!savedSamples.length)return;
    checkingSaved=true;
    readiness.clear();drawReadiness();
    run.disabled=true;recheck.disabled=true;
    try{
      await withSamples(savedSamples,controller.signal,(n,total)=>{
        const sample=savedSamples[n-1];
        if(sample.attachment)readiness.set(sample.layout,{expected:sample.layout,name:sample.name,page:sample.page,readiness:'checking'});
        drawReadiness();
        status.textContent='Testing saved setup PDFs: '+n+' of '+total+'…';
      },item=>{readiness.set(item.expected,item);drawReadiness();});
      if(!controller.signal.aborted)status.textContent='Saved setup checks finished. Your review is unchanged.';
    }catch(error){if(!controller.signal.aborted)status.textContent='Could not finish saved setup checks. '+error.message;}
    finally{
      checkingSaved=false;
      if(!controller.signal.aborted){run.disabled=!list.length;recheck.disabled=false;drawReadiness();}
    }
  }
  const recheck=action('Test saved setup PDFs again',checkSaved);recheck.disabled=!savedSamples.length;
  setup.append(readinessSummary,readinessList,recheck);
  const run=action('Run sample tests',async()=>{
    if(running||checkingSaved||!list.length)return;
    running=true;run.disabled=true;picker.disabled=true;recheck.disabled=true;
    for(const c of sampleList.querySelectorAll('select'))c.disabled=true;
    outputs.replaceChildren();status.textContent='Reading sample PDFs…';
    try {
      const results=await withSamples(list,controller.signal,(n,total)=>{status.textContent=`Testing ${n} of ${total}…`;});
      if(controller.signal.aborted)return;
      for(const item of results){
        const card=panel();
        const badge=el('span',item.ok?(item.explicit?'✓ As expected':'✓ Layout detected'):item.checked?'! Check sample':'! Not checked','review-badge');
        badge.dataset.kind=item.ok?'pass':item.checked?'warning':'skipped';
        card.append(group(el('strong',item.name),badge),el('p',item.layout ? 'Layout selected: '+item.layout : 'No layout assigned.'),
          el('p',item.reason || 'No recognition details available.','hint'));
        if(item.qa)card.append(el('p',`Sample drawing checks: ${item.qa}.`));
        if(item.findings.length){
          const ul=el('ul');item.findings.forEach(value=>ul.append(el('li',value)));card.append(ul);
        }
        outputs.append(card);
      }
      status.textContent='Sample tests finished. Original PDFs and review are unchanged.';
    }catch(error){if(!controller.signal.aborted)status.textContent='Could not finish the samples. '+error.message;}
    finally{
      if(!controller.signal.aborted){
        running=false;picker.disabled=false;run.disabled=!list.length;recheck.disabled=!savedSamples.length;
        for(const c of sampleList.querySelectorAll('select'))c.disabled=false;
      }
    }
  },'primary');
  run.disabled=true;
  picker.addEventListener('change',()=>{
    const picked=[...picker.files];list=picked.length<=12?picked.map(file=>({file,layout:'',qa:'layout'})):[];
    run.disabled=checkingSaved||!list.length;outputs.replaceChildren();if(!checkingSaved)status.textContent=picked.length>12?'Choose no more than 12 sample PDFs. Each is tested on its first page.':'';
    sampleList.replaceChildren(...list.map(item=>{
      const card=panel();card.append(el('strong',item.file.name));
      const expected=el('select');expected.setAttribute('aria-label','Expected layout');expected.add(new Option('Show detected layout',''));layouts.forEach(layout=>expected.add(new Option(layout.name,layout.name)));
      const qa=el('select');qa.setAttribute('aria-label','Expected outcome');
      qa.add(new Option('Layout only','layout'));qa.add(new Option('Should pass drawing checks','pass'));qa.add(new Option('Should fail a blocking check','fail'));
      expected.onchange=()=>{item.layout=expected.value;};qa.onchange=()=>{item.qa=qa.value;};
      card.append(group(field('Expected layout',expected),field('Expected outcome',qa)));return card;
    }));
  });
  samples.append(field('Sample PDFs (first page each)',picker),sampleList,run,outputs);
  body.append(counts,setup,saved,samples);
  close.addEventListener('click',()=>dialog.close());
  dialog.addEventListener('cancel',event=>{event.preventDefault();dialog.close();});
  dialog.addEventListener('close',()=>{controller.abort();onClose?.();},{once:true});
  footer.append(action('Done',()=>dialog.close()));
  show();drawReadiness();void checkSaved();
  return dialog;
}
