import { packageKey } from './drawing-manager-model.js';
import { action, createManagementDialog, el, field, openListDialog } from './list-dialog.js';
import { blankDrawingPackage, maxDrawingPackages, maxPackagePhrases, normalisePackagePhrase, parseDrawingPackages } from './drawing-packages.js';

function choices(options, value, onChange) {
  const select = document.createElement('select');
  select.replaceChildren(...options.map(([id, label]) => new Option(label, id)));
  select.value = value;
  select.addEventListener('change', () => onChange(select.value));
  return select;
}

export function makePackageControls({ container, addButton, getPackages, getFieldAreas, onMapArea, isBusy, onChange }) {
  function commit() {
    render();
    onChange();
  }
  function editor(index = -1, initialError = '') {
    if (isBusy() || document.getElementById('drawing-package-dialog')) return false;
    const packages = getPackages(), original = packages[index];
    if (!original && packages.length >= maxDrawingPackages) return false;
    const draft = structuredClone(original ?? blankDrawingPackage());
    const {dialog,body,footer,status,show} = createManagementDialog(
      original ? 'Edit drawing package' : 'Add drawing package',
      'Choose a package name shared by Add PDFs and Review. Manual assignment and automatic matching can be used independently.',
      'drawing-package-dialog');
    const name = el('input');
    name.type = 'text';
    name.value = draft.name;
    name.maxLength = 80;
    name.placeholder = 'e.g. Structural steel or Level 02';
    const setError = (message = '', focus) => {
      status.textContent = message;
      if (focus === name && message) name.setAttribute('aria-invalid','true');
      else name.removeAttribute('aria-invalid');
      focus?.focus();
    };
    name.addEventListener('input', () => { draft.name = name.value; setError(); });
    const mode = choices([['automatic','Automatic matching and optional manual assignment'],
      ['manual','Manual assignment only']], draft.manualOnly ? 'manual' : 'automatic', value => {
        draft.manualOnly = value === 'manual';
        automatic.hidden = draft.manualOnly;
        setError();
      });
    mode.setAttribute('aria-label','Assignment');
    const automatic = el('div');
    automatic.hidden = Boolean(draft.manualOnly);
    const phraseCount = el('span', draft.phrases.length + ' matching phrases', 'hint');
    const phrases = action('Matching phrases…', () => {
      openListDialog({
        id:'matching-phrases-dialog', title:'Matching phrases', item:'Phrase',
        description:(draft.name.trim() || 'Drawing package') + ' · Phrases group drawings only. They do not raise drawing check issues.',
        initial:draft.phrases, key:normalisePackagePhrase, limit:maxPackagePhrases,
        validate:value => value.length > 160 || !normalisePackagePhrase(value) ? 'Use a phrase of 1–160 characters containing text or numbers.' : '',
        saveLabel:'Save phrases',
        onSave(rows) {
          if (isBusy()) return false;
          draft.phrases = rows;
          phraseCount.textContent = rows.length + ' matching phrases';
          setError();
        },
      });
    });
    const phrasePanel = el('div', '', 'management-summary');
    phrasePanel.append(phraseCount,phrases);
    const settings = el('div', '', 'package-settings');
    const areaHint = el('p','','hint');
    const editArea = action('Map or redraw package area…', map);
    const fieldAreas = getFieldAreas?.() ?? [];
    const scopes = [['page', 'Whole page'], ['titleBlock', 'Mapped title block area'],
      ...fieldAreas.map(([id,label]) => [id,'Field: ' + label])];
    if (draft.area?.startsWith('field:') && !scopes.some(([id]) => id === draft.area))
      scopes.push([draft.area, 'Selected field (not mapped in available layouts)']);
    scopes.push(['custom','Draw a package area…']);
    const scope = choices(scopes, draft.area, value => {
      if (value === 'custom' && !draft.regions?.length) {
        scope.value = draft.area;
        map();
      } else { draft.area = value; redrawArea(); setError(); }
    });
    scope.setAttribute('aria-label','Look in');
    function redrawArea() {
      scope.value = draft.area;
      const mapped = draft.regions?.map(region => region.layout).join(', ');
      scope.querySelector('option[value=custom]').textContent = mapped ? 'Drawn package area' : 'Draw a package area…';
      editArea.hidden = draft.area !== 'custom';
      areaHint.textContent = draft.area === 'custom' ? mapped ? 'Mapped on: ' + mapped + '. Other layouts are skipped.' : 'No area mapped yet.' :
        draft.area?.startsWith('field:') ? 'Uses the mapped field on each drawing layout. Unmapped layouts are skipped.' : '';
      areaHint.hidden = !areaHint.textContent;
    }
    function map() {
      try { onMapArea(draft, () => { redrawArea(); setError(); }, () => dialog.open && getPackages() === packages); }
      catch (error) { setError(error.message,scope); }
    }
    settings.append(
      field('Match', choices([['any','Any of the phrases'],['all','All of the phrases']], draft.match, value => { draft.match = value; })),
      field('Read from', choices([['auto','Auto: PDF text, then OCR'],['text','PDF text only'],['ocr','OCR only']], draft.source, value => { draft.source = value; })),
      field('Look in',scope),areaHint,editArea,
    );
    redrawArea();
    automatic.append(phrasePanel,settings);
    body.append(field('Package name (required)',name),field('Assignment',mode),automatic);
    function close() { dialog.close(); }
    dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
    function save() {
      if (isBusy() || getPackages() !== packages) return setError('The active project changed. Close this dialog and reopen it.');
      try {
        const [validated] = parseDrawingPackages([draft]);
        if (packages.some((pkg,i) => i !== index && packageKey(String(pkg.name ?? '')) === packageKey(validated.name)))
          throw new Error('This package name already exists. Give each package a different name.');
        if (original) packages[index] = validated; else packages.push(validated);
        close();
        commit();
        container.children[original ? index : packages.length - 1]?.querySelector('button')?.focus();
      } catch (error) {
        setError(error.message, !draft.name.trim() || /already exists/.test(error.message) ? name :
          /phrase/.test(error.message) ? phrases : /area/.test(error.message) ? scope : undefined);
      }
    }
    name.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); save(); } });
    footer.append(action('Cancel',close),action('Save package',save,'primary'));
    show();
    setError(initialError,name);
    return true;
  }
  function showValidation() {
    const packages = getPackages();
    try { parseDrawingPackages(packages); return false; }
    catch (error) {
      const invalid = packages.findIndex((draft,index) => {
        try { parseDrawingPackages(packages.slice(0,index+1)); return false; } catch { return true; }
      });
      container.closest('details').open = true;
      if (invalid >= 0 && editor(invalid,error.message)) return true;
      const warning = createManagementDialog('Check drawing packages',error.message,'drawing-package-validation');
      warning.dialog.addEventListener('cancel', event => { event.preventDefault(); warning.dialog.close(); });
      warning.footer.append(action('Back to drawing packages',() => warning.dialog.close(),'primary'));
      warning.show();
      return true;
    }
  }
  function render() {
    const packages = getPackages();
    const disabled = isBusy();
    addButton.disabled = disabled || packages.length >= maxDrawingPackages;
    const rows = packages.map((pkg,index) => {
      const card = el('div','','management-summary drawing-package');
      const name = pkg.name || 'Package ' + (index+1) + ' (name required)';
      const summary = el('span', pkg.manualOnly ? 'Manual assignment only' :
        pkg.phrases.length + ' matching phrase(s) · ' + (pkg.area === 'custom' ? 'Drawn area' : pkg.area === 'titleBlock' ? 'Title block' : pkg.area?.startsWith('field:') ? 'Mapped field' : 'Whole page'), 'hint');
      const change = action('Edit package…', () => editor(index));
      change.setAttribute('aria-label','Edit drawing package ' + name);
      const remove = action('Remove package', () => { if (!isBusy()) { packages.splice(index,1); commit(); addButton.focus(); } }, 'destructive-action');
      remove.setAttribute('aria-label','Remove drawing package ' + name);
      change.disabled = remove.disabled = disabled;
      card.append(el('strong','Package: ' + name),summary,change,remove);
      return card;
    });
    container.replaceChildren(...(rows.length ? rows : [el('p','No packages configured. Drawings can still be reviewed normally.','hint')]));
  }
  addButton.addEventListener('click', () => editor());
  return {render,showValidation};
}
