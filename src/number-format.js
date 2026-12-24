const codePattern = /^[A-Z0-9]{1,100}$/;
const maskPattern = /^[A-Z0-9#@?]{1,100}$/;
const separatorPattern = /^[-_./ :+|~]{1,5}$/;
const normaliseSeparator = value => String(value ?? '').normalize('NFKC').replace(/[–—]/g, '-');
const normalise = value => normaliseSeparator(value).trim().toUpperCase();
const codes = value => [...new Set(String(value ?? '').split(',').map(normalise).filter(Boolean))];
const integer = value => /^\d+$/.test(String(value)) ? Number(value) : NaN;

function parseIntervals(raw,label,limit,required) {
  const input=String(raw ?? '').trim();
  if(!input) {
    if(required)throw new Error(label+': enter at least one number or range, e.g. 1-10, 20, 50-99.');
    return '';
  }
  const entries=input.split(',').map(item=>item.trim());
  if(entries.length>100)throw new Error(label+': enter up to 100 comma-separated numbers or ranges.');
  const unique=new Set();
  for(const entry of entries) {
    const match=entry.match(/^(\d+)\s*(?:-\s*(\d+))?$/);
    const min=integer(match?.[1]),max=integer(match?.[2]??match?.[1]);
    if(!Number.isSafeInteger(min)||!Number.isSafeInteger(max)||max<min||min<0||max>=limit)
      throw new Error(label+': each number or inclusive range must fit the maximum digit count; range end must not be below the start.');
    unique.add(min===max?String(min):min+'-'+max);
  }
  return [...unique].join(', ');
}
function inIntervals(value,text) {
  return String(text??'').split(',').some(entry=>{
    if(!entry.trim())return false;
    const [a,b]=entry.trim().split('-').map(Number);
    return value>=a&&value<=(b??a);
  });
}
function parseRule(rule, label, depth=0) {
  const value = normalise(rule?.value);
  if (rule?.kind === 'allowed' && value && codes(value).every(code => codePattern.test(code))) {
    return { kind: 'allowed', value: codes(value).join(', ') };
  }
  if (rule?.kind === 'mask' && maskPattern.test(value)) return { kind: 'mask', value };
  if (rule?.kind === 'range') {
    const digits = integer(rule.digits);
    const min = integer(rule.min);
    const max = integer(rule.max);
    if (digits >= 1 && digits <= 15 && min >= 0 && max >= min && max < 10 ** digits) {
      return { kind: 'range', digits, min, max };
    }
    throw new Error(`${label}: enter a digit count from 1 to 15 and a minimum and maximum that fit it.`);
  }
  if(rule?.kind==='ranges') {
    const minDigits=integer(rule.minDigits),maxDigits=integer(rule.maxDigits);
    if(!(minDigits>=1&&maxDigits>=minDigits&&maxDigits<=15))throw new Error(label+': enter minimum and maximum digit counts between 1 and 15.');
    const ranges=parseIntervals(rule.ranges,label+' allowed ranges',10**maxDigits,true);
    const exclude=parseIntervals(rule.exclude,label+' exclusions',10**maxDigits,false);
    return {kind:'ranges',minDigits,maxDigits,ranges,...(exclude?{exclude}:{})};
  }
  // Nesting is bounded: Alternatives may contain joined parts, which contain basic rules only.
  if(rule?.kind==='alternatives'&&depth===0) {
    if(!Array.isArray(rule.rules)||rule.rules.length<2||rule.rules.length>20)throw new Error(label+': add between 2 and 20 alternative formats.');
    return {kind:'alternatives',rules:rule.rules.map((item,index)=>parseRule(item,label+' alternative '+(index+1),1))};
  }
  if(rule?.kind==='composite'&&depth<=1) {
    if(!Array.isArray(rule.parts)||!rule.parts.length||rule.parts.length>10||rule.parts.every(part=>part?.optional===true))
      throw new Error(label+': add up to 10 joined parts, with at least one required part.');
    return {kind:'composite',parts:rule.parts.map((part,index)=>({
      optional:part?.optional===true, rule:parseRule(part?.rule,label+' part '+(index+1),2),
    }))};
  }
  throw new Error(`${label}: enter allowed codes, a mask, numeric ranges, alternative formats or joined parts.`);
}

export function numberRulePreview(rule) {
  if(!rule)return '';
  if(rule.kind==='allowed')return String(rule.value??'');
  if(rule.kind==='mask')return String(rule.value??'');
  if(rule.kind==='range')return `${rule.digits} digits: ${rule.min}–${rule.max}`;
  if(rule.kind==='ranges')return `${rule.minDigits===rule.maxDigits?rule.minDigits:rule.minDigits+'–'+rule.maxDigits} digits: ${rule.ranges}${rule.exclude?' except '+rule.exclude:''}`;
  if(rule.kind==='alternatives')return (rule.rules??[]).map(item=>'('+numberRulePreview(item)+')').join(' OR ');
  if(rule.kind==='composite')return (rule.parts??[]).map(part=>'('+numberRulePreview(part.rule)+')'+(part.optional?'?':'')).join('');
  return '';
}
export function parseNumberSegments(value) {
  if (value == null) return [];
  if (!Array.isArray(value) || value.length > 20) throw new Error('Use up to 20 drawing number segments.');
  return value.map((segment, index) => {
    const name = String(segment?.name ?? '').trim().slice(0, 60) || `Segment ${index + 1}`;
    const separator = index ? normaliseSeparator(segment?.separator) : '';
    if (index && !separatorPattern.test(separator)) throw new Error(`${name}: enter a separator of 1 to 5 characters using -, _, ., /, space, :, +, | or ~.`);
    const suffixes = codes(segment?.suffixes);
    if (suffixes.length > 50 || suffixes.some(suffix => !codePattern.test(suffix))) {
      throw new Error(`${name}: enter up to 50 comma-separated suffixes using letters and digits.`);
    }
    const conditions = segment?.conditions ?? [];
    if (!Array.isArray(conditions) || conditions.length > 50) throw new Error(`${name}: use up to 50 conditional rules.`);
    const legacy=conditions.filter(condition=>!Array.isArray(condition?.when));
    const source=legacy.length?integer(legacy[0]?.source):null;
    const matched = new Set();
    return {
      name, separator, rule: parseRule(segment?.rule, name),
      ...(suffixes.length ? { suffixes: suffixes.join(', ') } : {}),
      conditions: conditions.map(condition => {
        if(Array.isArray(condition?.when)) {
          if(!['all','any'].includes(condition.mode)||!condition.when.length||condition.when.length>20)
            throw new Error(name+': choose All or Any and add between 1 and 20 earlier-segment conditions.');
          return {mode:condition.mode,when:condition.when.map(clause=>{
            const source=integer(clause?.source),values=codes(clause?.values);
            if(!(source>=0&&source<index)||!values.length||values.some(code=>!codePattern.test(code)))
              throw new Error(name+': choose an earlier segment and enter valid codes in each condition.');
            return {source,values:values.join(', ')};
          }),rule:parseRule(condition.rule,name+' conditional rule')};
        }
        const values = codes(condition?.values);
        if (source !== integer(condition?.source) || !(source >= 0 && source < index)) {
          throw new Error(`${name}: choose the same earlier segment for all legacy conditional rules, or switch to All/Any conditions.`);
        }
        if (!values.length || values.some(code => !codePattern.test(code) || matched.has(code))) {
          throw new Error(`${name}: enter distinct codes for each conditional rule.`);
        }
        values.forEach(code => matched.add(code));
        return { source, values: values.join(', '), rule: parseRule(condition.rule, `${name} when the earlier segment is ${values.join(', ')}`) };
      }),
    };
  });
}

function expectedValue(value, rule) {
  if (rule.kind === 'allowed') return codes(rule.value).includes(value) ? '' : `must be one of ${rule.value}`;
  if (rule.kind === 'range') {
    return /^\d+$/.test(value) && value.length === rule.digits && Number(value) >= rule.min && Number(value) <= rule.max ?
      '' : `must be ${rule.digits} digits between ${rule.min} and ${rule.max}`;
  }
  if(rule.kind==='ranges')return /^\d+$/.test(value)&&value.length>=rule.minDigits&&value.length<=rule.maxDigits&&
    inIntervals(Number(value),rule.ranges)&&!inIntervals(Number(value),rule.exclude)?'':'must match '+numberRulePreview(rule);
  if(rule.kind==='alternatives')return rule.rules.some(candidate=>!expectedValue(value,candidate))?'':'must match one format: '+numberRulePreview(rule);
  if(rule.kind==='composite') {
    // Keep the possible end positions after each part rather than backtracking recursively.
    // No separator is consumed; every character must belong to an approved part.
    if(value.length>1000)return 'exceeds the supported joined-part length';
    let positions=new Set([0]);
    for(const part of rule.parts) {
      const next=new Set(part.optional?positions:[]);
      const limit=part.rule.kind==='mask'?part.rule.value.length:part.rule.kind==='range'?part.rule.digits:
        part.rule.kind==='ranges'?part.rule.maxDigits:Math.max(...codes(part.rule.value).map(code=>code.length));
      for(const start of positions)for(let end=start+1;end<=Math.min(value.length,start+limit);end++)
        if(!expectedValue(value.slice(start,end),part.rule))next.add(end);
      positions=next;
      if(!positions.size)break;
    }
    return positions.has(value.length)?'':'must match joined parts '+numberRulePreview(rule);
  }
  const matches = value.length === rule.value.length && [...rule.value].every((token, index) => {
    const char = value[index];
    return token === '#' ? /[0-9]/.test(char) : token === '@' ? /[A-Z]/.test(char) : token === '?' || token === char;
  });
  return matches ? '' : `must match ${rule.value}`;
}

// An exact valid core wins; otherwise prefer the longest approved suffix that leaves a valid core.
function readCore(part, rule, suffixes) {
  const problem = expectedValue(part, rule);
  if (!problem || !suffixes) return { core: part, problem };
  const allowed = codes(suffixes).sort((a, b) => b.length - a.length);
  const tails = allowed.filter(suffix => part.length > suffix.length && part.endsWith(suffix));
  for (const suffix of tails) {
    const core = part.slice(0, -suffix.length);
    if (!expectedValue(core, rule)) return { core, problem: '' };
  }
  const lengths = rule.kind === 'range' ? [rule.digits] : rule.kind === 'mask' ? [rule.value.length] :
    rule.kind==='allowed'?codes(rule.value).map(code => code.length).sort((a, b) => b - a):
    rule.kind==='ranges'?Array.from({length:rule.maxDigits-rule.minDigits+1},(_,i)=>rule.maxDigits-i):[];
  for (const length of lengths) {
    if (length >= part.length) continue;
    const core = part.slice(0, length);
    const suffix = part.slice(length);
    if (!expectedValue(core, rule)) {
      return { core: part, problem: `has suffix “${suffix}”; allowed suffixes: ${allowed.join(', ')}` };
    }
  }
  if (tails.length) {
    const suffix = tails[0];
    const core = part.slice(0, -suffix.length);
    return { core, problem: `has base value “${core}”, which ${expectedValue(core, rule)}` };
  }
  return { core: part, problem };
}

export function numberSegmentIssue(value, segments) {
  let remaining = normalise(value);
  const cores = [];
  for (const { name, separator, rule, conditions, suffixes } of segments ?? []) {
    if (!remaining.startsWith(separator)) {
      return `Expected separator “${separator.replace(/ /g, '␠')}” before ${name}.`;
    }
    remaining = remaining.slice(separator.length);
    const part = remaining.match(/^[A-Z0-9]+/)?.[0];
    if (!part) return `${name} is missing or contains an invalid character.`;
    remaining = remaining.slice(part.length);
    const matches=(conditions??[]).filter(condition=>{
      const match=({source,values})=>codes(values).includes(cores[source]);
      return condition.when?(condition.mode==='all'?condition.when.every(match):condition.when.some(match)):match(condition);
    });
    if(new Set(matches.map(item=>JSON.stringify(item.rule))).size>1)
      return `${name}: conflicting conditional rules apply. Refine the conditions so they cannot select different rules for the same drawing.`;
    const condition=matches[0];
    const { core, problem } = readCore(part, condition?.rule ?? rule, suffixes);
    if (problem) {
      const context=condition?.when?' when '+condition.when.map(({source})=>segments[source].name+' is “'+cores[source]+'”').join(condition.mode==='all'?' AND ':' OR '):
        condition ? ` when ${segments[condition.source].name} is “${cores[condition.source]}”` : '';
      return `${name} “${part}” ${problem}${context}.`;
    }
    cores.push(core);
  }
  return segments?.length && remaining ? 'The drawing number has extra characters after the final segment.' : '';
}
