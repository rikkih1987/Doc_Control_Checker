import { canonical } from './drawing-identity.js';

export const revisionFormats = Object.freeze({
  decimal: { label:'Pre-Final IFC', example:'0.1, 0.2, 0.10', pattern:/^0\.([1-9][0-9]*)$/u, prefix:'0.' },
  whole: { label:'Final IFC onwards', example:'1, 2, 10', pattern:/^([1-9][0-9]*)$/u, prefix:'' },
  redline: { label:'Redline', example:'RL, RL1, RL10', pattern:/^RL(?:([1-9][0-9]*))?$/u, prefix:'RL' },
});

const escapeLiteral = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const maskTokens = /#+|@+|\?+|\{N\}|\{A\}|[^#@?{}]+/g;
function customStyle(name, mask) {
  const tokens = mask.match(maskTokens) ?? [];
  const groups = tokens.filter(token => /^[#@?]|^\{/.test(token));
  let sequence;
  const pattern = new RegExp('^' + tokens.map(token => {
    if (!groups.includes(token)) return escapeLiteral(token);
    const body = token === '{N}' ? '[1-9][0-9]*' : token === '{A}' ? '[A-Z]+' :
      (token[0] === '#' ? '[0-9]' : token[0] === '@' ? '[A-Z]' : '[A-Z0-9]') + '{' + token.length + '}';
    if (groups.length === 1 && !token.startsWith('?')) {
      sequence = { token, prefix:mask.slice(0,mask.indexOf(token)), suffix:mask.slice(mask.indexOf(token)+token.length) };
      return '(' + body + ')';
    }
    return body;
  }).join('') + '$', 'u');
  return { label:name, example:mask, pattern, sequence };
}

export function configuredRevisionFormats(config) {
  return {...revisionFormats, ...Object.fromEntries(Object.entries(config?.customFormats ?? {}).map(([id,{name,mask}])=>[id,customStyle(name,mask)]))};
}
function parseCustomFormats(raw) {
  const entries = Object.entries(raw ?? {});
  if (entries.length > 50) throw new Error('Add up to 50 custom revision formats.');
  return Object.fromEntries(entries.map(([id, value]) => {
    const name = String(value?.name ?? '').trim(), mask = canonical(value?.mask);
    if (!/^custom-[1-9][0-9]{0,3}$/.test(id) || !name || name.length > 80 ||
        !mask || mask.length > 60 || !/^(?:[A-Z0-9#@?._ /-]|\{[NA]\})+$/.test(mask))
      throw new Error('Give each revision format a name and valid mask (e.g. P##, @, P{N}).');
    return [id,{name,mask}];
  }));
}
export function parseRevisionFormat(config, isField) {
  const customFormats = parseCustomFormats(config?.customFormats);
  const formats = {...revisionFormats,...customFormats};
  const custom = Object.keys(customFormats).length ? {customFormats} : {};
  if (config?.mode === 'fixed') {
    if (!Object.hasOwn(formats, config.format)) throw new Error('Choose the revision format.');
    return { mode:'fixed', format:config.format, ...custom };
  }
  if (config?.mode !== 'field' || !isField(config.source) || config.source === 'revision') {
    throw new Error('Choose a mapped milestone or issue-status field for the revision rule.');
  }
  const used = new Set();
  const stages = Object.fromEntries(Object.keys(formats).map(format => {
    const raw = config.stages?.[format];
    const codes = [...new Set((Array.isArray(raw) ? raw : []).map(canonical).filter(Boolean))];
    if (codes.length > 100 || codes.some(code => code.length > 120)) {
      throw new Error('Use up to 100 stage values per format, at most 120 characters each.');
    }
    for (const code of codes) {
      if (used.has(code)) throw new Error(`“${code}” selects more than one revision format. Use it only once.`);
      used.add(code);
    }
    return [format, codes];
  }));
  if (!used.size) throw new Error('Enter at least one milestone or issue-status value.');
  return { mode:'field', source:config.source, stages, ...custom };
}

function selectedFormat(config, stageValue) {
  return config.mode === 'fixed' ? config.format : Object.keys(configuredRevisionFormats(config)).find(key => config.stages[key]?.includes(canonical(stageValue)));
}
export function revisionFormatResult(config, value, stageValue) {
  const stage = canonical(stageValue);
  const observed = canonical(value);
  const format = selectedFormat(config, stage);
  if (!format) return {
    issue:stage ? `No revision format is configured for stage “${stage}”.` :
      'The mapped milestone or issue-status value is blank or was not read.',
    expected:'A mapped stage value with a configured revision format',
  };
  const { pattern, label, example } = configuredRevisionFormats(config)[format];
  return { issue:pattern.test(observed) ? '' : `Expected the ${label} revision format (e.g. ${example}).`,
    expected:`${label}: ${example}` };
}

function alphabetOrdinal(value) {
  return [...value].reduce((n,c)=>n*26n+BigInt(c.charCodeAt(0)-64),0n);
}
function alphabetValue(n) {
  let result='';
  while (n>0n) { n--; result=String.fromCharCode(65+Number(n%26n))+result; n/=26n; }
  return result;
}
function revisionOrdinal(value, formats) {
  const text = canonical(value);
  for (const [series, {pattern,prefix,sequence}] of Object.entries(formats)) {
    const match = text.match(pattern);
    if (!match) continue;
    if (Object.hasOwn(revisionFormats,series)) return { text, series, index:BigInt(match[1] ?? '0'), format:n=>prefix+String(n) };
    if (!sequence) return null;
    const {token,prefix:before,suffix}=sequence;
    const alpha=token.startsWith('@')||token==='{A}';
    const index=alpha?alphabetOrdinal(match[1]):BigInt(match[1]);
    return {text,series,index,format:n=>before+(alpha?alphabetValue(n):String(n).padStart(token.startsWith('#')?token.length:0,'0'))+suffix};
  }
  return null;
}

export function revisionSequenceResult(value, previousValue, config, stageValue) {
  const formats = configuredRevisionFormats(config);
  const selected = config ? selectedFormat(config,stageValue) : null;
  if (config && !selected) return {reason:'No revision format is configured for the current stage.'};
  const candidates = selected ? {[selected]:formats[selected]} : formats;
  const current = revisionOrdinal(value,candidates);
  const previous = revisionOrdinal(previousValue,candidates);
  if (!current) return { reason:'Current revision is missing, invalid, or does not have a single ordered sequence.' };
  if (!previous) return { reason:'No supported previous revision was found in the same format.' };
  if (current.series !== previous.series) return { reason:'The revision format changed. Sequence is only checked within the same series.' };
  if (current.index <= previous.index + 1n) return {};
  const expected = previous.format(previous.index + 1n);
  return { expected, issue:`Revision jumped from ${previous.text} to ${current.text}. The next revision would be ${expected}.` };
}
