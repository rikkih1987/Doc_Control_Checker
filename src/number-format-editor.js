import { numberSegmentIssue, parseNumberSegments } from './number-format.js';

const ruleKinds = [['allowed', 'Allowed codes'], ['mask', 'Letter and digit mask'], ['range', 'Number range']];
const makeRule = (kind = 'allowed') => ({ kind, value: '', digits: '', min: '', max: '' });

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

export function createNumberFormatEditor(root, masks, status, testInput, testButton, addButton) {
  let segments = [];
  const clearTest = () => { status.textContent = ''; };
  root.addEventListener('input', clearTest);

  function ruleControls(rule) {
    const panel = element('div', '', 'number-rule-inputs');
    panel.append(select('Rule', ruleKinds, rule.kind, kind => {
      Object.assign(rule, makeRule(kind));
      draw();
    }));
    if (rule.kind === 'range') {
      for (const [key, text] of [['digits', 'Digits'], ['min', 'Minimum'], ['max', 'Maximum']]) {
        panel.append(input(text, rule[key], value => { rule[key] = value; }, '', true));
      }
    } else {
      panel.append(input(rule.kind === 'allowed' ? 'Codes, separated by commas' : 'Mask', rule.value,
        value => { rule.value = value; }, rule.kind === 'allowed' ? 'A, S, M, E, FP' : '####'));
    }
    return panel;
  }

  function draw() {
    clearTest();
    masks.hidden = Boolean(segments.length);
    addButton.disabled = segments.length >= 20;
    root.replaceChildren(...segments.map((segment, index) => {
      const section = element('fieldset', '', 'number-segment');
      const remove = button(`Remove segment ${index + 1}`, () => {
        segments.splice(index, 1);
        for (const remaining of segments) {
          remaining.conditions = remaining.conditions.filter(item => item.source !== index);
          for (const item of remaining.conditions) if (item.source > index) item.source--;
        }
        draw();
      }, 'destructive-action');
      section.append(element('legend', `Segment ${index + 1}`), input('Segment name', segment.name, name => { segment.name = name; }),
        remove);
      if (index) section.append(input('Separator before this segment', segment.separator, value => { segment.separator = value; }, '-'));
      section.append(element('p', 'Default rule', 'hint'), ruleControls(segment.rule));
      if (!index) return section;
      if (segment.conditions.length) {
        section.append(select('Apply conditions based on',
          segments.slice(0, index).map((_, previous) => [String(previous), `Segment ${previous + 1}`]),
          String(segment.conditions[0].source),
          value => { for (const condition of segment.conditions) condition.source = Number(value); }));
      }
      for (const [i, condition] of segment.conditions.entries()) {
        const card = element('fieldset');
        card.append(element('legend', `Conditional rule ${i + 1}`),
          input('When that segment is one of these codes', condition.values, value => { condition.values = value; }, 'A, S'),
          ruleControls(condition.rule),
          button(`Remove conditional rule ${i + 1}`, () => { segment.conditions.splice(i, 1); draw(); }, 'destructive-action'));
        section.append(card);
      }
      const add = button('Add conditional rule', () => {
        segment.conditions.push({ source: segment.conditions[0]?.source ?? index - 1, values: '', rule: makeRule('range') });
        draw();
        root.children[index].querySelector('fieldset:last-of-type input')?.focus();
      });
      add.disabled = segment.conditions.length >= 50;
      section.append(add);
      return section;
    }));
  }

  addButton.addEventListener('click', () => {
    segments.push({ name: '', separator: '-', rule: makeRule(), conditions: [] });
    draw();
    root.lastElementChild?.querySelector('input').focus();
  });
  testButton.addEventListener('click', () => {
    try {
      if (!segments.length) throw new Error('Add a segment to test a segmented drawing number.');
      if (!testInput.value.trim()) throw new Error('Enter a drawing number to test.');
      status.textContent = numberSegmentIssue(testInput.value, parseNumberSegments(segments)) || 'Passes the segment rules.';
    } catch (error) { status.textContent = error.message; }
  });
  testInput.addEventListener('input', clearTest);
  testInput.addEventListener('keydown', event => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    testButton.click();
  });
  return {
    reset(value) { segments = structuredClone(value ?? []); testInput.value = ''; draw(); },
    read() { return segments; },
  };
}
