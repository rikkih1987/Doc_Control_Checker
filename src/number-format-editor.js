const ruleKinds = [['allowed', 'Allowed codes'], ['mask', 'Letter and digit mask'], ['range', 'Number range'],
  ['ranges','Multiple ranges & exclusions'],['composite','Joined parts (no separator)'],['alternatives','Alternative formats']];
const makeRule = (kind = 'allowed') => ({ kind, value: '', digits: '', min: '', max: '',
  ...(kind==='ranges'?{minDigits:2,maxDigits:2,ranges:'',exclude:''}:{}),
  ...(kind==='composite'?{parts:[{optional:true,rule:{kind:'allowed',value:''}},{optional:false,rule:{kind:'mask',value:'##'}}]}:{}),
  ...(kind==='alternatives'?{rules:[{kind:'mask',value:'##'},{kind:'mask',value:'@##'}]}:{}) });

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function button(text, action, className) {
  const node = element('button', text, className);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}
function label(text, control) {
  const node = element('label', text, 'stack');
  node.append(control);
  return node;
}
function input(text, value, update, placeholder = '', numeric = false) {
  const node = element('input');
  node.type = 'text';
  if (numeric) node.inputMode = 'numeric';
  node.value = value ?? '';
  node.placeholder = placeholder;
  node.addEventListener('input', () => update(node.value));
  return label(text, node);
}
function select(text, options, value, update) {
  const node = element('select');
  node.setAttribute('aria-label', text);
  for (const [key, name] of options) node.add(new Option(name, key));
  node.value = value;
  node.addEventListener('change', () => update(node.value));
  return label(text, node);
}
function checkbox(text,checked,update) {
  const control=element('input');control.type='checkbox';control.checked=checked===true;
  control.addEventListener('change',()=>update(control.checked));
  const wrapper=element('label','');wrapper.append(control,document.createTextNode(' '+text));return wrapper;
}

export function editNumberSegments(root, addButton, segments, changed, observed = new WeakMap()) {
  root.addEventListener('input', changed);
  root.addEventListener('change', changed);
  function redraw() {draw();changed();}
  function ruleControls(rule,depth=0) {
    const panel = element('div', '', 'number-rule-inputs');
    const options=ruleKinds.filter(([kind])=>depth===0||kind!=='alternatives'&&(depth===1||kind!=='composite'));
    panel.append(select('Rule', options, rule.kind, kind => {
      for(const key of Object.keys(rule))delete rule[key];
      Object.assign(rule, makeRule(kind));
      redraw();
    }));
    const addInput=(key,text,placeholder='',numeric=false)=>panel.append(input(text,rule[key],value=>{rule[key]=value;},placeholder,numeric));
    if (rule.kind === 'range') {
      for (const [key, text] of [['digits', 'Digits'], ['min', 'Minimum'], ['max', 'Maximum']]) addInput(key,text,'',true);
    } else if(rule.kind==='ranges') {
      addInput('minDigits','Minimum digits','2',true);addInput('maxDigits','Maximum digits','3',true);
      addInput('ranges','Allowed numbers or ranges','11-54, 70-99');
      addInput('exclude','Excluded numbers or ranges (optional)','20, 30, 40, 50, 56-59');
      panel.append(element('p','Ranges include both endpoints. Digit counts include leading zeros. Example: 01 is accepted by range 1–10 with two digits.','hint'));
    } else if(rule.kind==='composite') {
      panel.append(element('p','Join parts directly, without a separator. Example: optional floor code (1, 2, R) followed by a required 2-digit sheet ID.','hint'));
      for(const [i,part] of rule.parts.entries()){
        const card=element('fieldset');card.append(element('legend','Joined part '+(i+1)),
          checkbox('Optional part',part.optional,value=>{part.optional=value;}),
          ruleControls(part.rule,2),button('Remove joined part',()=>{rule.parts.splice(i,1);redraw();},'destructive-action'));
        card.lastChild.disabled=rule.parts.length===1;panel.append(card);
      }
      const add=button('Add joined part',()=>{rule.parts.push({optional:false,rule:makeRule('mask')});redraw();});
      add.disabled=rule.parts.length>=10;panel.append(add);
    } else if(rule.kind==='alternatives') {
      panel.append(element('p','Accept a segment if it matches at least one of these formats, for example a 2-digit sheet ID OR a floor code joined to a 2-digit ID.','hint'));
      for(const [i,item] of rule.rules.entries()){
        const card=element('fieldset');card.append(element('legend','Alternative '+(i+1)),ruleControls(item,1),
          button('Remove alternative',()=>{rule.rules.splice(i,1);redraw();},'destructive-action'));
        card.lastChild.disabled=rule.rules.length===2;panel.append(card);
      }
      const add=button('Add alternative format',()=>{rule.rules.push(makeRule('mask'));redraw();});
      add.disabled=rule.rules.length>=20;panel.append(add);
    } else {
      addInput('value',rule.kind === 'allowed' ? 'Codes, separated by commas' : 'Mask',rule.kind === 'allowed' ? 'A, S, M, E, FP' : '####');
    }
    return panel;
  }

  function draw() {
    addButton.disabled = segments.length >= 20;
    root.replaceChildren(...segments.map((segment, index) => {
      segment.conditions??=[];
      const section = element('fieldset', '', 'number-segment');
      const remove = button(`Remove segment ${index + 1}`, () => {
        segments.splice(index, 1);
        for (const remaining of segments) {
          remaining.conditions = remaining.conditions.filter(item => item.when?!item.when.some(clause=>clause.source===index):item.source!==index);
          for (const item of remaining.conditions) {
            if(item.when)for(const clause of item.when){if(clause.source>index)clause.source--;}
            else if (item.source > index) item.source--;
          }
        }
        redraw();
      }, 'destructive-action');
      section.append(element('legend', `Segment ${index + 1}`), input('Segment name', segment.name, name => { segment.name = name; }),
        remove);
      if (index) {
        const separator = input('Separator before this segment', segment.separator,
          value => { segment.separator = value; }, 'e.g. - or .');
        separator.classList.add('number-segment-separator');
        section.append(separator);
      }
      section.append(element('p', 'Default rule (when no conditional rule applies)', 'hint'), ruleControls(segment.rule),
        input('Allowed suffixes (optional, comma-separated)', segment.suffixes, value => { segment.suffixes = value; }, 'e.g. A, B, ALT'));
      const codes = observed.get(segment);
      if (codes?.length) {
        section.append(element('p', 'Observed: ' + codes.join(', '), 'hint'));
        if (segment.rule.kind !== 'allowed' || segment.rule.value !== codes.join(', ')) {
          section.append(button('Use only observed codes', () => {
            for(const key of Object.keys(segment.rule))delete segment.rule[key];
            Object.assign(segment.rule, makeRule(), { value: codes.join(', ') });
            redraw();
          }));
        }
      }
      if (index === 0) {
        section.append(element('p', 'Suffixes are optional additions to a valid base. The rule checks the base value before the suffix.', 'hint'));
        return section;
      }
      const sources=segments.slice(0,index).map((_, previous)=>[String(previous),`Segment ${previous + 1}${segments[previous].name?.trim() ? ` · ${segments[previous].name.trim()}` : ''}`]);
      if(segment.conditions.length) section.append(element('p','Conditional rules replace the default. If overlapping conditions select different rules, the check flags the conflict instead of guessing.','hint'));
      for (const [i, condition] of segment.conditions.entries()) {
        const card = element('fieldset');
        card.append(element('legend', `Conditional rule ${i + 1}`));
        if(!condition.when) {
          card.append(select('Earlier segment',sources,String(condition.source),value=>{
            // Keep legacy rules valid; they share one source until explicitly converted.
            for(const item of segment.conditions)if(!item.when)item.source=Number(value);
            redraw();
          }),input('When the earlier segment’s base is one of these codes', condition.values, value => { condition.values = value; }, 'A, S'),
          button('Use multiple conditions',()=>{
            condition.mode='all';condition.when=[{source:condition.source,values:condition.values}];delete condition.source;delete condition.values;redraw();
          }));
        }else{
          card.append(select('Apply when', [['all','ALL conditions match (AND)'],['any','ANY condition matches (OR)']],condition.mode,value=>{condition.mode=value;}));
          for(const [j,clause] of condition.when.entries()){
            const clauseCard=element('fieldset');clauseCard.append(element('legend','Condition '+(j+1)),
              select('Earlier segment',sources,String(clause.source),value=>{clause.source=Number(value);}),
              input('Is one of these codes',clause.values,value=>{clause.values=value;},'E, M'),
              button('Remove condition',()=>{condition.when.splice(j,1);redraw();},'destructive-action'));
            clauseCard.lastChild.disabled=condition.when.length===1;card.append(clauseCard);
          }
          const addClause=button('Add condition',()=>{condition.when.push({source:index-1,values:''});redraw();});
          addClause.disabled=condition.when.length>=20;card.append(addClause);
        }
        card.append(element('p','Rule when matched','hint'),ruleControls(condition.rule),
          button(`Remove conditional rule ${i + 1}`, () => { segment.conditions.splice(i, 1); redraw(); }, 'destructive-action'));
        section.append(card);
      }
      const add = button('Add conditional rule', () => {
        segment.conditions.push({mode:'all',when:[{source:index-1,values:''}],rule:makeRule('range')});
        redraw();
        root.children[index].querySelector('fieldset:last-of-type input')?.focus();
      });
      add.disabled = segment.conditions.length >= 50;
      section.append(add);
      return section;
    }));
  }

  addButton.addEventListener('click', () => {
    segments.push({ name: '', separator: '-', rule: makeRule(), conditions: [] });
    redraw();
    root.lastElementChild?.querySelector('input').focus();
  });
  draw();
}
