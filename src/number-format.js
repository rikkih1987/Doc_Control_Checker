const codePattern = /^[A-Z0-9]{1,100}$/;
const maskPattern = /^[A-Z0-9#@?]{1,100}$/;
const separatorPattern = /^[-_./ :+|~]{1,5}$/;
const normaliseSeparator = value => String(value ?? '').normalize('NFKC').replace(/[–—]/g, '-');
const normalise = value => normaliseSeparator(value).trim().toUpperCase();
const codes = value => [...new Set(String(value ?? '').split(',').map(normalise).filter(Boolean))];
const integer = value => /^\d+$/.test(String(value)) ? Number(value) : NaN;

function parseRule(rule, label) {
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
  throw new Error(`${label}: enter allowed codes or a mask using letters, digits, #, @ or ?.`);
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
    // Single-source conditions make it impossible for two different earlier fields to override each other.
    const source = conditions.length ? integer(conditions[0]?.source) : null;
    const matched = new Set();
    return {
      name, separator, rule: parseRule(segment?.rule, name),
      ...(suffixes.length ? { suffixes: suffixes.join(', ') } : {}),
      conditions: conditions.map(condition => {
        const values = codes(condition?.values);
        if (source !== integer(condition?.source) || !(source >= 0 && source < index)) {
          throw new Error(`${name}: choose the same earlier segment for all conditional rules.`);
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
  // For a known fixed-length/core code followed by an unknown suffix, say why it failed.
  const lengths = rule.kind === 'range' ? [rule.digits] : rule.kind === 'mask' ? [rule.value.length] :
    codes(rule.value).map(code => code.length).sort((a, b) => b - a);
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
    const condition = conditions.find(({ source, values }) => codes(values).includes(cores[source]));
    const { core, problem } = readCore(part, condition?.rule ?? rule, suffixes);
    if (problem) {
      const context = condition ? ` when ${segments[condition.source].name} is “${cores[condition.source]}”` : '';
      return `${name} “${part}” ${problem}${context}.`;
    }
    cores.push(core);
  }
  return segments?.length && remaining ? 'The drawing number has extra characters after the final segment.' : '';
}
