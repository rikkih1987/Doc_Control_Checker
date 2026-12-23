import { action, createManagementDialog, el, field, group } from './list-dialog.js';
import { filterDrawingManagerRows, packageKey } from './drawing-manager-model.js';

const pageSize = 50;
const states = ['Awaiting extraction','Extracted','Reconnect PDF','Skipped at intake','Extraction skipped','Excluded','Filename issue'];
const option = (select, values) => {
  const before = select.value;
  select.replaceChildren(...values.map(([value,label]) => new Option(label,value)));
  if (values.some(([value]) => value === before)) select.value = before;
};
const labelled = (node, text) => { node.setAttribute('aria-label',text); return node; };

export function openDrawingManager({ pickers, feedback, read, preview, edit, remove, reset, reviewReady }) {
  const {dialog, body, footer, status, show} = createManagementDialog('Manage drawings',
    'Add PDFs, check intake progress and organise the current drawing set.', 'drawing-manager');
  const original = pickers.parentElement;
  const search = labelled(el('input'), 'Search drawings');
  search.type = 'search';
  search.placeholder = 'Filename, drawing number, package…';
  const state = labelled(el('select'), 'Drawing status');
  option(state, [['','All statuses'],...states.map(name => [name,name])]);
  const packageFilter = labelled(el('select'), 'Drawing package');
  const tools = el('div','','drawing-manager-filters');
  tools.append(field('Search drawings',search),field('Status',state),field('Package',packageFilter));
  const notice = el('p','','hint');
  const selection = new Set();
  let page = 0;
  let matching = [];
  const pick = labelled(el('input'), 'Select this page'); pick.type = 'checkbox';
  const selectMatching = action('Select all filtered', () => {
    for (const row of matching) if (row.input) selection.add(row.id);
    draw();
  });
  const clear = action('Clear selection', () => { selection.clear(); draw(); });
  const names = labelled(el('input'), 'Manual package name');
  names.placeholder = 'Pick or enter a package name';
  names.maxLength = 80;
  names.setAttribute('list','manage-drawing-package-names');
  const pickConfigured = labelled(el('select'), 'Configured package');
  pickConfigured.addEventListener('change', () => {
    if (pickConfigured.value) { names.value = pickConfigured.value; names.dispatchEvent(new Event('input')); }
  });
  const choices = el('datalist'); choices.id = 'manage-drawing-package-names';
  const addPackage = action('Assign package', () => changePackage(false));
  const removePackage = action('Remove manual package', () => changePackage(true));
  const removeSelected = action('Remove selected PDFs', async () => {
    const count = await remove(selection);
    if (count) {
      selection.clear(); draw(); status.textContent = `${count} PDF${count === 1 ? '' : 's'} removed from this drawing set.`;
    }
  },'destructive-action');
  const resetIntake = action('Reset failed intake', reset);
  const batch = el('section','','drawing-manager-batch');
  batch.setAttribute('aria-label','Bulk drawing actions');
  batch.append(group(selectMatching,clear,removeSelected),group(field('From project rules',pickConfigured),field('Manual package',names),choices,addPackage,removePackage),
    el('p','Choose a configured package or enter a drawing-set label. Manual assignments stay separate from matches found during extraction.','hint'));
  const summary = el('span','','hint');
  summary.setAttribute('aria-live','polite');
  const pageLabel = el('span','','hint');
  const prev = action('Previous', () => { page--; draw(); });
  const next = action('Next', () => { page++; draw(); });
  const pager = group(prev,pageLabel,next);
  const review = action('Review loaded drawings',reviewReady,'primary');
  review.hidden = true;
  footer.append(summary,group(pager,review,action('Done',() => dialog.close(),'primary')));

  const progress = el('progress'); progress.hidden = true;
  const activity = el('p','','hint'); activity.setAttribute('role','status');
  const stop = action('Stop scan and load PDFs found', () => feedback.stop.click());
  const stopIntake = action('', () => feedback.stopIntake.click());
  const progressRow = el('div','','drawing-manager-progress');
  progressRow.append(activity,progress,stopIntake,stop);
  const list = el('div','','drawing-manager-list');
  const checklist = feedback.checklist;
  const home = checklist ? document.createComment('Drawing progress location') : null;
  checklist?.before(home);
  body.append(pickers, progressRow, ...(checklist ? [checklist] : []), notice, tools, batch, resetIntake, list);
  function updateProgress() {
    review.hidden = !read.canReview();
    activity.textContent = /^(Choose or create a project profile|Choose a profile)/.test(feedback.status.textContent) ? '' : feedback.status.textContent;
    for (const attr of ['aria-label','max','value']) {
      const value = feedback.progress.getAttribute(attr);
      if (value == null) progress.removeAttribute(attr); else progress.setAttribute(attr,value);
    }
    progress.hidden = feedback.progress.hidden || (!read.busy() && !read.pickerPending());
    stopIntake.textContent = feedback.stopIntake.textContent;
    stopIntake.hidden = feedback.stopIntake.hidden;
    stopIntake.disabled = feedback.stopIntake.disabled;
    stop.hidden = feedback.stop.hidden; stop.disabled = feedback.stop.disabled;
  }
  const observer = new MutationObserver(updateProgress);
  observer.observe(feedback.status,{childList:true,characterData:true,subtree:true});
  observer.observe(feedback.progress,{attributes:true});
  observer.observe(feedback.stop,{attributes:true});
  observer.observe(feedback.stopIntake,{attributes:true,childList:true});
  dialog.addEventListener('cancel', event => { event.preventDefault(); dialog.close(); });
  dialog.addEventListener('close', () => { observer.disconnect(); original.append(pickers); if (home) home.replaceWith(checklist); }, {once:true});
  function changePackage(removeName) {
    try {
      const affected = edit(selection,names.value,removeName);
      draw();
      status.textContent = affected ? `Manual package ${removeName ? 'removed from' : 'assigned to'} ${affected} PDF${affected === 1 ? '' : 's'}.` :
        'No manual assignments changed. Automatic matches are unchanged.';
    } catch (error) {
      status.textContent = error.message;
      names.focus();
    }
  }
  names.addEventListener('input', () => { status.textContent = ''; setBatchControls(); });
  names.addEventListener('keydown', event => { if (event.key === 'Enter' && !addPackage.disabled) { event.preventDefault(); changePackage(false); } });
  const changeFilter = () => { page = 0; selection.clear(); status.textContent = ''; draw(); };
  search.addEventListener('input',changeFilter);
  state.addEventListener('change',changeFilter);
  packageFilter.addEventListener('change',changeFilter);
  let pageRows = [];
  pick.addEventListener('change', () => {
    for (const row of pageRows) if (row.input) {
      if (pick.checked) selection.add(row.id); else selection.delete(row.id);
    }
    draw(); pick.focus();
  });
  function setBatchControls() {
    clear.disabled = removeSelected.disabled = read.busy() || !selection.size;
    addPackage.disabled = removePackage.disabled = read.busy() || !selection.size || !names.value.trim();
  }
  function draw() {
    if (!dialog.open) return;
    const { rows, packages, configuredPackages = [], shared, reconnectOnly=false, canReset, singlePage } = read.snapshot();
    const readOnly=shared||reconnectOnly;
    const busy = read.busy();
    updateProgress();
    notice.textContent = reconnectOnly&&!shared ? 'Reconnect original PDFs only. The file contents must match the saved drawing versions. No new drawings are added and no extraction runs; use Manage drawings to add more PDFs.' : shared ? 'Select the current PDFs to reconnect their exact versions. To replace a drawing, use Upload corrected drawings from Add PDFs or Review.' :
      (singlePage ? 'One drawing per PDF is required. Multi-page PDFs are skipped.' : 'Package assignment is optional and does not affect drawing checks.');
    batch.hidden = readOnly;
    resetIntake.hidden = readOnly || !canReset;
    for (const control of pickers.querySelectorAll('button,input')) control.disabled = busy || (readOnly&&control.id==='extract-in-batches');
    for (const control of [search,state,packageFilter,names]) control.disabled = busy;
    option(packageFilter,[['','All packages'],[':none','Unpackaged'],...packages.map(name => [':'+packageKey(name),name])]);
    option(pickConfigured,[['',configuredPackages.length ? 'Choose configured package…' : 'No packages applied'], ...configuredPackages.map(name => [name,name])]);
    pickConfigured.disabled = busy || !configuredPackages.length;
    choices.replaceChildren(...packages.map(name => new Option(name,name)));
    matching = filterDrawingManagerRows(rows,search.value,state.value,packageFilter.value);
    const available = new Set(matching.filter(row => row.input).map(row => row.id));
    for (const key of selection) if (!available.has(key)) selection.delete(key);
    const pages = Math.max(1,Math.ceil(matching.length / pageSize));
    page = Math.max(0,Math.min(page,pages-1));
    pageRows = matching.slice(page*pageSize, (page+1)*pageSize);
    const selectable = pageRows.filter(row => row.input);
    const selectedOnPage = selectable.filter(row => selection.has(row.id)).length;
    pick.checked = selectedOnPage > 0 && selectedOnPage === selectable.length;
    pick.indeterminate = selectedOnPage > 0 && selectedOnPage < selectable.length;
    pick.disabled = busy || !selectable.length;
    selectMatching.disabled = busy || !available.size || selection.size === available.size;
    setBatchControls();
    summary.textContent = `${matching.length} of ${rows.length} entries · ${selection.size} selected`;
    pageLabel.textContent = `Page ${page+1} of ${pages}`;
    pager.hidden = pages <= 1;
    prev.disabled = busy || !page;
    next.disabled = busy || page + 1 >= pages;
    if (!matching.length) { list.replaceChildren(el('p',rows.length ? 'No drawings match these filters.' : 'No PDFs yet. Choose PDFs or Pick folder above.', 'hint')); return; }
    const table = el('table'), head = el('thead'), header = el('tr'), tbody = el('tbody');
    if (!readOnly) { const cell = labelled(el('th','','drawing-select-column'),'Select'); cell.append(pick); header.append(cell); }
    for (const heading of ['PDF / drawing','Status','Packages','']) header.append(el('th',heading));
    head.append(header); table.append(head,tbody);
    for (const row of pageRows) {
      const tr = el('tr');
      if (!readOnly) {
        const td = el('td');
        if (row.input) {
          const box = labelled(el('input'),`Select ${row.label}`); box.type = 'checkbox';
          box.checked = selection.has(row.id); box.disabled = busy;
          box.addEventListener('change',() => {
            if (box.checked) selection.add(row.id); else selection.delete(row.id);
            draw();
            [...list.querySelectorAll('input[data-key]')].find(item => item.dataset.key === row.id)?.focus();
          });
          box.dataset.key = row.id; td.append(box);
        }
        tr.append(td);
      }
      const file = el('td');
      file.append(el('strong',row.label));
      if (row.path && row.path !== row.label) file.append(el('div',row.path,'hint'));
      if (row.numbers.length) file.append(el('div',row.numbers.slice(0,4).join(', ') + (row.numbers.length > 4 ? '…' : ''),'hint'));
      const details = el('td');
      details.append(el('strong',row.state));
      if (row.filename) details.append(el('div',row.filename,'hint'));
      if (row.note) details.append(el('div',row.note,'hint'));
      const groups = el('td');
      if (row.manual.length) groups.append(el('div',`Manual: ${row.manual.join(', ')}`));
      if (row.auto.length) groups.append(el('div',`Automatic: ${row.auto.join(', ')}`,'hint'));
      if (row.input && !row.manual.length && !row.auto.length) groups.append(el('span','Unpackaged','hint'));
      const actions = el('td');
      if (row.input && row.state !== 'Reconnect PDF') {
        const open = labelled(action('Preview',() => { dialog.close(); preview(row.input); }),`Preview ${row.label}`);
        open.disabled = busy;
        actions.append(open);
      }
      tr.append(file,details,groups,actions);
      tbody.append(tr);
    }
    const wrap = el('div','','management-table'); wrap.append(table); list.replaceChildren(wrap);
  }
  show(); draw(); search.focus();
  return { dialog, draw };
}
