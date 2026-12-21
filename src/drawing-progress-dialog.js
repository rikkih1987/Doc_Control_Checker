// Rendering only: the controller owns progress, cancellation and which rows can be reviewed.
const dialogs = new WeakMap();
const stageText = {
  done: ['Loaded', 'Extracted', 'Checked'],
  active: ['Loading', 'Extracting', 'Checking'],
  waiting: ['Waiting', 'Waiting', 'Waiting'],
  failed: ['Failed', 'Failed', 'Failed'],
  skipped: ['Skipped', 'Skipped', 'Skipped'],
  notRun: ['Not run', 'Not run', 'Not run'],
};
const keys = ['loaded', 'extraction', 'checked'];
const filterChoices = [['all', 'All'], ['processing', 'Still processing'], ['failed', 'Skipped or failed']];
const isFailed = item => item.failed ?? ( keys.some(key => ['failed','skipped'].includes(item[key])) || ['error','excluded'].includes(item.kind) || item.failed === true || item.skipped === true);
const isProcessing = item => item.processing ?? ( !isFailed(item) && (keys.some(key => ['active','waiting'].includes(item[key])) || item.processing === true));
const normalise = value => String(value ?? '').normalize('NFKC').trim().toLowerCase();
const scopeIncludes = {
  all: () => true,
  processing: isProcessing,
  failed: isFailed,
};

export function selectDrawingProgress(items, {filter = 'all', query = '', page = 0} = {}) {
  const words = normalise(query).split(/\s+/).filter(Boolean);
  const counts = {all:items.length, processing:0, failed:0};
  const matching = [];
  for (const item of items) {
    const failed = isFailed(item), processing = isProcessing(item);
    if (failed) counts.failed++;
    if (processing) counts.processing++;
    if (!(scopeIncludes[filter] ?? scopeIncludes.all)(item)) continue;
    if (words.length) {
      const searchable = normalise([item.name, item.page != null ? 'Page ' + item.page : '', item.result, item.reason].join(' '));
      if (!words.every(word => searchable.includes(word))) continue;
    }
    matching.push(item);
  }
  const pages = Math.max(1, Math.ceil(matching.length / 50));
  const at = Math.min(pages - 1, Math.max(0, Number.isInteger(page) ? page : 0));
  return {counts, total:matching.length, page:at, pages, entries:matching.slice(at * 50, at * 50 + 50)};
}

function buildDialog(dialog) {
  const doc = dialog.ownerDocument;
  const el = (tag, text = '', className = '') => {
    const node = doc.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  const button = (label, action) => {
    const node = el('button', label);
    node.type = 'button';
    node.addEventListener('click', action);
    return node;
  };
  const root = el('section', '', 'drawing-progress-content');
  const state = {items:[], filter:'all', page:0, rows:new Map()};
  const header = el('header', '', 'drawing-progress-header');
  const title = el('h2', 'Drawing progress');
  if (dialog.id) {
    title.id = dialog.id + '-title';
    dialog.setAttribute('aria-labelledby', title.id);
  } else dialog.setAttribute('aria-label', 'Drawing progress');
  const close = button('Close', () => dialog.close());
  header.append(title, close);
  const intro = el('p', 'Loaded, Extracted and Checked show what the tool has done. QA result shows what those checks found. A drawing can be checked and still need review.', 'hint');
  const controls = el('div', '', 'drawing-progress-controls');
  const filters = el('div', '', 'actions drawing-progress-filters');
  filters.setAttribute('role', 'group');
  filters.setAttribute('aria-label', 'Drawing progress filters');
  const filterButtons = filterChoices.map(([id, name]) => {
    const node = button(name, () => { state.filter = id; state.page = 0; repaint(); });
    filters.append(node);
    return [id, name, node];
  });
  const searchLabel = el('label', 'Search drawings', 'stack');
  const search = el('input');
  search.type = 'search';
  search.placeholder = 'Filename, page, result or reason';
  search.addEventListener('input', () => { state.page = 0; repaint(); });
  searchLabel.append(search);
  controls.append(filters, searchLabel);
  const count = el('p', '', 'hint drawing-progress-count');
  count.setAttribute('role', 'status');
  const scroll = el('div', '', 'table-wrap drawing-progress-table-wrap');
  const table = el('table', '', 'drawing-progress-table');
  const headerRow = table.createTHead().insertRow();
  for (const label of ['Drawing', 'Loaded', 'Extracted', 'Checked', 'QA result']) {
    const th = el('th', label);
    th.scope = 'col';
    headerRow.append(th);
  }
  const body = table.createTBody();
  scroll.append(table);
  const empty = el('p', '', 'hint');
  const nav = el('div', '', 'actions drawing-progress-pagination');
  const prev = button('Previous', () => { state.page--; repaint(); });
  const next = button('Next', () => { state.page++; repaint(); });
  const pageLabel = el('span');
  nav.append(prev, pageLabel, next);
  root.append(header, intro, controls, count, scroll, empty, nav);
  dialog.replaceChildren(root);

  const updateText = (node, value) => {
    if (node.textContent !== value) node.textContent = value;
  };
  function rowEntry() {
    const tr = el('tr');
    const td = tr.insertCell();
    const disclosure = el('details');
    const summary = el('summary');
    const reason = el('p', '', 'hint');
    const review = button('Open in Review', () => {
      if (entry.item.row && state.onReview) state.onReview(entry.item);
    });
    const entry = {tr, disclosure, summary, reason, review, stages:keys.map(() => tr.insertCell()), result:tr.insertCell()};
    disclosure.append(summary, reason, review); td.append(disclosure);
    return entry;
  }
  function updateRow(entry, item) {
    entry.item = item;
    const drawing = String(item.name ?? 'Unnamed drawing');
    updateText(entry.summary, drawing + (item.page != null ? ' · Page ' + item.page : ''));
    updateText(entry.reason, String(item.reason || 'No additional details recorded.'));
    entry.review.hidden = !item.row || !state.onReview;
    keys.forEach((key, i) => {
      const status = Object.hasOwn(stageText, item[key]) ? item[key] : 'notRun';
      entry.stages[i].dataset.stage = status;
      updateText(entry.stages[i], stageText[status][i]);
    });
    entry.result.dataset.result = ['pass','warning','error','pending','excluded'].includes(item.kind) ? item.kind : '';
    updateText(entry.result, String(item.result || 'Not checked'));
  }
  function repaint() {
    const scope = selectDrawingProgress(state.items, {filter:state.filter, query:search.value, page:state.page});
    state.page = scope.page;
    for (const [id, name, node] of filterButtons) {
      node.setAttribute('aria-pressed', String(state.filter === id));
      updateText(node, name + ' · ' + scope.counts[id]);
    }
    const start = 50 * scope.page;
    updateText(count, scope.total ? `Showing ${start + 1}–${start + scope.entries.length} of ${scope.total}` : '0 drawings shown');
    updateText(pageLabel, `Page ${scope.page + 1} of ${scope.pages}`);
    prev.disabled = scope.page === 0;
    next.disabled = scope.page + 1 >= scope.pages;
    empty.hidden = Boolean(scope.total);
    scroll.hidden = !scope.total;
    updateText(empty, state.items.length ? 'No drawings match this view.' : 'No drawing progress to show yet.');

    const nextRows = new Map();
    for (const [index, item] of scope.entries.entries()) {
      const key = String(item.id ?? JSON.stringify([item.name,item.page])) + '\0' + (item.id == null ? index : '');
      const entry = state.rows.get(key) ?? rowEntry();
      updateRow(entry, item);
      nextRows.set(key, entry);
    }
    for (const [key, entry] of state.rows) if (!nextRows.has(key)) entry.tr.remove();
    // Do not reinsert unchanged rows: keep expanded details and focused controls during live updates.
    [...nextRows.values()].forEach(({tr}, i) => {
      if (body.children[i] !== tr) body.insertBefore(tr, body.children[i] ?? null);
    });
    state.rows = nextRows;
  }

  state.update = (items, options) => {
    if (!dialog.open) {
      state.filter = Object.hasOwn(scopeIncludes, options.initialFilter) ? options.initialFilter : 'all';
      state.page = 0;
      search.value = '';
      for (const entry of state.rows.values()) entry.disclosure.open = false;
    }
    state.items = items;
    state.onReview = options.onReview;
    repaint();
  };
  dialogs.set(dialog, state);
  return state;
}

/** Refresh visible progress. Call before opening to apply initialFilter; call while open to preserve it. */
export function renderDrawingProgressDialog(dialog, {items = [], initialFilter = 'all', onReview} = {}) {
  (dialogs.get(dialog) ?? buildDialog(dialog)).update(items, {initialFilter,onReview});
}
