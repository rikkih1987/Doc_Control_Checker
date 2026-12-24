const conditions=[['in','Equals one of'],['notIn','Does not equal any of'],['mask','Matches a format'],['hasValue','Has a value'],['blank','Is blank']];
const assertions=[['in','Equals one of'],['notIn','Does not equal any of'],['mask','Matches a format'],['range','Is in a numeric range'],['required','Has a value'],['equalsField','Equals another field'],['notContainsField','Does not contain another field']];

function node(tag,text='',className='') {
  const control=document.createElement(tag);
  if(text)control.textContent=text;
  if(className)control.className=className;
  return control;
}
function button(text,action) {
  const element=node('button',text);element.type='button';element.addEventListener('click',action);return element;
}
function field(label,control) {
  const wrapper=node('label',label,'stack');wrapper.append(control);return wrapper;
}
function selection(label,options,value,update) {
  const input=node('select');input.setAttribute('aria-label',label);
  for(const [key,name] of options)input.add(new Option(name,key));
  if(value&&!options.some(([key])=>key===value))input.add(new Option('Unavailable: '+value,value));
  input.value=value??'';
  input.addEventListener('change',()=>update(input.value));
  return field(label,input);
}
function input(label,value,update,placeholder='') {
  const control=node('input');control.value=value??'';control.placeholder=placeholder;
  control.addEventListener('input',()=>update(control.value));
  return field(label,control);
}
const split=text=>text.split(',').map(value=>value.trim()).filter(Boolean);
const emptyWhen=()=>({mode:'all',conditions:[]});

export function editAdvancedFieldCheck(root,draft,fieldOptions,changed) {
  // fieldOptions is the builder's filtered iterable of [rule field key, label] pairs.
  const options=[['','Choose a mapped field'],...Array.from(fieldOptions)];
  const sourceOptions=options.filter(([key])=>key!==draft.field);
  const kind=draft.kind;
  if(!draft.advanced || (kind==='linkedDrawing')!==Boolean(draft.advanced.targetField!==undefined))draft.advanced={};
  const config=draft.advanced;
  config.when??=emptyWhen();
  if(kind==='conditionalField') {
    if(!config.when.conditions.length)config.when.conditions.push({field:'',operator:'in',values:[]});
    config.then??={operator:'in',values:[]};
  }
  if(kind==='notContainsField')config.then={operator:'notContainsField',field:config.then?.field??''};
  if(kind==='linkedDrawing') {
    config.targetField??='number';config.targetWhen??=emptyWhen();config.match??={mode:'whole'};
  }
  const edit=(object,key,value)=>{object[key]=value;changed();};
  const rerender=()=>{draw();changed();};
  function conditionsPanel(config,title,required=false) {
    const section=node('fieldset','','number-segment');
    section.append(node('legend',title),node('p',required?'The rule only applies when this condition group is satisfied. Add a complementary rule if other values must be rejected.':'Leave empty to apply to all drawings.', 'hint'));
    if(config.conditions.length)section.append(selection('Combine conditions',[['all','All conditions (AND)'],['any','Any condition (OR)']],config.mode,value=>edit(config,'mode',value)));
    config.conditions.forEach((condition,index)=>{
      const card=node('fieldset');card.append(node('legend','Condition '+(index+1)),
        selection('Mapped field',options,condition.field,value=>edit(condition,'field',value)),
        selection('Operator',conditions,condition.operator,value=>{condition.operator=value;condition.values??=[];rerender()}));
      if(['in','notIn','mask'].includes(condition.operator))card.append(input(condition.operator==='mask'?'Format masks (comma separated)':'Values (comma separated)',
        (condition.values??[]).join(', '),value=>edit(condition,'values',split(value)),condition.operator==='mask'?'P##, A-####':'E, M, S'));
      const remove=button('Remove condition',()=>{config.conditions.splice(index,1);rerender();});
      remove.disabled=required&&config.conditions.length===1;
      card.append(remove);section.append(card);
    });
    const add=button('+ Add condition',()=>{config.conditions.push({field:'',operator:'in',values:[]});rerender();});
    add.disabled=config.conditions.length>=20;section.append(add);return section;
  }
  function assertionPanel() {
    const rule=config.then,section=node('fieldset','','number-segment');
    section.append(node('legend','Then require this on the selected field'));
    if(kind!=='notContainsField')section.append(selection('Requirement',assertions,rule.operator,value=>{config.then={operator:value,values:[]};rerender()}));
    if(['in','notIn','mask'].includes(rule.operator))section.append(input(rule.operator==='mask'?'Format masks (comma separated)':'Values (comma separated)',
      (rule.values??[]).join(', '),value=>edit(rule,'values',split(value)),rule.operator==='mask'?'P##, C##':'S0, S1'));
    else if(rule.operator==='range')section.append(input('Minimum',rule.min,value=>edit(rule,'min',value),'1'),
      input('Maximum',rule.max,value=>edit(rule,'max',value),'99'),
      input('Required digits (optional)',rule.digits,value=>edit(rule,'digits',value),'2'));
    else if(['equalsField','notContainsField'].includes(rule.operator))section.append(selection('Related field',sourceOptions,rule.field,value=>edit(rule,'field',value)));
    return section;
  }
  function draw() {
    const panels=[];
    if(kind==='conditionalField')panels.push(node('p','Example: when Status is S3, Revision must match P##. When the conditions do not apply, this check is not applicable.', 'hint'));
    else if(kind==='notContainsField')panels.push(node('p','Example: Drawing title must not repeat the Drawing number. This checks the actual extracted fields, not a typed reference.', 'hint'));
    else panels.push(node('p','Example: EPMS diagrams must have one associated electrical drawing. Compare the shared building/number/sector segments and restrict candidate drawings to Electrical. Checks use the complete submission, not the current filter.', 'hint'));
    panels.push(conditionsPanel(config.when,'When to apply this check',kind==='conditionalField'));
    if(kind==='linkedDrawing') {
      const section=node('fieldset','','number-segment');
      section.append(node('legend','Associated drawing'),
        selection('Match against field on another drawing',options,config.targetField,value=>edit(config,'targetField',value)),
        selection('Compare',[['whole','Whole field value'],['segments','Only selected segments']],config.match.mode,value=>{config.match=value==='segments'?{mode:value,delimiter:'-',source:[1],target:[1]}:{mode:value};rerender()}));
      if(config.match.mode==='segments')section.append(input('Separator',config.match.delimiter,value=>edit(config.match,'delimiter',value),'-'),
        input('Source segment positions (1-based)',config.match.source.join(', '),value=>edit(config.match,'source',split(value)),'1, 4, 5'),
        input('Associated segment positions (1-based)',config.match.target.join(', '),value=>edit(config.match,'target',split(value)),'1, 4, 5'),
        node('p','For VAA01-A-D-101-0, positions 1, 4, 5 compare VAA01 / 101 / 0 and ignore the discipline and category. Use conditions to limit the source and candidate drawing types.','hint'));
      panels.push(section,conditionsPanel(config.targetWhen,'Which other drawings may match'),node('p','Zero matches or multiple matches are flagged. An unread candidate or an incomplete drawing set is not treated as a pass.', 'hint'));
    } else panels.push(assertionPanel());
    root.replaceChildren(...panels);
  }
  draw();return root;
}
