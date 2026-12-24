import { advancedSetKinds } from './advanced-set-checks.js';
import { revisionFormats } from './revision-rules.js';

export function renderAdvancedSetEditor({draft,fields,changed,redraw,cell,button,getChecks=()=>[]}) {
  const defaults={
    duplicateFilename:{severity:'block'},
    pageCountRange:{min:1,max:1,severity:'block'},
    numberSequence:{completeGroups:false,delimiter:'-',segment:4,prefixChars:0,suffixChars:0,lastDigits:0,groupBy:'numberParts',groupFields:[],start:'',end:'',gap:'warn',severity:'block',scope:{mode:'all',conditions:[]},excluded:''},
    revisionProgression:{source:'previous',equal:'warn',lower:'block',missingPrior:'block'},
  };
  const config=draft.setRule??={...defaults[draft.kind],...(draft.kind==='numberSequence'?{groupFields:[]}: {})};
  const panel=cell('div','','stack');
  const addText=text=>panel.append(cell('p',text,'hint'));
  function input(key,title,{placeholder='',type='text'}={}) {
    const label=cell('label',title,'stack'),node=document.createElement('input');
    node.type=type;node.value=config[key]??'';node.placeholder=placeholder;
    if(type==='number'){node.min='0';node.step='1';}
    node.addEventListener('input',()=>{config[key]=node.value;changed();});
    label.append(node);panel.append(label);
    return node;
  }
  function select(key,title,entries,{rerender=false}={}) {
    const label=cell('label',title,'stack'),node=document.createElement('select');
    node.replaceChildren(...entries.map(([value,name])=>new Option(name,value)));
    node.value=config[key]??entries[0][0];
    node.addEventListener('change',()=>{config[key]=node.value;changed();if(rerender)redraw();});
    label.append(node);panel.append(label);
    return node;
  }
  const policyOptions=[['block','Blocking failure'],['warn','Warning only']];
  const possiblePolicy=[...policyOptions,['allow','Allowed']];
  const chooseSeverity=()=>select('severity','If the rule fails',policyOptions);
  if(draft.kind==='duplicateFilename'){
    addText('Checks filenames case-insensitively across distinct PDFs, regardless of their folder or contents. Multiple sheets from the same multi-page PDF are not duplicates. Checks wait until the complete drawing set is available.');
    chooseSeverity();
  }
  if(draft.kind==='pageCountRange'){
    addText('Checks the measured number of pages in each PDF, rather than extracting the sheet number.');
    input('min','Minimum pages',{type:'number'});input('max','Maximum pages',{type:'number'});chooseSeverity();
    addText('For example, enter 1 to 3 to allow one-, two- and three-page PDFs. Use 1 to 1 for single-page PDFs.');
  }
  if(draft.kind==='numberSequence'){
    const confirmLabel=cell('label','', 'stack'),confirm=document.createElement('input');
    confirm.type='checkbox';confirm.checked=config.completeGroups===true;
    confirm.addEventListener('change',()=>{config.completeGroups=confirm.checked;changed();});
    confirmLabel.append(confirm,document.createTextNode('This drawing set contains complete numbering groups (not a partial issue).'));
    panel.append(confirmLabel);
    addText('Only enable this rule where the submission must contain an uninterrupted numbered group. If drawings are intentionally omitted, a gap is not evidence of an incorrect drawing number.');
    input('delimiter','Separator between drawing number segments',{placeholder:'-'});
    input('segment','Number segment containing the sequence (1 = first)',{type:'number'});
    input('prefixChars','Ignore this many characters before the sequence',{type:'number'});
    input('suffixChars','Ignore this many characters after the sequence',{type:'number'});
    input('lastDigits','Use only the last N numeric digits (optional; 0 = off)',{type:'number'});
    addText('Example VAA01-A-D-101-0: separator -, sequence segment 4. Choose a fixed prefix of 1 character for floor 1 + sheet 01, or last 2 digits for a variable-length floor prefix. Set the unused prefix option to 0. The remaining parts form the default numbering group.');
    const scope=config.scope??={mode:'all',conditions:[]};
    const scopePanel=cell('fieldset','','stack');scopePanel.append(cell('legend','Apply only to selected drawing number codes (optional)'));
    scopePanel.append(cell('p','Without conditions, every identified drawing is eligible. For example: segment 2 = E AND segment 3 = D checks only Electrical category D groups. Other identified drawings show Not applicable.','hint'));
    const modeLabel=cell('label','Match conditions','stack'),scopeMode=document.createElement('select');
    scopeMode.add(new Option('All conditions (AND)','all'));scopeMode.add(new Option('Any condition (OR)','any'));
    scopeMode.value=scope.mode;
    scopeMode.addEventListener('change',()=>{scope.mode=scopeMode.value;changed();});
    modeLabel.append(scopeMode);scopePanel.append(modeLabel);
    for(const [index,condition] of scope.conditions.entries()){
      const card=cell('fieldset','','number-segment');card.append(cell('legend','Condition '+(index+1)));
      const segmentLabel=cell('label','Segment number (1 = first)','stack'),segment=document.createElement('input');
      segment.type='number';segment.min='1';segment.max='20';segment.step='1';segment.value=condition.segment;
      segment.addEventListener('input',()=>{condition.segment=segment.value;changed();});
      segmentLabel.append(segment);card.append(segmentLabel);
      const codesLabel=cell('label','Exact segment codes, separated by commas','stack'),codes=document.createElement('input');
      codes.value=Array.isArray(condition.values)?condition.values.join(', '):condition.values??'';codes.placeholder='E, EP';
      codes.addEventListener('input',()=>{condition.values=codes.value.split(',');changed();});
      codesLabel.append(codes);card.append(codesLabel,button('Remove condition',()=>{scope.conditions.splice(index,1);changed();redraw();}));
      scopePanel.append(card);
    }
    const addScope=button('+ Add scope condition',()=>{scope.conditions.push({segment:1,values:[]});changed();redraw();});
    addScope.disabled=scope.conditions.length>=20;scopePanel.append(addScope);panel.append(scopePanel);
    select('groupBy','Group drawings by',[['numberParts','All remaining number parts (including floor prefix/suffix)'],['fields','Mapped drawing fields only']],{rerender:true});
    const entries=Array.from(fields??[]).filter(([key])=>key!=='number'&&(key==='title'||key==='revision'||key==='status'||key.startsWith('custom:')));
    if(config.groupBy==='fields')addText('Choose the mapped fields defining each independent numbering group, e.g. Discipline and Category.');
    else addText('Optionally add mapped fields to separate numbering groups further.');
    const group=cell('fieldset','','stack');group.append(cell('legend','Mapped grouping fields'));
    for(const [key,name] of entries){
      const label=cell('label',''),box=document.createElement('input');
      box.type='checkbox';box.checked=(config.groupFields??[]).includes(key);
      box.addEventListener('change',()=>{
        config.groupFields=box.checked?[...new Set([...(config.groupFields??[]),key])]:(config.groupFields??[]).filter(item=>item!==key);
        changed();
      });label.append(box,document.createTextNode(' '+name));group.append(label);
    }
    panel.append(group);
    input('start','Expected starting number (optional)',{type:'number',placeholder:'1'});
    input('end','Expected ending number (optional)',{type:'number',placeholder:'99'});
    input('excluded','Excluded or reserved numbers / inclusive ranges (optional)',{placeholder:'20, 30, 56-59'});
    addText('Excluded values are not required for a complete sequence. If a drawing in this group uses a reserved number, it is flagged.');
    select('gap','Missing sequence numbers',possiblePolicy);
    select('severity','Duplicate, reserved or out-of-range sequence numbers',policyOptions);
    addText('Leave the start and end blank to check only gaps between the smallest and largest numbers present. Leading zero formatting remains a separate segmented drawing-number check.');
  }
  if(draft.kind==='revisionProgression'){
    select('source','Compare with',[['previous','Previously loaded drawing set'],['history','Previous entry in mapped revision history'],['either','Loaded previous set; use mapped history as fallback']]);
    select('equal','Same revision as the previous issue',possiblePolicy);
    select('lower','Lower revision than the previous issue',possiblePolicy);
    select('missingPrior','Missing comparison source or incompatible revision format',policyOptions);
    addText('Allow equal only when unchanged drawings or permitted resubmissions use the same revision. New drawings with no prior matching record are not applicable. If previous data is missing or formats cannot be compared, the check remains unverified. A gap check is separate.');
    const formatLabel=cell('label','Ordered revision format','stack'),mode=document.createElement('select');
    const existing=getChecks().filter(check=>check.kind==='revisionFormat'&&check.revisionFormat);
    mode.add(new Option('Automatic (built-in decimal, number, redline)','auto'));
    for(const [id,style] of Object.entries(revisionFormats))mode.add(new Option(style.label+' ('+style.example+')',id));
    mode.add(new Option('Custom mask (one ordered letter or digit sequence)','custom'));
    if(existing.length)existing.forEach((check,i)=>mode.add(new Option('Reuse existing revision-format check '+(i+1),'copy-'+i)));
    if(draft.revisionFormat?.mode==='field')mode.add(new Option('Current copied stage-based revision format','prior'));
    else if(draft.revisionFormat?.format?.startsWith('custom-')&&draft.revisionFormat.format!=='custom-1')mode.add(new Option('Current copied custom format','prior'));
    const current=draft.revisionFormat;
    mode.value=!current?'auto':current.mode==='field'?'prior':current.format==='custom-1'?'custom':current.format.startsWith('custom-')?'prior':current.format;
    mode.addEventListener('change',()=>{
      const value=mode.value;
      if(value==='auto')delete draft.revisionFormat;
      else if(value==='custom')draft.revisionFormat={mode:'fixed',format:'custom-1',customFormats:{'custom-1':{name:'Custom ordered revision',mask:'P##'}}};
      else if(value.startsWith('copy-'))draft.revisionFormat=structuredClone(existing[Number(value.slice(5))].revisionFormat);
      else if(value!=='prior')draft.revisionFormat={mode:'fixed',format:value};
      changed();redraw();
    });formatLabel.append(mode);panel.append(formatLabel);
    if(current?.mode==='fixed'&&current.format==='custom-1'){
      const label=cell('label','Custom revision mask','stack'),node=document.createElement('input'),style=current.customFormats['custom-1'];
      node.value=style.mask;node.placeholder='P##';node.maxLength=60;
      node.addEventListener('input',()=>{style.mask=node.value;changed();});
      label.append(node);panel.append(label,cell('p','Examples: P## (P01, P02), @ (A, B), C{N} (C1, C2). Different prefixes/formats are not inferred as ordered transitions.','hint'));
    }
    if(current?.mode==='field')addText('This rule uses the copied stage-to-format mapping. Copy the format check again if it changes.');
  }
  return panel;
}
