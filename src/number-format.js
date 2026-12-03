const codePattern = /^[A-Z0-9]{1,100}$/;
const maskPattern = /^[A-Z0-9#@?]{1,100}$/;
const separatorPattern = /^[-_./]{1,5}$/;
const normalise = value => String(value ?? '').normalize('NFKC').trim().replace(/[–—]/g, '-').toUpperCase();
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
    const separator = index ? normalise(segment?.separator) : '';
    if (index && !separatorPattern.test(separator)) throw new Error(`${name}: enter a separator using -, _, . or /.`);
    const conditions = segment?.conditions ?? [];
    if (!Array.isArray(conditions) || conditions.length > 50) throw new Error(`${name}: use up to 50 conditional rules.`);
    // Single-source conditions make it impossible for two different earlier fields to override each other.
    const source = conditions.length ? integer(conditions[0]?.source) : null;
    const matched = new Set();
    return {
      name, separator, rule: parseRule(segment?.rule, name),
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

export function numberSegmentIssue(value, segments) {
  let remaining = normalise(value);
  const parts = [];
  for (const { name, separator, rule, conditions } of segments ?? []) {
    if (!remaining.startsWith(separator)) return `Expected separator “${separator}” before ${name}.`;
    remaining = remaining.slice(separator.length);
    const part = remaining.match(/^[A-Z0-9]+/)?.[0];
    if (!part) return `${name} is missing or contains an invalid character.`;
    remaining = remaining.slice(part.length);
    const condition = conditions.find(({ source, values }) => codes(values).includes(parts[source]));
    const problem = expectedValue(part, condition?.rule ?? rule);
    if (problem) {
      const context = condition ? ` when ${segments[condition.source].name} is “${parts[condition.source]}”` : '';
      return `${name} “${part}” ${problem}${context}.`;
    }
    parts.push(part);
  }
  return segments?.length && remaining ? 'The drawing number has an unexpected suffix.' : '';
}
