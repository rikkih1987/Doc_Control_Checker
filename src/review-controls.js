import { drawingColumnLayout, moveDrawingColumn } from './drawing-grid-columns.js';
import './review-filters.css';
import { batchReviewSnapshot, bulkReviewProblem, compareReviewText, equivalentReviewIssues, quickReviewScope, parseReviewKinds, toggleReviewKind, filterReviewIssues, isQuickReviewCandidate, qaFailureType, reviewGroups, reviewIssue, reviewPackageLabel, reviewPackageValue, reviewPageSize, reviewUnpackaged, sheetReviewMeta } from './review-workbench.js';
import { valueOf } from './checks.js';
import { addCoverageColumns } from './register-files.js';
import { download, toCsv } from './templates.js';

const defaults = Object.freeze({ query: '', state: 'attention', severity: '', revision: '', template: '', discipline: '', package: '', group: 'check' });
const reviewFilterLabels = { query: 'Search', state: 'Decision', severity: 'Severity', revision: 'Revision',
  template: 'Title block layout', discipline: 'Discipline', package: 'Drawing package', drawingStatus: 'Drawing status' };
const storageKey = 'dcw.review.preferences.v1';
const labels = { blocking: 'Blocking', warning: 'Warning', skipped: 'Skipped', open: 'Open', reject: 'Rejected', approve: 'Approved', ignore: 'Ignored', return: 'Returned for review' };

export function createReviewControls({ ui, cell, button, getResults, getCoverage, getDocuments, getBusy, getExportBusy = getBusy,
  getCurrentKey, keyFor, evidence, open, retry, save, saveBatch, startQueue, moveQueue, repaint, message,
  isRowInScope = () => true, canDecide = () => true, includePackItems = () => true, getExportInfo = () => null,
  getDrawingStatus = () => 'all', resetDrawingStatus = () => {}, getDrawingQa, getQuickDrawings, openQuickDrawing, resetQuickCheck, getIssueQueuePosition }) {
  const filters = { ...defaults };
  const filterKinds = () => parseReviewKinds(filters.severity);
  const kindLabels = {blocking:'Blocking', warning:'Warnings', skipped:'Skipped', pending:'Waiting for OCR / graphics', pass:'Passed'};
  const activeKinds = (view = mode) => filterKinds().filter(kind => view !== 'issues' || !['pending','pass'].includes(kind));
  let mode = 'issues', group = null, issuePage = 0, drawingPage = 0, drawingSort = 'number', drawingGroup = '', batchPage = 0, draft = [], draftSnapshots = new Map();
  let hiddenColumns = new Set(), hiddenColumnKeys = new Set(), columnOrder = [];
  let lastEntries = [], shown = [], pageEntries = [], lastMeta = new Map(), dirty = true, groupPage = 0;
  const selection = new Set();
  let applyingBatch = false, deferredWarningCount = 0;
  let quickOrigin = 'issues', quickScopeText = '', drawingQueue = [], drawingIndex = -1;
  let drawingQueueReady = false, quickFilters = [];
  const deferControl = ui['review-defer-warnings'];
  const quickButton = ui['quick-review'];
  const countLabel = (n, singular) => `${n} ${singular}${n === 1 ? '' : 's'}`;
  function setQuickButton(count, description) {
    quickButton.textContent = `Quick review · ${countLabel(count, description)}`;
    quickButton.disabled = getBusy() || !count;
  }
  const issueChoices = (defer = byId('defer-warnings').checked) => {
    return quickReviewScope(shown, entry => selection.has(entryKey(entry)), item => isQuickReviewCandidate(item, defer), entryKey);
  };
  function updateDrawingQuick(available) {
    const scope = quickReviewScope(available, item => item.selected, item => item.available, item => item.key);
    setQuickButton(scope.items.length, scope.selected ? 'selected drawing' : 'filtered drawing');
  }
  function changeQuickDrawing(direction) {
    if (getBusy()) return;
    for (let i = drawingIndex + direction; i >= 0 && i < drawingQueue.length; i += direction) {
      drawingIndex = i;
      drawingQueueReady = true;
      if (openQuickDrawing(drawingQueue[i])) return;
      drawingQueueReady = false;
    }
    if (direction > 0) drawingIndex = drawingQueue.length;
    else drawingIndex = -1;
    resetQuickCheck();
    repaint();
  }
  const byId = id => ui[`review-${id}`];
  const filterBar = cell('div', '', 'review-active-filters');
  const filterTitle = cell('strong', 'Active filters');
  const filterSummary = cell('p', '', 'review-filter-summary');
  filterSummary.setAttribute('role', 'status');
  const filterChips = cell('div', '', 'review-filter-chips');
  const clearFilterBar = button('Clear filters', () => {
    clearFilters();
    byId('search').focus();
  }, { class: 'review-filter-clear' });
  filterBar.id = 'review-active-filters';
  filterBar.hidden = true;
  filterBar.append(filterTitle, filterChips, filterSummary, clearFilterBar);
  const filterTools = byId('search').closest('.review-tools');
  filterTools.after(filterBar);
  const quickBanner = cell('div', '', 'review-quick-banner');
  quickBanner.hidden = true;
  const quickBannerTitle = cell('strong', 'Quick review is active');
  const quickBannerText = cell('p', '', 'hint');
  quickBanner.append(quickBannerTitle, quickBannerText);
  quickButton.closest('nav').after(quickBanner);
  const filterEmpty = cell('div', '', 'review-filter-empty');
  filterEmpty.id = 'review-filter-empty';
  filterEmpty.hidden = true;
  const emptyHeading = cell('strong', '', 'review-filter-empty-title');
  const emptyDetails = cell('p');
  const emptyActions = cell('div', '', 'actions');
  const clearSearchOnly = button('Clear search only', () => {
    filters.query = byId('search').value = '';
    resetPages(); persist(); repaint();
    byId('search').focus();
  });
  const showAll = button('Show all drawings', () => {
    clearFilters();
    byId('search').focus();
  });
  emptyActions.append(clearSearchOnly, showAll);
  filterEmpty.append(emptyHeading, emptyDetails, emptyActions);
  filterBar.after(filterEmpty);
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    filters.severity = parseReviewKinds(saved?.severity).join(',');
    for (const id of ['state', 'group']) {
      if ([...byId(id).options].some(option => option.value === saved?.[id])) filters[id] = saved[id];
    }
    if (['number', 'title', 'revision', 'issues'].includes(saved?.sort)) drawingSort = saved.sort;
    if (['template', 'revision', 'discipline', 'package'].includes(saved?.drawingGroup)) drawingGroup = saved.drawingGroup;
    const preferenceKeys = list => Array.isArray(list) ? list.filter(key => typeof key === 'string' && key.length <= 140).slice(0, 512) : [];
    hiddenColumns = new Set(preferenceKeys(saved?.hiddenColumns));
    hiddenColumnKeys = new Set(preferenceKeys(saved?.hiddenColumnKeys));
    columnOrder = preferenceKeys(saved?.columnOrder);
    for (const key of ['revision', 'template', 'discipline', 'package', 'query']) if (typeof saved?.[key] === 'string') filters[key] = saved[key];
    if (filters.package.startsWith('package:')) filters.package = reviewPackageValue(filters.package.slice(8));
  } catch { /* Preferences are optional. */ }
  for (const id of ['state', 'group']) byId(id).value = filters[id];
  byId('drawing-sort').value = drawingSort;
  byId('drawing-group').value = drawingGroup;
  byId('search').value = filters.query;
  function persist() {
    try { localStorage.setItem(storageKey, JSON.stringify({ ...filters, sort: drawingSort, drawingGroup, hiddenColumns: [...hiddenColumns], hiddenColumnKeys: [...hiddenColumnKeys], columnOrder })); }
    catch { /* Preferences are optional. */ }
  }

  const entryKey = entry => entry.row ? keyFor(entry.row, entry.issue) : entry.key;
  const selected = () => shown.filter(entry => selection.has(entryKey(entry)));
  function resetPages() { issuePage = drawingPage = groupPage = 0; group = null; selection.clear(); }
  const drawingName = entry => entry.row ? valueOf(entry.row, 'number') || entry.row.input.name : entry.file;
  function unresolved(entry) { return ['open', 'reject', 'return'].includes(entry.state); }
  function buildIndex() {
    const rows = getResults(), docs = getDocuments();
    const meta = new Map(), entries = [];
    for (const row of rows) {
      if (!isRowInScope(row)) continue;
      const info = sheetReviewMeta(row);
      const converted = (row.issues ?? []).map(issue => reviewIssue(row, issue, evidence(row, issue), docs.has(row.input.key) && canDecide(row), info));
      info.search += ' ' + converted.map(entry => entry.search.slice(info.search.length)).join(' ');
      info.openCount = converted.filter(unresolved).length;
      info.severities = new Set(converted.filter(unresolved).map(item => item.severity));
      const qa = getDrawingQa?.(row);
      info.qa = qa;
      if (qa?.kind === 'blocking') info.severities.add('blocking');
      if (qa?.kind === 'pass') info.severities.add('pass');
      if (qa?.pending) info.severities.add('pending');
      meta.set(row, info);
      entries.push(...converted);
    }
    for (const item of includePackItems() ? getCoverage().items.filter(item => item.stage !== 'Extraction') : []) {
      entries.push({ file: item.file, key: JSON.stringify(['load', item.file]), issue: { text: item.reason },
        group: item.stage, state: item.excluded ? 'ignore' : 'open', severity: 'skipped', actionable: false,
        meta: {}, evidence: { expected: 'Readable PDF or folder' }, decision: item.excluded ? { reason: item.note } : null,
        search: [item.file, item.stage, item.reason, item.note, 'Unpackaged'].filter(Boolean).join(' ') });
    }
    lastEntries = entries;
    lastMeta = meta;
    dirty = false;
  }
  function updateFacets() {
    for (const id of ['revision', 'template', 'discipline']) {
      const state = [...new Set([...lastMeta.values()].map(item => item[id]).filter(Boolean))].sort(compareReviewText);
      const names = ['All revisions', 'All title block layouts', 'All disciplines'];
      const control = byId(id);
      if (filters[id] && !state.includes(filters[id])) filters[id] = '';
      const values = ['', ...state];
      if ([...control.options].some((option, i) => option.value !== values[i]) || control.options.length !== values.length) {
        control.replaceChildren(new Option(names[['revision', 'template', 'discipline'].indexOf(id)], ''),
          ...state.map(value => new Option(value, value)));
      }
      control.value = filters[id];
      if (id === 'discipline') {
        byId('discipline-label').hidden = !state.length;
        byId('group').querySelector('[value=discipline]').disabled = !state.length;
        byId('drawing-group').querySelector('[value=discipline]').disabled = !state.length;
        if (!state.length && drawingGroup === 'discipline') drawingGroup = byId('drawing-group').value = '';
        if (!state.length && filters.group === 'discipline') filters.group = byId('group').value = 'check';
      }
    }
  }
  function updatePackageFacet() {
    const names = [...new Map([...lastMeta.values()].flatMap(item => item.packages.map(name => [reviewPackageValue(name),name]))).values()].sort(compareReviewText);
    const options = [new Option('All packages', ''), ...names.map(name => new Option(reviewPackageLabel(name), reviewPackageValue(name))),
      new Option('Unpackaged', reviewUnpackaged)];
    const control = byId('package');
    if (!control) return;
    if (filters.package && !options.some(option => option.value === filters.package)) filters.package = '';
    if (control.options.length !== options.length || options.some((option, index) => control.options[index].value !== option.value)) {
      control.replaceChildren(...options);
    }
    control.value = filters.package;
  }
  function updateSelection() {
    const batch = selected();
    const candidate = bulkReviewProblem(batch);
    byId('selection-note').textContent = batch.length ? `${batch.length} selected · ${candidate || 'Equivalent issues; preview before applying.'}` : 'No issues selected.';
    byId('select-page').disabled = getBusy() || !pageEntries.some(item => item.actionable && unresolved(item) && !selection.has(entryKey(item)));
    byId('select-all').disabled = getBusy() || !shown.some(item => item.actionable && unresolved(item) && !selection.has(entryKey(item)));
    byId('clear-selection').disabled = getBusy() || !selection.size;
    byId('preview-bulk').disabled = getBusy() || Boolean(candidate);
    const scope = issueChoices();
    setQuickButton(scope.items.length, scope.selected ? 'selected issue' : 'filtered issue');
    return batch;
  }
  function normalPage(value, total, prefix) {
    const page = Math.max(0, Math.min(value, Math.max(0, Math.ceil(total / reviewPageSize) - 1)));
    byId(`${prefix}-prev`).disabled = getBusy() || page === 0;
    byId(`${prefix}-next`).disabled = getBusy() || (page + 1) * reviewPageSize >= total;
    byId(`${prefix}-page`).textContent = total ? `${page * reviewPageSize + 1}–${Math.min((page + 1) * reviewPageSize, total)} of ${total}` : '0 results';
    return page;
  }
  function activeFilters() {
    const entries = Object.keys(reviewFilterLabels).flatMap(id => {
      if (id === 'severity') return activeKinds().map(kind => [`kind:${kind}`,kindLabels[kind]]);
      if (id === 'drawingStatus') {
        if (mode !== 'drawings') return [];
        const value = { flagged: 'Needs review', reviewed: 'Reviewed' }[getDrawingStatus()];
        return value ? [[id, value]] : [];
      }
      if (id === 'state' && (mode !== 'issues' || ['attention', ''].includes(filters.state))) return [];
      const control = byId(id === 'query' ? 'search' : id);
      const value = filters[id].trim();
      return value ? [[id, control?.selectedOptions?.[0]?.textContent || value]] : [];
    });
    return entries;
  }
  function updateFilterBar(matching, total, unit, groupName) {
    const isQuick = mode === 'quick';
    const entries = isQuick ? quickFilters : activeFilters();
    if (groupName) entries.push(['issueGroup', groupName]);
    const active = new Set(entries.map(([id]) => id));
    for (const id of Object.keys(reviewFilterLabels)) {
      byId(id === 'query' ? 'search' : id)?.closest('label')?.classList.toggle('review-filter-active', active.has(id) || id === 'severity' && entries.some(([key])=>key.startsWith('kind:')));
    }
    filterBar.hidden = !isQuick && !entries.length && !total;
    filterTitle.textContent = isQuick ? 'Queue filters (locked)' : entries.length ? 'Active filters' : 'No active filters';
    clearFilterBar.hidden = isQuick || !entries.length;
    filterEmpty.hidden = mode === 'quick' || Boolean(matching) || !entries.length || !total || getBusy();
    if (!filterEmpty.hidden) {
      emptyHeading.textContent = unit.startsWith('issue') ? 'No issues match these filters' : 'No drawings match these filters';
      emptyDetails.textContent = unit.startsWith('issue')
        ? 'Your review is still loaded. Clear a filter to see more issues.'
        : 'Your drawings are still loaded. Clear a filter to see more drawings.';
      clearSearchOnly.hidden = !filters.query.trim() || entries.length < 2;
      showAll.textContent = unit.startsWith('issue') ? 'Clear filters' : 'Show all drawings';
    }
    if (filterBar.hidden) return;
    const signature = JSON.stringify([isQuick, entries]);
    if (filterChips.dataset.filters !== signature) {
      filterChips.dataset.filters = signature;
      filterChips.replaceChildren(...entries.map(([id, value]) => {
        const label=id.startsWith('kind:') ? value : `${reviewFilterLabels[id] || 'Group'}: ${value}`;
        return isQuick ? cell('span', label, 'review-filter-chip') : button(`${label} ×`, () => {
        if (id === 'drawingStatus') resetDrawingStatus();
        else if (id.startsWith('kind:')) filters.severity=toggleReviewKind(filters.severity,id.slice(5));
        else if (id !== 'issueGroup') byId(id === 'query' ? 'search' : id).value = filters[id] = defaults[id];
        resetPages(); persist(); repaint();
        (filterChips.querySelector('button') ?? byId('search')).focus();
        }, { class: 'review-filter-chip', 'aria-label': `Remove filter: ${label}` });
      }));
    }
    const text = isQuick ? (entries.length ? '' : 'No filters when started.') : `Showing ${matching} of ${total} ${unit}.`;
    if (filterSummary.textContent !== text) filterSummary.textContent = text;
  }
  function showDrawingFilterResults(matching, total) { updateFilterBar(matching, total, total === 1 ? 'drawing' : 'drawings'); }
  function drawingEmptyMessage(total) {
    if (!total) return getBusy() ? 'Reading drawings. Results will appear here when ready.' : 'No drawings in this view yet.';
    return !filterEmpty.hidden ? '' : 'No drawings match this view.';
  }
  function renderInbox() {
    const filtered = filterReviewIssues(lastEntries, filters);
    const groups = reviewGroups(filtered, filters.group, filters.package);
    const activeGroup = groups.find(([, , key]) => key === group);
    if (group !== null && !activeGroup) group = null;
    shown = activeGroup?.[1] ?? filtered;
    const openSort = { blocking: 0, skipped: 1, warning: 2 };
    shown = [...shown].sort((a, b) => openSort[a.severity] - openSort[b.severity] || compareReviewText(drawingName(a), drawingName(b)));
    const groupButton = (name, count, key) => button(`${name} · ${count}`, () => {
      if (group === key) return;
      group = key; issuePage = 0; selection.clear(); renderInbox();
    }, { 'aria-pressed': String(group === key) });
    const groupPageSize = 25;
    groupPage = Math.max(0, Math.min(groupPage, Math.ceil(groups.length / groupPageSize) - 1));
    const options = groups.slice(groupPage * groupPageSize, (groupPage + 1) * groupPageSize);
    const nav = cell('div', '', 'actions');
    if (groupPage > 0) nav.append(button('Previous groups', () => { groupPage--; renderInbox(); }));
    if ((groupPage + 1) * groupPageSize < groups.length) nav.append(button('More groups', () => { groupPage++; renderInbox(); }));
    if (activeGroup && !options.includes(activeGroup)) options.unshift(activeGroup);
    byId('groups').replaceChildren(groupButton('All matching', filtered.length, null),
      ...options.map(([name, values, key]) => groupButton(name, values.length, key)), nav);
    updateFilterBar(shown.length, lastEntries.length, lastEntries.length === 1 ? 'issue' : 'issues', activeGroup?.[0]);
    issuePage = normalPage(issuePage, shown.length, 'issue');
    pageEntries = shown.slice(issuePage * reviewPageSize, (issuePage + 1) * reviewPageSize);
    const drawingCount = new Set(shown.filter(entry => entry.row).map(({ row }) => JSON.stringify([row.input.key, row.number]))).size;
    const scope = shown.filter(entry => !entry.row).length;
    byId('coverage').hidden = false;
    byId('coverage').textContent = `${shown.length} issues · ${drawingCount} affected sheets${scope ? ` · ${scope} file or folder skips` : ''}`;
    byId('issues-empty').hidden = shown.length > 0 || !filterEmpty.hidden;
    byId('export').textContent = getExportInfo() ? 'Export filtered draft CSV' : 'Export filtered CSV';
    byId('export').disabled = getExportBusy() || !shown.length;
    const failureCount = lastEntries.filter(qaFailureType).length;
    byId('export-failures').disabled = getExportBusy() || !failureCount;
    byId('export-failures').textContent = `${getExportInfo() ? 'Export draft' : 'Export'} failed or rejected CSV${failureCount ? ` (${failureCount})` : ''}`;
    byId('issue-rows').replaceChildren(...pageEntries.map(entry => {
      const key = entryKey(entry);
      const tr = cell('tr');
      if (getCurrentKey() === key) tr.classList.add('result-selected');
      if(entry.state==='reject')tr.classList.add('qa-rejected');
      const select = cell('td', '', 'select-cell');
      const toggle = document.createElement('input');
      toggle.type = 'checkbox';
      toggle.checked = selection.has(key);
      toggle.disabled = getBusy() || !entry.actionable || !unresolved(entry);
      toggle.setAttribute('aria-label', `Select issue for ${drawingName(entry)}: ${entry.issue.text}`);
      toggle.addEventListener('change', () => {
        if (toggle.checked) selection.add(key); else selection.delete(key);
        updateSelection();
      });
      select.append(toggle);
      const main = cell('td');
      const action = button(drawingName(entry), () => entry.row ? open(entry.row, entry.issue) : retry(entry),
        { class: 'review-issue-title' });
      action.disabled = getBusy();
      const detail = cell('span', entry.issue.text, 'review-issue-detail');
      const badge = cell('span', labels[entry.severity], 'review-badge');
      badge.dataset.kind = entry.severity;
      main.append(action, detail, badge);
      if (entry.meta.packages?.length) main.append(cell('p', entry.meta.packages.join(' · '), 'hint'));
      const decisionCell=cell('td');
      if(entry.state==='reject'){const badge=cell('span','× Rejected','review-badge');badge.dataset.kind='blocking';decisionCell.append(badge);}
      else decisionCell.textContent=labels[entry.state];
      tr.append(select, main, decisionCell);
      return tr;
    }));
    updateSelection();
  }
  function render() {
    if (dirty) buildIndex();
    updateFacets();
    updatePackageFacet();
    const attention = lastEntries.filter(unresolved);
    const severityCounts = { blocking: 0, warning: 0, skipped: 0, pending: 0, pass: 0 };
    const view = mode === 'quick' ? quickOrigin : mode;
    if (view === 'drawings') {
      for (const info of lastMeta.values()) for (const severity of info.severities) severityCounts[severity]++;
    } else {
      for (const entry of attention) severityCounts[entry.severity]++;
    }
    const active = activeKinds(view);
    const kinds = ['', 'blocking', 'warning', 'skipped', ...(view === 'drawings' ? ['pending','pass'] : [])];
    const summaryButtons = kinds.map(kind => {
      const text = kind ? kindLabels[kind] : view === 'drawings' ? 'All drawings' : 'All severities';
      const selected = kind ? active.includes(kind) : !active.length;
      const count = kind ? severityCounts[kind] : view === 'drawings' ? lastMeta.size : attention.length;
      const control = button(`${selected ? '✓ ' : ''}${text} · ${count.toLocaleString('en-GB')}`, () => {
        filters.severity = toggleReviewKind(active.join(','),kind);
        if (!kind && mode === 'drawings') resetDrawingStatus();
        if (mode === 'issues') filters.state = byId('state').value = 'attention';
        resetPages(); persist(); repaint();
        byId('counts').querySelector(`[data-kind="${kind || 'all'}"]`)?.focus();
      }, { 'aria-pressed': String(selected) });
      control.disabled = mode === 'quick';
      control.dataset.kind = kind || 'all';
      return control;
    });
    byId('counts').replaceChildren(...summaryButtons);
    updateVisibility();
    if (mode === 'issues') renderInbox();
    else if (mode === 'quick') {
      updateFilterBar(0, 0, '');
      const byDrawing = quickOrigin === 'drawings';
      const current = drawingQueue[drawingIndex];
      const detail = byId('quick-drawing');
      detail.hidden = !byDrawing || !drawingQueueReady || !current;
      if (!detail.hidden) {
        const content = current.render(byId('defer-warnings').checked);
        detail.hidden = !content;
        detail.replaceChildren(...(content ? [content] : []));
      } else detail.replaceChildren();
      const active = byDrawing ? !detail.hidden : Boolean(getCurrentKey());
      const position = getIssueQueuePosition();
      const queueNote = byDrawing && active ? `Drawing ${drawingIndex + 1} of ${drawingQueue.length}. Use the PDF preview and checks below.` :
        active ? 'Review the current check in the PDF evidence panel.' :
        !byDrawing && position.index < position.length ? 'Use Skip to next issue to continue.' : 'This pass has ended. Return to the list to start another.';
      byId('quick-note').textContent = `${quickScopeText}. ${queueNote}` + (deferredWarningCount && !byDrawing ?
        ` ${countLabel(deferredWarningCount, 'open warning')} left in Issues for later.` : '');
      byId('quick-back').textContent = byDrawing ? 'Back to Drawings' : 'Back to Issues';
      byId('quick-prev').textContent = byDrawing ? 'Previous drawing' : 'Previous issue';
      byId('quick-next').textContent = byDrawing ? 'Next drawing' : 'Skip to next issue';
      byId('quick-prev').disabled = getBusy() || (byDrawing ? drawingIndex <= 0 : position.index <= 0);
      byId('quick-next').disabled = getBusy() || (byDrawing ? drawingIndex >= drawingQueue.length : position.index >= position.length);
      quickButton.textContent = '✓ Quick review active · Exit';
      quickButton.disabled = false;
      quickBannerText.textContent = `${quickScopeText}. The queue is fixed; exit Quick review to change filters or selections.`;
    }
  }
  function updateVisibility() {
    for (const [id, tab] of [['issues','issues-tab'], ['drawings','drawings-tab'], ['quick','quick-review']]) {
      const control = tab === 'quick-review' ? ui[tab] : byId(tab);
      control.setAttribute('aria-pressed', String(id === mode));
      byId(`${id}-pane`).hidden = mode !== id;
    }
    const isQuick = mode === 'quick';
    const view = isQuick ? quickOrigin : mode;
    for (const id of ['group', 'state']) byId(`${id}-label`).hidden = view === 'drawings';
    for (const control of filterTools.querySelectorAll('input, select, button')) control.disabled = isQuick;
    deferControl.disabled = isQuick;
    quickBanner.hidden = !isQuick;
    ui.workspace.dataset.reviewMode = mode;
  }
  function setMode(next) {
    if (mode === 'quick' && next !== mode) resetQuickCheck();
    if (next === 'issues') filters.severity = activeKinds(next).join(',');
    mode = next;
    repaint();
  }
  function drawingFilterState() { return { ...filters, kinds: filterKinds(), sort: drawingSort, drawingGroup, meta: lastMeta }; }
  function columnLayout(columns) {
    const panel = byId('column-options');
    const layout = drawingColumnLayout(columns, columnOrder, hiddenColumnKeys, hiddenColumns);
    const adjustable = layout.filter(column => !column.fixed);
    const signature = JSON.stringify(adjustable.map(({ key, label, visible }) => [key, label, visible]));
    if (signature !== panel.dataset.columns) {
      panel.dataset.columns = signature;
      const help = cell('p', 'On-screen only. Selection and drawing number stay in view.', 'hint');
      const list = cell('div', '', 'review-column-rows');
      function change(key, action, mutate) {
        mutate();
        persist();
        repaint();
        // Repainting may rebuild the rows, so resolve the new controls, not the old list.
        const target = [...panel.querySelectorAll('[data-column-key]')].filter(control =>
          control.dataset.columnKey === key && !control.disabled);
        (target.find(control => control.dataset.columnAction === action) ?? target[0] ?? panel.querySelector('button'))?.focus();
      }
      for (const [index, column] of adjustable.entries()) {
        const { key, label, visible, legacy } = column;
        const row = cell('div', '', 'review-column-setting');
        const option = cell('label');
        const check = document.createElement('input');
        check.type = 'checkbox'; check.checked = visible; check.dataset.columnKey = key; check.dataset.columnAction = 'visible';
        check.addEventListener('change', () => change(key, 'visible', () => {
          if (check.checked) {
            hiddenColumnKeys.delete(key);
            if (legacy) hiddenColumns.delete(legacy);
          } else hiddenColumnKeys.add(key);
        }));
        option.append(check, cell('span', label));
        const move = (symbol, direction, name, unavailable) => {
          const control = button(symbol, () => change(key, name, () => {
            columnOrder = moveDrawingColumn(columns, columnOrder, key, direction);
          }), { 'aria-label': `Move ${label} ${name}`, 'data-column-key': key, 'data-column-action': name });
          control.disabled = unavailable;
          return control;
        };
        const up = move('↑', -1, 'up', index === 0);
        const down = move('↓', 1, 'down', index === adjustable.length - 1);
        row.append(option, up, down);
        list.append(row);
      }
      const reset = button('Reset columns', () => {
        hiddenColumns.clear(); hiddenColumnKeys.clear(); columnOrder = [];
        persist(); repaint();
        panel.querySelector('button:last-child')?.focus();
      }, { class: 'review-column-reset' });
      panel.replaceChildren(help, list, reset);
    }
    return layout.filter(column => column.visible);
  }
  function drawingSlice(rows) {
    drawingPage = normalPage(drawingPage, rows.length, 'drawing');
    return rows.slice(drawingPage * reviewPageSize, (drawingPage + 1) * reviewPageSize);
  }
  for (const id of Object.keys(defaults)) {
    byId(id === 'query' ? 'search' : id)?.addEventListener(id === 'query' ? 'input' : 'change', event => {
      filters[id] = event.target.value;
      resetPages(); persist(); repaint();
    });
  }
  function clearFilters() {
    if (mode === 'drawings') resetDrawingStatus();
    Object.assign(filters, defaults);
    for (const [id, value] of Object.entries(defaults)) {
      const control = byId(id === 'query' ? 'search' : id);
      if (control) control.value = value;
    }
    resetPages(); persist(); repaint();
  }
  byId('clear').addEventListener('click', clearFilters);
  byId('issues-tab').addEventListener('click', () => setMode('issues'));
  byId('drawings-tab').addEventListener('click', () => setMode('drawings'));
  byId('defer-warnings').addEventListener('change', () => repaint());
  quickButton.addEventListener('click', () => {
    if (mode === 'quick') { exitQuickReview(); return; }
    if (getBusy()) return;
    quickOrigin = mode;
    quickFilters = activeFilters();
    if (mode === 'issues' && group !== null) {
      const groupName = byId('groups').querySelector('[aria-pressed="true"]')?.textContent
        .replace(/ · \d+$/, '');
      if (groupName) quickFilters.push(['issueGroup', groupName]);
    }
    deferredWarningCount = 0;
    if (mode === 'drawings') {
      const scope = quickReviewScope(getQuickDrawings(), item => item.selected, item => item.available, item => item.key);
      if (!scope.items.length) return;
      drawingQueue = scope.items;
      drawingIndex = -1;
      quickScopeText = countLabel(drawingQueue.length, scope.selected ? 'selected drawing' : 'filtered drawing');
      mode = 'quick';
      changeQuickDrawing(1);
    } else {
      const scope = issueChoices();
      if (!scope.items.length) return;
      deferredWarningCount = issueChoices(false).items.length - scope.items.length;
      quickScopeText = countLabel(scope.items.length, scope.selected ? 'selected issue' : 'filtered issue');
      mode = 'quick';
      startQueue(scope.items.map(entryKey));
    }
    repaint();
    byId('quick-note').tabIndex = -1;
    byId('quick-note').focus({ preventScroll: true });
  });
  function exitQuickReview() {
    setMode(quickOrigin);
    (quickButton.disabled ? byId(quickOrigin + '-tab') : quickButton).focus();
  }
  byId('quick-back').addEventListener('click', exitQuickReview);
  byId('quick-prev').addEventListener('click', () => quickOrigin === 'drawings' ? changeQuickDrawing(-1) : moveQueue(-1));
  byId('quick-next').addEventListener('click', () => quickOrigin === 'drawings' ? changeQuickDrawing(1) : moveQueue(1));
  byId('issue-prev').addEventListener('click', () => { issuePage--; renderInbox(); });
  byId('issue-next').addEventListener('click', () => { issuePage++; renderInbox(); });
  byId('drawing-prev').addEventListener('click', () => { drawingPage--; repaint(); });
  byId('drawing-next').addEventListener('click', () => { drawingPage++; repaint(); });
  byId('drawing-sort').addEventListener('change', event => { drawingSort = event.target.value; drawingPage = 0; persist(); repaint(); });
  byId('drawing-group').addEventListener('change', event => { drawingGroup = event.target.value; drawingPage = 0; persist(); repaint(); });
  byId('select-page').addEventListener('click', () => {
    for (const entry of pageEntries) if (entry.actionable && unresolved(entry)) selection.add(entryKey(entry));
    renderInbox();
  });
  byId('select-all').addEventListener('click', () => {
    for (const entry of shown) if (entry.actionable && unresolved(entry)) selection.add(entryKey(entry));
    renderInbox();
  });
  byId('clear-selection').addEventListener('click', () => { selection.clear(); renderInbox(); });
  function previewBatch(entries, scope) {
    if (getBusy() || applyingBatch || bulkReviewProblem(entries)) return;
    draft = entries;
    draftSnapshots = new Map(entries.map(entry => [entryKey(entry), batchReviewSnapshot(entry)]));
    if (draftSnapshots.size !== entries.length) {
      message('The selected checks do not have unique review identities. Review them individually.');
      return;
    }
    byId('bulk-summary').textContent = `${draft.length} issues on ${new Set(draft.map(entry => entry.row)).size} sheets · ${scope}. Approving an issue does not mark the drawing reviewed or make the drawing set ready.`;
    batchPage = 0; drawBatchPage();
    byId('bulk-reason').value = '';
    byId('bulk-outcome').value = '';
    byId('bulk-dialog').showModal();
  }
  byId('preview-bulk').addEventListener('click', () => previewBatch(selected(), 'Selected issues'));
  function previewSimilar(key) {
    if (getBusy()) return;
    buildIndex();
    const anchor = lastEntries.find(entry => entry.row && entryKey(entry) === key);
    const matches = equivalentReviewIssues(lastEntries, anchor);
    if (matches.length < 2) {
      message('No other equivalent issues in your review scope.');
      return;
    }
    previewBatch(matches, 'Equivalent, same-decision issues across your review scope (not limited by filters)');
  }
  function drawBatchPage() {
    batchPage = normalPage(batchPage, draft.length, 'bulk');
    byId('bulk-items').replaceChildren(...draft.slice(batchPage * reviewPageSize, (batchPage + 1) * reviewPageSize)
      .map(entry => cell('li', `${drawingName(entry)} · Page ${entry.row.number} · ${entry.issue.text}`)));
  }
  byId('bulk-prev').addEventListener('click', () => { batchPage--; drawBatchPage(); });
  byId('bulk-next').addEventListener('click', () => { batchPage++; drawBatchPage(); });
  byId('bulk-dialog').addEventListener('cancel', event => { if (applyingBatch) event.preventDefault(); });
  byId('bulk-cancel').addEventListener('click', () => { if (!applyingBatch) byId('bulk-dialog').close(); });
  byId('bulk-form').addEventListener('submit', async event => {
    event.preventDefault();
    if (applyingBatch) return;
    buildIndex();
    const keys = new Set(draft.map(entryKey));
    const current = lastEntries.filter(entry => keys.has(entryKey(entry)));
    const reason = byId('bulk-reason').value.trim();
    if (!reason) { byId('bulk-reason').focus(); return; }
    if (getBusy() || current.length !== draft.length || bulkReviewProblem(current) ||
        current.some(entry => draftSnapshots.get(entryKey(entry)) !== batchReviewSnapshot(entry))) {
      byId('bulk-dialog').close(); message('The selected issues changed. Please review the selection again.'); return;
    }
    const outcome = byId('bulk-outcome').value;
    if (!['approve', 'reject'].includes(outcome)) { byId('bulk-outcome').focus(); return; }
    applyingBatch = byId('bulk-apply').disabled = byId('bulk-cancel').disabled = true;
    try {
      if (saveBatch) { if (!(await saveBatch(current, outcome, reason))) return; }
      else for (const { row, issue } of current) save(row, issue, outcome, reason);
    } catch (error) { message(error.message); return; }
    finally { applyingBatch = byId('bulk-apply').disabled = byId('bulk-cancel').disabled = false; }
    byId('bulk-dialog').close();
    selection.clear(); repaint(true);
    message(`${current.length} ${outcome === 'approve' ? 'exceptions approved' : 'issues rejected'}. Reasons are saved in review and exports.`);
  });
  function exportIssues(entries, failureReport = false) {
    if (getExportBusy() || !entries.length) return;
    const rows = entries.map(entry => [drawingName(entry), entry.row?.input.path || entry.row?.input.name || entry.file,
      entry.row?.number ?? '', entry.meta.packages?.join(' | ') || 'Unpackaged', entry.group, labels[entry.severity], entry.issue.text, entry.evidence.value,
      entry.evidence.expected, labels[entry.state], entry.decision?.reason, entry.decision?.at, entry.decision?.actor,
      ...(failureReport ? [qaFailureType(entry)] : [])]);
    const table = [['Drawing', 'PDF or folder', 'Page', 'Packages', 'Check', 'Severity', 'Issue', 'Observed', 'Expected', 'Decision', 'Reason', 'Decision time', 'Reviewer',
      ...(failureReport ? ['QA report basis'] : [])], ...rows];
    const coverage = getCoverage();
    // Retain pack-level counts/status but don't list other reviewers' file paths.
    const visible = new Set(entries.filter(entry => entry.row).map(({ row }) => JSON.stringify([row.input.path || row.input.name, row.number])));
    const scopedCoverage = includePackItems() ? coverage : { ...coverage, items: coverage.items.filter(item =>
      item.stage === 'Extraction' && visible.has(JSON.stringify([item.file, item.page]))) };
    const sharedExport = getExportInfo();
    download(`${sharedExport ? 'draft-' : ''}${failureReport ? 'failed-or-qa-rejected' : 'filtered-drawing-issues'}.csv`,
      toCsv(addCoverageColumns(table, { ...scopedCoverage, sharedExport })), 'text/csv;charset=utf-8');
  }
  byId('export').addEventListener('click', () => exportIssues(shown));
  byId('export-failures').addEventListener('click', () => {
    if (getExportBusy()) return;
    buildIndex();
    exportIssues(lastEntries.filter(qaFailureType), true);
  });
  function showsIssue(key) {
    return mode === 'issues' && shown.some(entry => entry.row && entryKey(entry) === key);
  }
  return { render, updateDrawingQuick, previewSimilar, drawingSlice, drawingFilterState, showDrawingFilterResults, drawingEmptyMessage, columnLayout, showsIssue, get mode() { return mode; }, setMode, resetPages, invalidate() { dirty = true; }, resetSession() { mode = 'issues'; drawingQueue = []; drawingIndex = -1; drawingQueueReady = false; resetPages(); } };
}
