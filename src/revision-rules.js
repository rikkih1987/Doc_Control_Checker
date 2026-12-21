import { canonical } from './drawing-identity.js';

export const revisionFormats = Object.freeze({
  decimal: { label:'Pre-Final IFC', example:'0.1, 0.2, 0.10', pattern:/^0\.([1-9][0-9]*)$/u, prefix:'0.' },
  whole: { label:'Final IFC onwards', example:'1, 2, 10', pattern:/^([1-9][0-9]*)$/u, prefix:'' },
  redline: { label:'Redline', example:'RL, RL1, RL10', pattern:/^RL(?:([1-9][0-9]*))?$/u, prefix:'RL' },
});

export function parseRevisionFormat(config, isField) {
  if (config?.mode === 'fixed') {
    if (!Object.hasOwn(revisionFormats, config.format)) throw new Error('Choose the revision format.');
    return { mode:'fixed', format:config.format };
  }
  if (config?.mode !== 'field' || !isField(config.source) || config.source === 'revision') {
    throw new Error('Choose a mapped milestone or issue-status field for the revision rule.');
  }
  const used = new Set();
  const stages = Object.fromEntries(Object.keys(revisionFormats).map(format => {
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
  return { mode:'field', source:config.source, stages };
}

export function revisionFormatResult(config, value, stageValue) {
  const stage = canonical(stageValue);
  const observed = canonical(value);
  const format = config.mode === 'fixed' ? config.format :
    Object.keys(revisionFormats).find(key => config.stages[key].includes(stage));
  if (!format) return {
    issue:stage ? `No revision format is configured for stage “${stage}”.` :
      'The mapped milestone or issue-status value is blank or was not read.',
    expected:'A mapped stage value with a configured revision format',
  };
  const { pattern, label, example } = revisionFormats[format];
  return { issue:pattern.test(observed) ? '' : `Expected the ${label} revision format (e.g. ${example}).`,
    expected:`${label}: ${example}` };
}

function revisionOrdinal(value) {
  const text = canonical(value);
  for (const [series, {pattern,prefix}] of Object.entries(revisionFormats)) {
    const match = text.match(pattern);
    if (match) return { text, series, index:BigInt(match[1] ?? '0'), prefix };
  }
  return null;
}

export function revisionSequenceResult(value, previousValue) {
  const current = revisionOrdinal(value);
  const previous = revisionOrdinal(previousValue);
  if (!current) return { reason:'Current revision is missing or is not in a supported format.' };
  if (!previous) return { reason:'No supported previous revision was found in the previous drawing set or mapped revision history.' };
  if (current.series !== previous.series) return { reason:'The revision format changed. Sequence is only checked within the same series.' };
  if (current.index <= previous.index + 1n) return {};
  const expected = previous.prefix + String(previous.index + 1n);
  return { expected, issue:`Revision jumped from ${previous.text} to ${current.text}. The next revision would be ${expected}.` };
}
