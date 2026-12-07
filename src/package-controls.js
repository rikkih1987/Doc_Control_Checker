import { openListDialog } from './list-dialog.js';
import { blankDrawingPackage, maxDrawingPackages, maxPackagePhrases, normalisePackagePhrase } from './drawing-packages.js';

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

export function makePackageControls({ container, addButton, getPackages, getFieldAreas, onMapArea, isBusy, onChange }) {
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
      const phrasePanel = el('div', '', 'management-summary');
      const phraseCount = el('span', `${pkg.phrases.length} matching phrases`, 'hint');
      const phrases = el('button', 'Matching phrases');
      phrases.type = 'button';
      phrases.disabled = disabled;
      phrases.setAttribute('aria-label', `Matching phrases for ${pkg.name || 'package ' + (index + 1)}`);
      name.addEventListener('input', () => phrases.setAttribute('aria-label', `Matching phrases for ${pkg.name || 'package ' + (index + 1)}`));
      phrases.addEventListener('click', () => {
        if (isBusy()) return;
        openListDialog({
          id:'matching-phrases-dialog', title:'Matching phrases', item:'Phrase',
          description:`${pkg.name || 'Drawing package'} · Phrases group drawings only. They do not raise drawing check issues.`,
          initial:pkg.phrases, key:normalisePackagePhrase, limit:maxPackagePhrases,
          validate:value => value.length > 160 || !normalisePackagePhrase(value) ? 'Use a phrase of 1–160 characters containing text or numbers.' : '',
          saveLabel:'Save phrases',
          onSave(rows) {
            if (isBusy()) return false;
            pkg.phrases = rows;
            phraseCount.textContent = `${rows.length} matching phrases`;
            onChange();
          },
        });
      });
      phrasePanel.append(phraseCount,phrases);
      const change = key => value => {
        pkg[key] = value;
        onChange();
      };
      const settings = el('div', '', 'package-settings');
      const fieldAreas = getFieldAreas?.() ?? [];
      const scopes = [['page', 'Whole page'], ['titleBlock', 'Mapped title block area'],
        ...fieldAreas.map(([id, label]) => [id, `Field: ${label}`])];
      if (pkg.area?.startsWith('field:') && !scopes.some(([id]) => id === pkg.area))
        scopes.push([pkg.area, 'Selected field (not mapped in available layouts)']);
      scopes.push(['custom', pkg.regions?.length ? 'Drawn package area' : 'Draw a package area…']);
      const scope = choices(scopes, pkg.area, value => {
        if (isBusy()) return;
        if (value === 'custom' && !pkg.regions?.length) {
          scope.value = pkg.area;
          onMapArea(pkg, () => { render(); onChange(); });
        } else { pkg.area = value; render(); onChange(); container.children[index]?.querySelector('select[aria-label="Look in"]')?.focus(); }
      }, disabled);
      scope.setAttribute('aria-label', 'Look in');
      settings.append(
        labelled('Match', choices([['any', 'Any of the phrases'], ['all', 'All of the phrases']], pkg.match, change('match'), disabled)),
        labelled('Read from', choices([['auto', 'Auto: PDF text, then OCR'], ['text', 'PDF text only'], ['ocr', 'OCR only']], pkg.source, change('source'), disabled)),
        labelled('Look in', scope),
      );
      if (pkg.area === 'custom') {
        const mapped = pkg.regions?.map(region => region.layout).join(', ');
        const editArea = el('button', 'Map or redraw package area…');
        editArea.type = 'button'; editArea.disabled = disabled;
        editArea.addEventListener('click', () => { if (!isBusy()) onMapArea(pkg, () => { render(); onChange(); }); });
        const areaSettings = el('div', '', 'management-summary');
        areaSettings.append(el('span', mapped ? `Mapped on: ${mapped}. Other layouts are skipped.` : 'No area mapped yet.', 'hint'), editArea);
        settings.append(areaSettings);
      } else if (pkg.area?.startsWith('field:'))
        settings.append(el('p', 'Uses the selected field’s mapped area on each drawing’s layout. Unmapped layouts are skipped.', 'hint'));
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
      card.append(legend, labelled('Package name', name), phrasePanel, settings, actions);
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
