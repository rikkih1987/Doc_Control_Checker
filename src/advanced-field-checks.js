import { canonical } from './drawing-identity.js';

export const advancedFieldKinds = Object.freeze({
  conditionalField: 'Applies a conditional field rule',
  notContainsField: 'Does not contain another field',
  linkedDrawing: 'Has a matching associated drawing',
});
export const isAdvancedFieldKind = kind => Object.hasOwn(advancedFieldKinds, kind);

const valueList = value => [...new Set((Array.isArray(value) ? value : []).map(canonical).filter(Boolean))];
const MAX_CONDITIONS = 20;
const maskPattern = /^[A-Z0-9#@?_. /-]{1,100}\*?$/;
const requireField = (value, isField, label) => {
  if (!isField(value)) throw new Error('Choose a mapped field for ' + label + '.');
  return value;
};
const integer = (value, label) => {
  if (!/^\d{1,15}$/.test(String(value))) throw new Error(label + ' must be a non-negative whole number.');
  return Number(value);
};
function list(value, masks = false) {
  const codes = valueList(value);
  if (!codes.length || codes.length > 200 || codes.some(code => code.length > 300 || (masks && !maskPattern.test(code)))) {
    throw new Error(masks ? 'Enter up to 200 valid format masks (# digit, @ letter, ? letter or digit, trailing *).' :
      'Enter 1–200 non-empty values (up to 300 characters each).');
  }
  return codes;
}
function parseWhen(raw, isField, {required = false} = {}) {
  const conditions = raw?.conditions ?? [];
  if (!Array.isArray(conditions) || conditions.length > MAX_CONDITIONS || (required && !conditions.length)) {
    throw new Error('Add ' + (required ? '1–' : 'up to ') + MAX_CONDITIONS + ' conditions.');
  }
  if (conditions.length && !['all','any'].includes(raw?.mode)) throw new Error('Choose whether all or any conditions must match.');
  return { mode: raw?.mode === 'any' ? 'any' : 'all', conditions: conditions.map(condition => {
    const field = requireField(condition?.field, isField, 'each condition');
    const operator = condition.operator;
    if (!['in','notIn','mask','hasValue','blank'].includes(operator)) throw new Error('Choose a valid condition operator.');
    return {field,operator,...(['in','notIn','mask'].includes(operator) ? {values:list(condition.values,operator==='mask')} : {})};
  }) };
}
function parseAssertion(raw, isField, field) {
  const operator = raw?.operator;
  if (!['in','notIn','mask','range','required','equalsField','notContainsField'].includes(operator)) {
    throw new Error('Choose what the checked field must satisfy.');
  }
  if (['in','notIn','mask'].includes(operator)) return {operator,values:list(raw.values,operator==='mask')};
  if (operator === 'range') {
    const min=integer(raw.min,'Minimum'), max=integer(raw.max,'Maximum');
    if (max<min) throw new Error('Maximum must be greater than or equal to minimum.');
    const digits = raw.digits == null || raw.digits === '' ? null : integer(raw.digits,'Digit count');
    if (digits!==null && (digits<1||digits>15||max>=10**digits)) throw new Error('Choose 1–15 digits; the range must fit the digit count.');
    return {operator,min,max,...(digits!==null?{digits}:{})};
  }
  if (['equalsField','notContainsField'].includes(operator)) {
    const other = requireField(raw.field,isField,'the related value');
    if (field===other) throw new Error('Choose a different field to compare with.');
    return {operator,field:other};
  }
  return {operator};
}

export function parseAdvancedFieldCheck(check,isField) {
  const {kind,field} = check;
  const raw = check.advanced ?? {};
  const when = parseWhen(raw.when,isField,{required:kind==='conditionalField'});
  if (kind==='conditionalField') return {advanced:{when,then:parseAssertion(raw.then,isField,field)}};
  if (kind==='notContainsField') return {advanced:{when,then:parseAssertion({operator:'notContainsField',field:raw.then?.field},isField,field)}};
  if (kind==='linkedDrawing') {
    const targetField = requireField(raw.targetField,isField,'the associated drawing');
    const targetWhen = parseWhen(raw.targetWhen,isField);
    const match = raw.match ?? {};
    const mode = match.mode ?? 'whole';
    if (!['whole','segments'].includes(mode)) throw new Error('Choose how associated drawing values are matched.');
    let comparison = {mode};
    if (mode==='segments') {
      const delimiter = String(match.delimiter ?? '');
      if (!/^[-_. /:+|~]{1,5}$/.test(delimiter)) throw new Error('Enter a segment separator, for example a hyphen.');
      const positions = value => {
        if (!Array.isArray(value) || !value.length || value.length>20) throw new Error('Enter 1–20 segment positions.');
        const parsed = value.map(v=>integer(v,'Segment position'));
        if (parsed.some(n=>n<1||n>20) || new Set(parsed).size!==parsed.length) throw new Error('Segment positions must be distinct and between 1 and 20.');
        return parsed;
      };
      const source = positions(match.source),target=positions(match.target);
      if (source.length!==target.length) throw new Error('Select the same number of source and associated segments.');
      comparison={mode,delimiter,source,target};
    }
    return {advanced:{when,targetField,targetWhen,match:comparison}};
  }
  throw new Error('Unknown advanced drawing rule.');
}

export function advancedFieldDependencies(check) {
  if (!isAdvancedFieldKind(check.kind)) return [];
  const config=check.advanced??{};
  // The association's target fields describe other rows; never require those on this row.
  return [...new Set([check.field,...(config.when?.conditions??[]).map(c=>c.field),
    ...(['equalsField','notContainsField'].includes(config.then?.operator)?[config.then.field]:[])])];
}
export function advancedFieldAllFields(check) {
  return [...new Set([...advancedFieldDependencies(check),...(check.kind==='linkedDrawing'?
    [check.advanced.targetField,...check.advanced.targetWhen.conditions.map(c=>c.field)]:[])])];
}

function matchesMask(value,mask) {
  if (!value) return false;
  for (let i=0;i<mask.length;i++) {
    const token=mask[i],character=value[i]??'';
    if(token==='*')return true;
    if(token==='#'?!/[0-9]/.test(character):token==='@'?!/[A-Z]/.test(character):token==='?'?!/[A-Z0-9]/.test(character):token!==character)return false;
  }
  return value.length===mask.length;
}
function reading(row,key,read) {
  const value=read(row,key);
  // Accept convenient plain strings; null/undefined means missing field, not a verified blank.
  if (value==null) return {reason:'Field “'+key+'” is not available.',value:''};
  if (typeof value==='object') return {...value,value:canonical(value.value)};
  return {value:canonical(value)};
}
function conditionMatch(condition,row,read) {
  const result=reading(row,condition.field,read);
  if (result.pending || result.reason) return {unknown:result};
  const value=result.value;
  if(condition.operator==='hasValue')return {match:Boolean(value)};
  if(condition.operator==='blank')return {match:!value};
  if(!value)return {unknown:{reason:'Condition field “'+condition.field+'” is blank.'}};
  const included=condition.operator==='mask'?condition.values.some(mask=>matchesMask(value,mask)):condition.values.includes(value);
  return {match:condition.operator==='notIn'?!included:included};
}
function applicable(when,row,read) {
  const results=(when?.conditions??[]).map(c=>conditionMatch(c,row,read));
  if(!results.length)return {match:true};
  const any=when.mode==='any';
  if(results.some(result=>result.match===(any?true:false)))return {match:any};
  const unknown=results.filter(result=>result.unknown);
  if(unknown.length) return {unknown:unknown.find(x=>!x.unknown.pending)?.unknown??unknown[0].unknown};
  return {match:!any};
}
const unavailable = result => {
  const reason=result.reason||'A required mapped field was not read.';
  return result.pending?{pending:true,notEvaluated:true,reason}:{issue:'Not checked. '+reason,reason,blocking:true,notEvaluated:true};
};
const failure=(issue,observed,expected)=>({issue,observed,expected,blocking:true});
function assertValue(check,row,read) {
  const actual=reading(row,check.field,read);
  if(actual.pending||actual.reason)return unavailable(actual);
  const value=actual.value, rule=check.advanced.then;
  if(!value)return failure('A value is required for this rule.',value,'A non-empty value');
  if(['equalsField','notContainsField'].includes(rule.operator)) {
    const reference=reading(row,rule.field,read);
    if(reference.pending||reference.reason)return unavailable(reference);
    if(!reference.value)return unavailable({reason:'Related field “'+rule.field+'” is blank.'});
    const bad=rule.operator==='equalsField'?value!==reference.value:value.includes(reference.value);
    return bad?failure(rule.operator==='equalsField'?'Value differs from the related field.':'Value contains the reference from the related field.',
      value,rule.operator==='equalsField'?reference.value:'Does not contain '+reference.value):null;
  }
  if(rule.operator==='required')return null;
  if(rule.operator==='range') {
    const pass=/^\d{1,15}$/.test(value)&&(rule.digits==null||value.length===rule.digits)&&Number(value)>=rule.min&&Number(value)<=rule.max;
    return pass?null:failure('Value is outside the configured numeric range or digit count.',value,
      (rule.digits?rule.digits+' digits, ':'')+rule.min+'–'+rule.max);
  }
  if(rule.operator==='mask')return rule.values.some(mask=>matchesMask(value,mask))?null:failure('Value does not match an allowed format.',value,rule.values.join(' or '));
  const listed=rule.values.includes(value);
  return (rule.operator==='in'?listed:!listed)?null:failure('Value does not satisfy the configured conditional list.',value,
    (rule.operator==='notIn'?'Except ':'')+rule.values.join(', '));
}
function matchKey(value,config,side) {
  if (!value) return null;
  if(config.mode==='whole')return JSON.stringify([value]);
  const parts=value.split(config.delimiter);
  const chosen=config[side].map(index=>parts[index-1]?.trim());
  return chosen.every(Boolean)?JSON.stringify(chosen):null;
}
export function buildAdvancedFieldContext(check, rows, read, {fullScope=true}={}) {
  if(check.kind!=='linkedDrawing')return null;
  const config=check.advanced,index=new Map(),unknown=new Set(),pending=new Set(),uncertainKeys=new Map();
  const recordUnknown=(row,result,key=null)=>{
    const group=key===null?{unknown,pending}:(uncertainKeys.get(key)??{unknown:new Set(),pending:new Set()});
    (result.pending?group.pending:group.unknown).add(row);
    if(key!==null)uncertainKeys.set(key,group);
  };
  for(const row of rows) {
    const applies=applicable(config.targetWhen,row,read);
    if(applies.match===false)continue;
    const actual=reading(row,config.targetField,read);
    if(actual.reason||actual.pending){recordUnknown(row,actual);continue}
    const key=matchKey(actual.value,config.match,'target');
    if(key===null){recordUnknown(row,applies.unknown??{});continue}
    // An unread target condition can only affect matching keys, if the
    // association key itself was safely read.
    if(applies.unknown){recordUnknown(row,applies.unknown,key);continue}
    const group=index.get(key)??{count:0,first:null};group.count++;group.first??=row;index.set(key,group);
  }
  return {index,unknown,pending,uncertainKeys,fullScope};
}
export function evaluateAdvancedFieldCheck(check,row,read,context) {
  const applies=applicable(check.advanced.when,row,read);
  if(applies.unknown)return unavailable(applies.unknown);
  if(!applies.match)return {notApplicable:true,reason:"The configured conditions do not apply."};
  if(check.kind!=='linkedDrawing')return assertValue(check,row,read);
  const actual=reading(row,check.field,read);
  if(actual.pending||actual.reason)return unavailable(actual);
  const key=matchKey(actual.value,check.advanced.match,'source');
  if(key===null)return failure('The association key is blank or lacks the selected segments.',actual.value,'A complete association key');
  if(!context||!context.fullScope)return unavailable({pending:true,reason:'Association checks require the complete drawing set.'});
  const candidates=context.index.get(key)??{count:0,first:null};
  const ownApplies=applicable(check.advanced.targetWhen,row,read);
  const ownTarget=reading(row,check.advanced.targetField,read);
  const includesSelf=ownApplies.match===true&&!ownTarget.pending&&!ownTarget.reason&&matchKey(ownTarget.value,check.advanced.match,'target')===key;
  const count=candidates.count-(includesSelf?1:0);
  const label=JSON.parse(key).join(' / ');
  if(count>1)return failure('Multiple associated drawings match; the link is ambiguous.',actual.value,'Exactly one associated drawing for '+label);
  const scoped=context.uncertainKeys.get(key);
  const others=set=>set?set.size-(set.has(row)?1:0):0;
  if(others(context.pending)+others(scoped?.pending)>0)return unavailable({pending:true,reason:'Waiting for potential associated drawing fields.'});
  if(others(context.unknown)+others(scoped?.unknown)>0)return unavailable({reason:'Some potential associated drawings have unread or invalid fields. Verify the drawing set before checking this association.'});
  return count===1?null:failure('No associated drawing matches the configured key.',actual.value,'One associated drawing for '+label);
}

export function advancedFieldSummary(check) {
  const config=check.advanced;
  const label=field=>field?.startsWith('custom:')?field.slice(7):({number:'Drawing number',title:'Drawing title',revision:'Revision',status:'Status'})[field]??field;
  const conditionText=group=>(group?.conditions??[]).map(c=>label(c.field)+' '+({
    in:'is '+(c.values??[]).join(' / '),notIn:'is not '+(c.values??[]).join(' / '),mask:'matches '+(c.values??[]).join(' / '),hasValue:'has a value',blank:'is blank',
  })[c.operator]).join(group?.mode==='any'?' OR ':' AND ');
  const prefix=conditionText(config.when);
  const when=prefix?'When '+prefix+' → ':'';
  if(check.kind==='linkedDrawing'){
    const comparison=config.match.mode==='segments'?'segments '+config.match.source.join(', ')+' ↔ '+config.match.target.join(', ')+' (separator '+config.match.delimiter+')':'whole value';
    const target=conditionText(config.targetWhen);
    return when+'Match exactly one other drawing: '+label(config.targetField)+' · '+comparison+(target?' · where '+target:'');
  }
  if(check.kind==='notContainsField')return when+'Does not contain '+label(config.then.field);
  const rule=config.then;
  const requirement=({
    in:'One of '+(rule.values??[]).join(', '),notIn:'Except '+(rule.values??[]).join(', '),mask:'Matches '+(rule.values??[]).join(' or '),
    range:'Range '+rule.min+'–'+rule.max+(rule.digits?' · '+rule.digits+' digits':''),required:'Has a value',equalsField:'Equals '+label(rule.field),notContainsField:'Does not contain '+label(rule.field),
  })[rule.operator];
  return when+requirement;
}
