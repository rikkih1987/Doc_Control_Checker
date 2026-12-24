import { drawingColumnLayout, moveDrawingColumn } from './drawing-grid-columns.js';
import './review-filters.css';
import { groupIssuesByDrawing } from './review-drawing-groups.js';
import { batchReviewSnapshot, bulkReviewProblem, allOpenWarnings, compareReviewText, equivalentReviewIssues, quickReviewScope, parseReviewKinds, toggleReviewKind, filterReviewIssues, isQuickReviewCandidate, deferredForLayout, qaFailureType, reviewGroups, reviewIssue, reviewPackageLabel, reviewPackageValue, reviewPageSize, reviewUnpackaged, sheetReviewMeta } from './review-workbench.js';
import { valueOf } from './checks.js';
import {uncertainReading} from './ocr-review.js';
import { addCoverageColumns } from './register-files.js';
import { download, toCsv } from './templates.js';

const defaults = Object.freeze({ query: '', state: 'attention', severity: '', revision: '', template: '', discipline: '', package: '', group: 'check' });
const reviewFilterLabels = { query: 'Search', state: 'Decision', severity: 'Severity', revision: 'Revision',
  template: 'Title block layout', discipline: 'Discipline', package: 'Drawing package', drawingStatus: 'Drawing status' };
const storageKey = 'dcw.review.preferences.v1';
const labels = { blocking: 'Blocking', warning: 'Warning', skipped: 'Skipped', open: 'Open', reject: 'Rejected', approve: 'Approved', ignore: 'Ignored', return: 'Returned for review' };

export function createReviewControls({ ui, cell, button, getResults, getCoverage, getDocuments, getBusy, getExportBusy = getBusy,
  getCurrentKey, keyFor, evidence, open, retry, save, saveBatch, configureBatchReviewer = () => () => {}, startQueue, moveQueue, repaint, message,
  isRowInScope = () => true, canDecide = () => true, includePackItems = () => true, getExportInfo = () => null,
  getDrawingStatus = () => 'all', resetDrawingStatus = () => {}, getDrawingQa, getQuickDrawings, openQuickDrawing, resetQuickCheck, getIssueQueuePosition, getStep, navigateReview, pauseQuickCheck, resumeQuickCheck, isSharedReview = () => false }) {
  const filters = { ...defaults };
  const filterKinds = () => parseReviewKinds(filters.severity);
  const kindLabels = {blocking:'Blocking', warning:'Warnings', rejected:'Rejected', skipped:'Skipped', pending:'Waiting for OCR / graphics', pass:'Passed'};
  const activeKinds = (view = mode) => filterKinds().filter(kind => view !== 'issues' || !['pending','pass'].includes(kind));
  let mode = 'issues', lastListMode = 'issues', group = null, issuePage = 0, drawingPage = 0, drawingSort = 'number', drawingGroup = '', batchPage = 0, draft = [], draftSnapshots = new Map();
  let hiddenColumns = new Set(), hiddenColumnKeys = new Set(), columnOrder = [];
  let lastEntries = [], shown = [], pageEntries = [], lastMeta = new Map(), dirty = true, groupPage = 0;
  const selection = new Set();
  const expandedDrawings = new Set();
  const collapsedDrawings = new Set();
  let applyingBatch = false, deferredWarningCount = 0, confirmBatchReviewer = () => {};
  let quickOrigin = 'issues', quickScopeText = '', drawingQueue = [], drawingIndex = -1;
  let drawingQueueReady = false, quickFilters = [], quickPaused = false, deferredLayoutCount = 0;
  const listSeverities = { issues:'', drawings:'' };
  const deferControl = ui['review-defer-warnings'];
  const quickButton = ui['quick-review'];
  const countLabel = (n, singular) => `${n} ${singular}${n === 1 ? '' : 's'}`;
  function paintQuickTab(caption) {
    quickButton.replaceChildren(cell('span','Quick review'),cell('small',caption));
    quickButton.disabled = getBusy();
  }
  function setQuickButton(count, description) {
    paintQuickTab(quickPaused ? 'Resume saved pass' : countLabel(count, description));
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
    if(mode==='quick'){exitQuickReview();return;}
    clearFilters();
    byId('search').focus();
  }, { class: 'review-filter-clear' });
  filterBar.id = 'review-active-filters';
  filterBar.hidden = true;
  filterBar.append(filterTitle, filterChips, filterSummary, clearFilterBar);
  const filterTools = byId('search').closest('.review-tools');
  // Keep one search/action row, with the optional category filter beside the drawing register.
  const groupAside = byId('groups');
  const categories = document.createElement('details');
  categories.className = 'review-category-sidebar';
  const categoriesSummary = cell('summary', 'Issue categories');
  const categoriesBody = cell('div', '', 'review-category-body');
  groupAside.before(categories);
  categories.append(categoriesSummary, categoriesBody);
  categoriesBody.append(byId('group-label'), groupAside);
  categories.addEventListener('toggle', () => { categories.closest('.review-inbox').classList.toggle('categories-open', categories.open); });
  const moreFilters = document.createElement('details');
  moreFilters.className = 'review-more-filters';
  const moreSummary = cell('summary', 'More filters');
  const moreBody = cell('div', '', 'review-more-filter-body');
  byId('clear').before(moreFilters);
  moreFilters.append(moreSummary, moreBody);
  moreBody.append(byId('revision').closest('label'), byId('discipline-label'));
  const menu = (label, controls, extraClass = '') => {
    const items = controls.filter(Boolean);
    if (!items.length) return;
    const node = document.createElement('details');
    node.className = 'review-action-menu ' + extraClass;
    const sum = cell('summary', label);
    const body = cell('div', '', 'review-menu-body');
    items[0].before(node);
    node.append(sum, body); body.append(...items);
    body.addEventListener('click', event => { if (event.target.closest('button') && !event.target.closest('button').disabled) node.open = false; }, {capture:true});
    document.addEventListener('pointerdown', event => { if (node.open && !node.contains(event.target)) node.open = false; });
    return node;
  };
  menu('Export issues', [byId('export'), byId('export-failures')]);
  const bulk = byId('select-page').closest('.review-bulk');
  byId('coverage').after(bulk);
  // Keep common selection actions visible rather than clipping a dropdown on the left edge.
  byId('select-all').textContent = 'Select all matching issues';
  const issueTable = byId('issue-rows').closest('table');
  issueTable.setAttribute('aria-label', 'Issues grouped by drawing');
  issueTable.tHead.rows[0].cells[1].textContent = 'Drawing / findings';
  issueTable.tHead.rows[0].cells[2].textContent = 'QA status / decision';

  filterTools.after(filterBar);
  const quickBanner = cell('div', '', 'review-quick-banner');
  quickBanner.hidden = true;
  const quickBannerTitle = cell('strong', 'Quick review is active');
  const quickBannerText = cell('p', '', 'hint');
  quickBanner.append(quickBannerTitle, quickBannerText);
  byId('counts').before(quickBanner);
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
    listSeverities.issues = parseReviewKinds(saved?.issueSeverity ?? saved?.severity).filter(kind=>!['pending','pass'].includes(kind)).join(',');
    listSeverities.drawings = parseReviewKinds(saved?.drawingSeverity ?? saved?.severity).join(',');
    filters.severity=listSeverities.issues;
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
    try { localStorage.setItem(storageKey, JSON.stringify({ ...filters, issueSeverity:lastListMode==='issues'?filters.severity:listSeverities.issues, drawingSeverity:lastListMode==='drawings'?filters.severity:listSeverities.drawings, sort: drawingSort, drawingGroup, hiddenColumns: [...hiddenColumns], hiddenColumnKeys: [...hiddenColumnKeys], columnOrder })); }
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
      if(converted.some(item=>item.state==='reject'))info.severities.add('rejected');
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
    byId('selection-note').textContent = batch.length ? `${batch.length} selected · ${candidate || (allOpenWarnings(batch)?'Open warnings; preview before applying.':'Equivalent issues; preview before applying.')}` : 'No issues selected.';
    byId('select-page').disabled = getBusy() || !pageEntries.some(item => item.actionable && unresolved(item) && !selection.has(entryKey(item)));
    byId('select-all').disabled = getBusy() || !shown.some(item => item.actionable && unresolved(item) && !selection.has(entryKey(item)));
    byId('clear-selection').disabled = getBusy() || !selection.size;
    byId('preview-bulk').disabled = getBusy() || Boolean(candidate);
    const scope = issueChoices();
    const groups = groupIssuesByDrawing(scope.items);
    paintQuickTab(quickPaused?'Resume saved pass':`${countLabel(groups.length, 'drawing')} / ${countLabel(scope.items.length, 'issue')}`);
    quickButton.title = quickPaused?'Resume the same pass and position':scope.selected ? 'Review selected issues only' : 'Review the current filtered issues';
    // Update aggregate selection and child checkboxes without rebuilding the list.
    for (const input of byId('issue-rows').querySelectorAll('input[data-issue-key]')) input.checked = selection.has(input.dataset.issueKey);
    for (const input of byId('issue-rows').querySelectorAll('input[data-drawing-key]')) {
      const keys = JSON.parse(input.dataset.childKeys);
      const count = keys.filter(key => selection.has(key)).length;
      input.checked = keys.length > 0 && count === keys.length;
      input.indeterminate = count > 0 && count < keys.length;
    }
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
    filterTitle.textContent = isQuick ? 'Reviewing filtered list' : entries.length ? 'Active filters' : 'No active filters';
    clearFilterBar.hidden = !isQuick && !entries.length;
    clearFilterBar.textContent=isQuick?'Change filters':'Clear filters';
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
    // Keep each drawing’s filtered findings consecutive in Quick review as well as the register.
    shown = groupIssuesByDrawing(shown).flatMap(item => item.entries);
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
    const drawingGroups = groupIssuesByDrawing(shown);
    issuePage = normalPage(issuePage, drawingGroups.length, 'issue');
    const pageGroups = drawingGroups.slice(issuePage * reviewPageSize, (issuePage + 1) * reviewPageSize);
    pageEntries = pageGroups.flatMap(item => item.entries);
    const drawingCount = new Set(shown.filter(entry => entry.row).map(({ row }) => JSON.stringify([row.input.key, row.number]))).size;
    const scope = shown.filter(entry => !entry.row).length;
    byId('coverage').hidden = false;
    byId('coverage').textContent = `${drawingCount} affected sheets · ${shown.length} issues${scope ? ` · ${scope} file or folder skips` : ''}`;
    byId('issues-empty').hidden = shown.length > 0 || !filterEmpty.hidden;
    byId('export').textContent = getExportInfo() ? 'Export filtered draft CSV' : 'Export filtered CSV';
    byId('export').disabled = getExportBusy() || !shown.length;
    const failureCount = lastEntries.filter(qaFailureType).length;
    byId('export-failures').disabled = getExportBusy() || !failureCount;
    byId('export-failures').textContent = `${getExportInfo() ? 'Export draft' : 'Export'} failed or rejected CSV${failureCount ? ` (${failureCount})` : ''}`;
    const renderIssue = (entry, nested = false) => {
      const key = entryKey(entry);
      const tr = cell('tr', '', nested ? 'review-nested-finding' : 'review-single-finding');
      if (getCurrentKey() === key) tr.classList.add('result-selected');
      if(entry.state==='reject')tr.classList.add('qa-rejected');
      const select = cell('td', '', 'select-cell');
      const toggle = document.createElement('input');
      toggle.type = 'checkbox';
      toggle.dataset.issueKey = key;
      toggle.checked = selection.has(key);
      toggle.disabled = getBusy() || !entry.actionable || !unresolved(entry);
      toggle.setAttribute('aria-label', `Select issue for ${drawingName(entry)}: ${entry.issue.text}`);
      toggle.addEventListener('change', () => {
        if (toggle.checked) selection.add(key); else selection.delete(key);
        updateSelection();
      });
      select.append(toggle);
      const main = cell('td');
      const action = button(nested ? entry.group : drawingName(entry), () => entry.row ? open(entry.row, entry.issue) : retry(entry),
        { class: 'review-issue-title', title: entry.issue.text });
      action.disabled = getBusy();
      const detail = cell('span', entry.issue.text, 'review-issue-detail');
      const badge = cell('span', labels[entry.severity], 'review-badge');
      badge.dataset.kind = entry.severity;
      main.append(action, detail, badge);
      if (!nested && entry.meta.packages?.length) main.append(cell('p', entry.meta.packages.join(' · '), 'hint'));
      const decisionCell=cell('td');
      const decisionBadge=cell('span',labels[entry.state] || entry.state,'review-badge');
      decisionBadge.dataset.kind = entry.state === 'reject' ? 'blocking' : entry.state === 'approve' ? 'pass' : entry.state === 'return' ? 'warning' : 'neutral';
      decisionCell.append(decisionBadge);
      tr.append(select, main, decisionCell);
      return tr;
    };
    byId('issue-rows').replaceChildren(...pageGroups.flatMap(item => {
      const entries = item.entries;
      if (entries.length === 1) return [renderIssue(entries[0])];
      const entry = entries[0], name = drawingName(entry);
      const selectedIssue = entries.find(e => getCurrentKey() === entryKey(e));
      const expanded = expandedDrawings.has(item.key) || (!collapsedDrawings.has(item.key) && Boolean(selectedIssue));
      const tr = cell('tr', '', 'review-drawing-finding-group');
      tr.dataset.drawingGroup = item.key;
      if (selectedIssue) tr.classList.add('result-selected');
      if (entries.some(e => e.state === 'reject')) tr.classList.add('qa-rejected');
      const select = cell('td', '', 'select-cell');
      const keys = entries.filter(e => e.actionable && unresolved(e)).map(entryKey);
      const toggle = document.createElement('input');
      toggle.type = 'checkbox'; toggle.dataset.drawingKey = item.key; toggle.dataset.childKeys = JSON.stringify(keys);
      toggle.disabled = getBusy() || !keys.length;
      toggle.setAttribute('aria-label', `Select matching issues on ${name}`);
      toggle.addEventListener('change', () => {
        for (const key of keys) if (toggle.checked) selection.add(key); else selection.delete(key);
        updateSelection();
      });
      select.append(toggle);
      const main = cell('td');
      const header = cell('div', '', 'review-drawing-group-heading');
      const expand = button(expanded ? '▾' : '▸', () => {
        if (expanded) { expandedDrawings.delete(item.key); collapsedDrawings.add(item.key); }
        else { collapsedDrawings.delete(item.key); expandedDrawings.add(item.key); }
        renderInbox();
        [...byId('issue-rows').querySelectorAll('[data-drawing-group]')].find(e => e.dataset.drawingGroup === item.key)?.querySelector('.review-drawing-expand')?.focus();
      }, { class: 'review-drawing-expand', 'aria-expanded': String(expanded), 'aria-label': `${expanded?'Collapse':'Expand'} ${name}: ${entries.length} issues` });
      const openDrawing = button(name, () => {
        expandedDrawings.add(item.key); collapsedDrawings.delete(item.key);
        const next = selectedIssue ?? entries.find(e => unresolved(e) && e.group === 'Title block layout') ?? entries.find(unresolved) ?? entry;
        next.row ? open(next.row, next.issue) : retry(next);
      }, { class: 'review-issue-title' });
      openDrawing.disabled = getBusy();
      header.append(expand, openDrawing); main.append(header);
      if (entry.meta.packages?.length) main.append(cell('p', entry.meta.packages.join(' · '), 'hint'));
      const counts = cell('div', '', 'review-drawing-group-counts');
      for (const kind of ['blocking','warning','skipped']) if(item.counts[kind]) {
        const badge = cell('span', `${item.counts[kind]} ${labels[kind].toLowerCase()}`, 'review-badge');
        badge.dataset.kind = kind; counts.append(badge);
      }
      main.append(counts);
      if (entries.some(e => e.group === 'Title block layout')) main.append(cell('p','Resolve the title block layout first; re-extraction may clear dependent findings.','review-layout-hint'));
      const decisionCell = cell('td');
      const openCount = entries.filter(unresolved).length;
      const decision = cell('span', entries.some(e=>e.state==='reject') ? '× Rejected' : openCount ? `${openCount} open` : 'Resolved','review-badge');
      decision.dataset.kind = entries.some(e=>e.state==='reject'||(unresolved(e)&&e.severity==='blocking'))?'blocking':openCount?'warning':'pass';
      decisionCell.append(decision);
      tr.append(select, main, decisionCell);
      return expanded ? [tr, ...entries.map(e => renderIssue(e, true))] : [tr];
    }));
    updateSelection();
  }
  function render() {
    if(mode==='team'){updateVisibility();paintQuickTab(quickPaused?'Resume saved pass':'Open review queue');return;}
    if (dirty) buildIndex();
    updateFacets();
    updatePackageFacet();
    const attention = lastEntries.filter(unresolved);
    const severityCounts = { blocking: 0, warning: 0, rejected:0, skipped: 0, pending: 0, pass: 0 };
    const view = mode === 'quick' ? quickOrigin : mode === 'submission' ? lastListMode : mode;
    if (mode === 'submission') {updateVisibility();paintQuickTab(quickPaused?'Resume saved pass':'Open review queue');return;}
    if (view === 'drawings') {
      for (const info of lastMeta.values()) for (const severity of info.severities) severityCounts[severity]++;
    } else {
      for (const entry of attention) {severityCounts[entry.severity]++;if(entry.state==='reject')severityCounts.rejected++;}
    }
    const affectedGroups = view === 'issues' ? groupIssuesByDrawing(attention) : [];
    const affectedCounts = Object.create(null);
    for (const item of affectedGroups){
      for(const kind of Object.keys(item.counts))affectedCounts[kind]=(affectedCounts[kind]||0)+1;
      if(item.entries.some(entry=>entry.state==='reject'))affectedCounts.rejected=(affectedCounts.rejected||0)+1;
    }
    const active = activeKinds(view);
    const kinds = ['', 'blocking', 'warning', 'rejected', 'skipped', ...(view === 'drawings' ? ['pending','pass'] : [])];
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
      if (view === 'issues') {
        const grouped = kind ? affectedCounts[kind] || 0 : affectedGroups.length;
        control.textContent = `${selected?'✓ ':''}${text} · ${grouped.toLocaleString('en-GB')}`;
        control.append(cell('small', `${count.toLocaleString('en-GB')} ${count===1?'finding':'findings'} · ${grouped===1?'1 affected item':grouped.toLocaleString('en-GB')+' affected items'}`, 'review-count-caption'));
        control.setAttribute('aria-label', `${text}, ${grouped} affected drawings or skipped files, ${count} findings`);
      }
      control.dataset.kind = kind || 'all';
      if(kind==='rejected')control.title='Only explicit reviewer rejections. These still count as Blocking until corrected or reviewed.';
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
        active ? `Issue ${position.index+1} of ${position.length}. Review the evidence and record a decision.` :
        !byDrawing && position.index < position.length ? 'Use Skip to next issue to continue.' : 'This pass has ended. Return to the list to start another.';
      byId('quick-note').textContent = `${quickScopeText}. ${queueNote}` + (deferredWarningCount && !byDrawing ?
        ` ${countLabel(deferredWarningCount, 'open warning')} left in Issues for later.` : '');
      byId('quick-back').textContent = byDrawing ? 'End pass · Back to Drawings' : 'End pass · Back to Issues';
      byId('quick-prev').textContent = byDrawing ? 'Previous drawing' : 'Previous issue';
      byId('quick-next').textContent = byDrawing ? 'Next drawing' : 'Skip to next issue';
      byId('quick-prev').disabled = getBusy() || (byDrawing ? drawingIndex <= 0 : position.index <= 0);
      byId('quick-next').disabled = getBusy() || (byDrawing ? drawingIndex >= drawingQueue.length : position.index >= position.length);
      byId('quick-layout-action').hidden=!deferredLayoutCount;
      byId('quick-layout-note').textContent=deferredLayoutCount
        ? `${countLabel(deferredLayoutCount,'dependent check')} need a known title block. Assign the layout first; checks are retained in the register and will be recalculated.`:'';
      paintQuickTab(active?'Pass active':'Pass ended');
      quickBannerText.textContent = `${quickScopeText}. Change filters to start a different pass. Switch tabs to pause this one.`;
    }
  }
  function updateNavigation() {
    const quickActive=getStep()==='review'&&mode==='quick';
    const checkPanel=ui['check-review'];
    if(quickActive){
      if(checkPanel.parentElement!==byId('quick-check-mount'))byId('quick-check-mount').append(checkPanel);
      if(filterBar.parentElement!==byId('quick-filter-mount'))byId('quick-filter-mount').append(filterBar);
    }else{
      if(checkPanel.parentElement===byId('quick-check-mount'))ui.preview.before(checkPanel);
      if(filterBar.parentElement===byId('quick-filter-mount'))filterTools.after(filterBar);
    }
    const sheet=getStep()==='sheet';
    const current=sheet?'sheet':mode;
    for(const [id,tab] of [['issues','review-issues-tab'],['drawings','review-drawings-tab'],['quick','quick-review'],['sheet','review-sheet-tab'],['submission','review-submission-tab'],['team','review-team-tab']]){
      ui[tab].setAttribute('aria-pressed',String(id===current));
      if(id===current)ui[tab].setAttribute('aria-current','page');else ui[tab].removeAttribute('aria-current');
      ui[tab].disabled=getBusy()||(id==='sheet'&&!getResults().some(isRowInScope))||(id==='team'&&!isSharedReview());
      if(id==='team')ui[tab].hidden=!isSharedReview();
    }
    ui.workspace.dataset.reviewMode=current;
  }
  function updateVisibility() {
    updateNavigation();
    for (const id of ['issues','drawings','quick','submission','team']) byId(`${id}-pane`).hidden=mode!==id;
    const isQuick=mode==='quick';
    byId('list-tools').hidden=mode==='submission'||mode==='team'||isQuick;
    byId('list-title').textContent=mode==='drawings'?'Drawing register':isQuick?'Review queue':'Issues by drawing';
    const view=isQuick?quickOrigin:mode;
    for (const id of ['group','state']) byId(`${id}-label`).hidden=view==='drawings';
    for (const control of filterTools.querySelectorAll('input, select, button')) control.disabled=isQuick;
    deferControl.disabled=isQuick;
    quickBanner.hidden=!isQuick;
  }
  function rememberListSeverity(){
    if(['drawings','issues'].includes(mode)) listSeverities[mode]=filters.severity;
  }
  function setMode(next,{paint=true}={}) {
    if(next==='quick'){openQuickReview();return;}
    if(next==='team'&&!isSharedReview())return;
    if(mode==='quick'&&next!==mode){pauseQuickCheck();quickPaused=true;}
    rememberListSeverity();
    if(['drawings','issues'].includes(next)){
      lastListMode=next;
      filters.severity=listSeverities[next];
    }
    mode=next;
    if(paint)repaint();
  }
  function pauseForSheet(){
    if(mode==='quick')setMode(quickOrigin,{paint:false});
    updateNavigation();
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
  byId('issues-tab').addEventListener('click', () => navigateReview('issues'));
  byId('drawings-tab').addEventListener('click', () => navigateReview('drawings'));
  byId('sheet-tab').addEventListener('click', () => navigateReview('sheet'));
  byId('submission-tab').addEventListener('click', () => navigateReview('submission'));
  byId('team-tab').addEventListener('click',()=>navigateReview('team'));
  byId('defer-warnings').addEventListener('change', () => repaint());
  quickButton.addEventListener('click',()=>navigateReview('quick'));
  function openQuickReview() {
    if(mode==='quick'||getBusy())return;
    rememberListSeverity();
    if(quickPaused){
      mode='quick';
      quickPaused=false;
      if(quickOrigin==='drawings'){
        const item=drawingQueue[drawingIndex];
        if(drawingQueueReady&&item){
          if(!openQuickDrawing(item))changeQuickDrawing(1);
          else resumeQuickCheck(false);
        }
      }else resumeQuickCheck(true);
      repaint();ui['review-workspace-tabs'].scrollIntoView({block:'start'});return;
    }
    if(!['drawings','issues'].includes(mode))setMode(lastListMode);
    quickOrigin=mode;
    quickFilters=activeFilters();
    if(mode==='issues'&&group!==null){
      const groupName=byId('groups').querySelector('[aria-pressed="true"]')?.textContent.replace(/ · \d+$/, '');
      if(groupName)quickFilters.push(['issueGroup',groupName]);
    }
    deferredWarningCount=0;deferredLayoutCount=0;
    if(mode==='drawings'){
      const scope=quickReviewScope(getQuickDrawings(),item=>item.selected,item=>item.available,item=>item.key);
      drawingQueue=scope.items;drawingIndex=-1;drawingQueueReady=false;
      quickScopeText=countLabel(drawingQueue.length,scope.selected?'selected drawing':'filtered drawing');
      mode='quick';changeQuickDrawing(1);
    }else{
      const scope=issueChoices();
      const marked=shown.filter(entry=>selection.has(entryKey(entry)));
      deferredLayoutCount=(marked.length?marked:shown).filter(deferredForLayout).length;
      deferredWarningCount=issueChoices(false).items.length-scope.items.length;
      quickScopeText=`${countLabel(groupIssuesByDrawing(scope.items).length,'drawing')} · ${countLabel(scope.items.length,scope.selected?'selected issue':'filtered issue')}`;
      mode='quick';startQueue(scope.items.map(entryKey));
    }
    repaint();
    byId('quick-note').tabIndex=-1;
    byId('quick-note').focus({preventScroll:true});
    ui['review-workspace-tabs'].scrollIntoView({block:'start'});
  }
  function exitQuickReview(){
    resetQuickCheck();
    quickPaused=false;
    mode=quickOrigin;
    filters.severity=listSeverities[quickOrigin];
    lastListMode=quickOrigin;
    drawingQueue=[];drawingIndex=-1;drawingQueueReady=false;
    repaint();byId(quickOrigin+'-tab').focus();
  }
  byId('quick-back').addEventListener('click',exitQuickReview);
  byId('quick-unassigned').addEventListener('click',()=>{exitQuickReview();ui['show-unassigned-layouts'].click();});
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
    const unverifiedWarnings=draft.filter(entry=>entry.severity==='warning'&&uncertainReading(entry.row,entry.issue.field)).length;
    byId('bulk-summary').textContent = `${draft.length} issues on ${new Set(draft.map(entry => entry.row)).size} sheets · ${scope}. Approving an issue does not mark the drawing reviewed or make the drawing set ready. ${allOpenWarnings(draft)?'Open warnings may be ignored, approved or rejected. Accepting a reading conflict records an exception, not a verified value.':''}${unverifiedWarnings?' '+countLabel(unverifiedWarnings,'unverified warning')+' will retain their original readings and the reason.':''}`;
    batchPage = 0; drawBatchPage();
    byId('bulk-reason').value = '';
    byId('bulk-outcome').value = '';
    byId('bulk-outcome').querySelector('[value=ignore]').disabled=!allOpenWarnings(draft);
    batchStatus('');
    byId('bulk-apply').disabled=false;
    confirmBatchReviewer=configureBatchReviewer(byId('bulk-reviewer'));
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
  function batchStatus(text, progress=false) {
    const status=byId('bulk-status');
    status.hidden=!text;status.textContent=text;
    status.dataset.state=progress?'saving':'error';
  }
  byId('bulk-form').addEventListener('invalid',event=>{
    batchStatus(event.target.id==='review-bulk-outcome'?'Choose an available decision.':'Enter a reason for this decision.');
  },true);
  byId('bulk-form').addEventListener('submit', async event => {
    event.preventDefault();
    if (applyingBatch) return;
    batchStatus('');
    try { confirmBatchReviewer(); }
    catch(error){batchStatus(error.message);return;}
    buildIndex();
    const keys = new Set(draft.map(entryKey));
    const current = lastEntries.filter(entry => keys.has(entryKey(entry)));
    const reason = byId('bulk-reason').value.trim();
    if (!reason) { batchStatus('Enter a reason for this decision.');byId('bulk-reason').focus(); return; }
    if (getBusy() || current.length !== draft.length || bulkReviewProblem(current) ||
        current.some(entry => draftSnapshots.get(entryKey(entry)) !== batchReviewSnapshot(entry))) {
      batchStatus('The selected issues changed. Cancel and preview the current selection again.');return;
    }
    const outcome = byId('bulk-outcome').value;
    if (!['approve', 'reject', 'ignore'].includes(outcome) || outcome==='ignore'&&!allOpenWarnings(current)) { batchStatus('Choose a decision.');byId('bulk-outcome').focus(); return; }
    const apply=byId('bulk-apply'),cancel=byId('bulk-cancel'),controls=[byId('bulk-outcome'),byId('bulk-reason'),...byId('bulk-reviewer').querySelectorAll('input,select')];
    const previous=controls.map(control=>control.disabled);
    applyingBatch = apply.disabled = cancel.disabled = true;
    controls.forEach(control=>control.disabled=true);
    const label=apply.textContent;apply.textContent='Saving…';batchStatus('Saving the previewed decisions…',true);
    try {
      if (saveBatch) { if (!(await saveBatch(current, outcome, reason))) throw new Error('The decisions could not be confirmed. Check your reviewer name and shared review status, then try again.'); }
      else for (const { row, issue } of current) save(row, issue, outcome, reason);
    } catch (error) { batchStatus(error.message || 'The decisions could not be confirmed.');return; }
    finally {
      applyingBatch = apply.disabled = cancel.disabled = false;apply.textContent=label;
      controls.forEach((control,index)=>control.disabled=previous[index]);
    }
    byId('bulk-dialog').close();
    selection.clear(); repaint(true);
    message(`${current.length} ${outcome === 'approve' ? 'exceptions approved' : outcome==='ignore'?'warnings ignored':'issues rejected'}. Reasons are saved in review and exports.`);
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
  return { render, updateNavigation, pauseForSheet, updateDrawingQuick, currentQuickDrawing:()=>quickOrigin==='drawings'?drawingQueue[drawingIndex]:null, nextQuickDrawing:()=>changeQuickDrawing(1), previewSimilar, drawingSlice, drawingFilterState, showDrawingFilterResults, drawingEmptyMessage, columnLayout, showsIssue, get mode() { return mode; }, setMode, resetPages, invalidate() { dirty = true; }, resetSession() { expandedDrawings.clear(); collapsedDrawings.clear(); rememberListSeverity(); mode = lastListMode = 'issues'; filters.severity=listSeverities.issues; drawingQueue = []; drawingIndex = -1; drawingQueueReady = false;quickPaused=false;resetQuickCheck();resetPages(); } };
}

