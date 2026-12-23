import { action, createManagementDialog, el, field, group } from './list-dialog.js';
import { makeDrawingCheckBuilder } from './check-builder.js';
import { makeManageExports } from './manage-exports.js';
import { parseRules, canonical } from './checks.js';
import { validateExportHeadings } from './register-files.js';
import { latestStandards, makeStandardsProfile, parseStandardsProfile, standardsFields, standardsRules, standardsUsage, browsedStandardsUsage } from './standards-profile.js';
import { download } from './templates.js';

// Reuse the production rule and export editors without sharing their drafts,
// event listeners, or DOM identities with the active project.
function cloneControls(source, mainId, prefix, host) {
  const original=source[mainId], clone=original.cloneNode(true);
  const controls={};
  for (const node of [clone,...clone.querySelectorAll('[id]')]) {
    controls[node.id]=node;
    node.id=prefix+node.id;
  }
  for (const node of [clone,...clone.querySelectorAll('[aria-labelledby],[aria-describedby],[for]')]) {
    for (const attr of ['aria-labelledby','aria-describedby','for']) {
      if (node.hasAttribute(attr)) node.setAttribute(attr,node.getAttribute(attr).split(' ').map(id=>controls[id]?prefix+id:id).join(' '));
    }
  }
  host.append(clone);
  return controls;
}

export function openStandardsManager({ui, entries, save, projectSource, apply, current, projectName, projectRules}) {
  const {dialog,body,footer,status,show}=createManagementDialog('Manage standards profiles',
    'Reusable drawing rules and export defaults. No project layouts, PDFs, team, register or review history are stored here.','standards-manager');
  let editing, selected, savedEntries=entries, saving=false;
  const picker=el('select'); picker.setAttribute('aria-label','Standards profile');
  const importFile=el('input'); importFile.type='file';importFile.accept='.json';importFile.hidden=true;
  const editor=el('section','','section-card');
  const name=el('input');name.maxLength=80;
  const standardFields=el('div','','actions');
  const custom=el('input');custom.maxLength=80;custom.placeholder='e.g. Milestone';
  const count=el('p','','hint');
  const compare=el('select');compare.append(new Option('Optional','optional'),new Option('Required for submission','required'));
  const checkSearch=el('input');checkSearch.type='search';checkSearch.placeholder='Search checks';checkSearch.setAttribute('aria-label','Search standards checks');
  const add=action('Add check',()=>{},'primary'), noChecks=el('p','No checks defined. Add a rule.','hint'), list=el('div');
  const exportButton=action('Manage export columns',()=>{});
  const childHost=el('div');
  const checkUi={...cloneControls(ui,'drawing-check-dialog','standards-',childHost),
    'drawing-check-search':checkSearch,'no-drawing-checks':noChecks,'add-check':add,'extra-checks':list};
  checkUi['drawing-check-dialog'].classList.add('standards-check-dialog');
  checkUi['drawing-check-form'].classList.add('standards-check-form');
  checkUi['drawing-check-error'].classList.add('standards-check-error');
  checkUi['drawing-check-dialog'].querySelector('.check-dialog-footer .hint').textContent='Save check updates this profile draft. Save a profile version to keep it.';
  const exportUi={...cloneControls(ui,'manage-exports-dialog','standards-',childHost),'manage-exports':exportButton};
  const fields=()=>standardsFields(editing?.rules,editing?.fields);
  const builder=makeDrawingCheckBuilder({ui:checkUi,cell:el,button:(label,fn,attrs={})=>{
    const node=action(label,fn);for(const [key,val] of Object.entries(attrs))node.setAttribute(key,val);return node;
  },getChecks:()=>editing.rules.drawingChecks,getFields:fields,getRows:()=>[],getLayouts:()=>[],isBusy:()=>saving,
    standardsMode:true,canTestSetup:()=>false,openMapping:()=>{},changed:()=>drawCount()});
  makeManageExports({ui:exportUi,getFields:fields,getSettings:()=>editing.rules,isBusy:()=>saving,isShared:()=>false,
    saveSettings(next){editing.rules={...editing.rules,...next};drawCount();return true;}});
  const addCustom=action('Add field',()=>{
    const label=custom.value.trim();if(!label)return;
    if(fields().has('custom:'+canonical(label))){status.textContent='That field already exists.';return;}
    if(editing.fields.length>=100){status.textContent='Use up to 100 declared fields.';return;}
    editing.fields.push(label);custom.value='';drawFields();builder.draw();
  });
  const change=()=>!editing || window.confirm('Discard the unsaved standards profile draft?');
  const showEditor=(source, duplicate=false)=>{
    if(!change())return;
    selected=duplicate?null:source;
    editing={name:source?.name?source.name+(duplicate?' copy':''):'',rules:standardsRules(source?.rules),fields:structuredClone(source?.fields??[])};
    name.value=editing.name;compare.value=editing.rules.referenceComparisonMode;
    editor.hidden=false;status.textContent='';builder.clearTestNotes();drawFields();builder.draw();drawCount();name.focus();
  };
  function drawFields(){
    const used=standardsFields(editing.rules);
    standardFields.replaceChildren(...editing.fields.map(label=>{
      const remove=action(label+' ×',()=>{
        if(used.has('custom:'+canonical(label))) {status.textContent='Remove the checks and export columns using this field first.';return;}
        editing.fields=editing.fields.filter(x=>x!==label);drawFields();builder.draw();
      });remove.title='Remove custom field';return remove;
    }));
  }
  function drawCount(){count.textContent=editing.rules.drawingChecks.length+' checks · '+editing.rules.columns.length+' default export columns';}
  const activeCard=el('section','','standards-active-card');
  activeCard.id='standards-manager-active';
  const activeTitle=el('p','','standards-active-name'), activeDetail=el('p','','hint'), activeNewer=el('p','','standards-newer');
  const activeCaption=el('p',projectName?'Active on '+projectName:'Current project','standards-caption');
  activeCard.append(activeCaption,activeTitle,activeDetail,activeNewer);
  function drawActive(){
    const usage=standardsUsage(projectName,projectRules,current,savedEntries);
    activeCard.dataset.tone=usage.tone;activeTitle.textContent=usage.title;activeDetail.textContent=usage.detail;
    activeNewer.textContent=usage.newer;activeNewer.hidden=!usage.newer;
  }
  function updateSelection(){
    const p=selectedLatest();
    for(const ctrl of [edit,duplicate,exportFile,use])ctrl.disabled=!p || (ctrl===use&&!apply);
    info.textContent=p? p.rules.drawingChecks.length+' checks · '+p.fields.length+' custom fields · version '+p.revision:'Create a new standards profile or import a profile JSON.';
    selectionState.textContent=browsedStandardsUsage(projectName,current,p);
    selectionState.hidden=!p;
    selectionState.dataset.tone=p && current?.id===p.id && current.revision===p.revision?'active':'neutral';
    use.textContent=p&&projectName?'Apply '+p.name+' v'+p.revision+' to '+projectName:'Apply to open project';
    use.title=apply?'Replace the project drawing checks and export defaults. Layouts, packages, register and team stay unchanged.':'Open a project before applying a profile.';
  }
  function populate(){
    drawActive();
    const latest=latestStandards(savedEntries);
    picker.replaceChildren(new Option('Select a saved standards profile',''),...latest.map(p=>new Option(p.name+' · v'+p.revision,p.id)));
    if(selected)picker.value=selected.id;
    updateSelection();
  }
  const selectedLatest=()=>latestStandards(savedEntries).find(p=>p.id===picker.value);
  const edit=action('Edit',()=>showEditor(selectedLatest()));
  const duplicate=action('Duplicate',()=>showEditor(selectedLatest(),true));
  const exportFile=action('Export JSON',()=>{
    const p=selectedLatest();if(p)download(p.name.replace(/[<>:"/\\|?*]/g,'-')+'.v'+p.revision+'.standards.json',JSON.stringify(p,null,2),'application/json');
  });
  const use=action('Apply to open project',async()=>{
    if(editing){status.textContent='Save or cancel your draft before applying a profile.';return;}
    try{if(await apply(selectedLatest()))dialog.close();}catch(e){status.textContent=e.message;}
  });
  const info=el('p','','hint');
  const selectionState=el('p','','standards-selection-state');selectionState.id='standards-library-selection';
  picker.onchange=updateSelection;
  const close=()=>{if(!saving&&change())dialog.close();};
  dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
  importFile.onchange=async()=>{
    const file=importFile.files[0];importFile.value='';if(!file||saving||!change())return;
    try{
      saving=true;const parsed=parseStandardsProfile(JSON.parse(await file.text()));validateExportHeadings(parsed.rules);
      savedEntries=await save(parsed);editing=null;editor.hidden=true;selected=parsed;populate();status.textContent='Imported '+parsed.name+' v'+parsed.revision+'.';
    }catch(e){status.textContent=e.message;}finally{saving=false;}
  };
  const saveDraft=action('Save profile version',async()=>{
    if(!editing||saving)return;
    try{
      saving=true;saveDraft.disabled=true;editing.rules.referenceComparisonMode=compare.value;
      validateExportHeadings(parseRules(editing.rules));
      const next=makeStandardsProfile(name.value,editing.rules,editing.fields,selected);
      savedEntries=await save(next);selected=next;editing=null;editor.hidden=true;populate();
      status.textContent='Saved '+next.name+' v'+next.revision+'. Existing projects are unchanged.';
    }catch(e){status.textContent=e.message;}finally{saving=false;saveDraft.disabled=false;}
  },'primary');
  editor.append(el('h3','Edit standards profile'),field('Profile name',name),count,el('h4','Declared custom fields'),
    el('p','Define field names now; map their actual PDF areas in each project. The same name is used across layouts.','hint'),
    group(custom,addCustom),standardFields,el('h4','Drawing checks'),group(checkSearch,add),noChecks,list,
    field('Default register comparison',compare),exportButton,group(action('Cancel draft',()=>{if(change()){editing=null;editor.hidden=true;status.textContent='';}}),saveDraft));
  editor.hidden=true;
  body.append(activeCard,el('h3','Browse reusable profiles','standards-library-heading'),field('Saved standards profiles',picker), info, selectionState, group(edit,duplicate,exportFile),group(use),
    ...(current&&!savedEntries.some(p=>p.id===current.id&&p.revision===current.revision)?[action('Save this project’s pinned standards to library',async()=>{try{savedEntries=await save(current);selected=current;populate();status.textContent='Pinned version copied to the library.';}catch(e){status.textContent=e.message;}})]:[]),
    group(action('New standards profile',()=>showEditor(null),'primary'),...(projectSource?[action('Copy rules from open project',()=>{
      try{showEditor(projectSource(),true);}catch(e){status.textContent=e.message;}
    })]:[]),action('Import standards JSON',()=>importFile.click())),importFile,editor,childHost);
  footer.append(action('Done',close,'primary'));
  if(current){selected=current;}
  populate();show();
}
