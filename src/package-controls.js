import { blankDrawingPackage, maxDrawingPackages } from './drawing-packages.js';

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function labelled(text, control) {
  const label = el('label', text, 'stack');
  label.append(control);
  return label;
}

function choices(options, value, onChange, disabled) {
  const select = document.createElement('select');
  select.replaceChildren(...options.map(([id, label]) => new Option(label, id)));
  select.value = value;
  select.disabled = disabled;
  select.addEventListener('change', () => onChange(select.value));
  return select;
}

export function makePackageControls({ container, addButton, getPackages, isBusy, onChange }) {
  function render() {
    const packages = getPackages();
    const disabled = isBusy();
    addButton.disabled = disabled || packages.length >= maxDrawingPackages;
    const rows = packages.map((pkg, index) => {
      const card = el('fieldset', '', 'extra-check drawing-package');
      const legend = el('legend', pkg.name ? `Package: ${pkg.name}` : `Package ${index + 1}`);
      const name = document.createElement('input');
      name.type = 'text';
      name.value = pkg.name;
      name.placeholder = 'e.g. Structural steel or Level 02';
      name.maxLength = 80;
      name.disabled = disabled;
      name.addEventListener('input', () => {
        pkg.name = name.value;
        legend.textContent = pkg.name ? `Package: ${pkg.name}` : `Package ${index + 1}`;
        onChange();
      });
      const phrases = document.createElement('textarea');
      phrases.value = pkg.phrases.join('\n');
      phrases.placeholder = 'e.g. Steelwork\nSteel frame';
      phrases.rows = 3;
      phrases.disabled = disabled;
      phrases.addEventListener('input', () => {
        pkg.phrases = phrases.value.split(/\r?\n/);
        onChange();
      });
      const change = key => value => {
        pkg[key] = value;
        onChange();
      };
      const settings = el('div', '', 'package-settings');
      settings.append(
        labelled('Match', choices([['any', 'Any of the phrases'], ['all', 'All of the phrases']], pkg.match, change('match'), disabled)),
        labelled('Read from', choices([['auto', 'Auto: PDF text, then OCR'], ['text', 'PDF text only'], ['ocr', 'OCR only']], pkg.source, change('source'), disabled)),
        labelled('Look in', choices([['page', 'Whole page'], ['titleBlock', 'Mapped title block area']], pkg.area, change('area'), disabled)),
      );
      const actions = el('div', '', 'actions');
      const remove = el('button', 'Remove package', 'destructive-action');
      remove.type = 'button';
      remove.disabled = disabled;
      remove.setAttribute('aria-label', `Remove drawing package ${index + 1}`);
      remove.addEventListener('click', () => {
        if (isBusy()) return;
        getPackages().splice(index, 1);
        render();
        addButton.focus();
        onChange();
      });
      actions.append(remove);
      card.append(legend, labelled('Package name', name), labelled('Matching phrases (one per line)', phrases), settings, actions);
      return card;
    });
    container.replaceChildren(...(rows.length ? rows : [el('p', 'No packages configured. Drawings can still be reviewed normally.', 'hint')]));
  }
  addButton.addEventListener('click', () => {
    if (isBusy() || getPackages().length >= maxDrawingPackages) return;
    getPackages().push(blankDrawingPackage());
    render();
    container.lastElementChild?.querySelector('input')?.focus();
    onChange();
  });
  return { render };
}
