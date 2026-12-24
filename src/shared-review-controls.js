import { combinePackageNames, packageKey } from './drawing-manager-model.js';
import { editLiveTeam } from './review-team.js';
import { canReview, normaliseProfileTeam, roleLabel, validateTeam } from './team-model.js';
import { openIssues } from './review-decisions.js';
import { valueOf } from './checks.js';
import { pickSharedReviewFolder, publishSharedReview, readSharedReview, writeSharedReviewEvents,
  sharedDecisionKey, sharedSheetKey } from './shared-review.js';

const pageSize = 30;
const normal = value => String(value ?? '').trim().toLocaleLowerCase();
const short = (value, length = 120) => String(value ?? '').slice(0, length);
const node = (tag, text, className) => {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (className) element.className = className;
  return element;
};
function button(text, clicked, { disabled = false, pressed, className } = {}) {
  const element = node('button', text, className);
  element.type = 'button';
  element.disabled = disabled;
  if (pressed !== undefined) element.setAttribute('aria-pressed', String(pressed));
  element.addEventListener('click', clicked);
  return element;
}
function label(text, input) {
  const element = node('label', text, 'stack');
  element.append(input);
  return element;
}
function dropdown(values, selected, aria) {
  const control = node('select');
  if (aria) control.setAttribute('aria-label', aria);
  for (const [value, text] of values) control.append(new Option(text, value));
  control.value = selected;
  return control;
}
function remembered(pack) {
  try { return localStorage.getItem(`dcwizard.shared.reviewer.${pack.id}`) || ''; }
  catch { return ''; }
}
function remember(pack, name) {
  try { localStorage.setItem(`dcwizard.shared.reviewer.${pack.id}`, name); }
  catch { /* Optional convenience only. */ }
}
function rosterFor(state) {
  return state.team?.filter(member => member.active).map(member => member.id) ?? [state.pack.lead, ...state.pack.reviewers];
}
function memberName(state,id) {
  const member = state?.team?.find(person => person.id === id);
  return member ? member.name + (member.active ? '' : ' (inactive)') : id;
}
function errorText(error) {
  if (error?.name === 'NotAllowedError' || error?.name === 'SecurityError') {
    return 'The browser could not access that folder. Use a desktop browser with shared-folder read/write permission, or continue in Solo review.';
  }
  return error?.message || 'The shared folder could not be reached.';
}
function timeLabel(value) {
  if (!value) return 'Not synced yet';
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime()) ? `Last synced ${parsed.toLocaleTimeString()}` : 'Last sync time unavailable';
}
function eventCollection(brief) {
  return Array.isArray(brief.events) ? brief.events : Object.values(brief.events ?? {});
}
function lens(row) {
  return valueOf(row, 'number') || row.input.name;
}
function basisKey(event) {
  if (event.kind === 'correction') return sharedDecisionKey(event.sheetKey, event.issueKey ?? `field:${event.correction?.field}`);
  if (event.kind === 'confirm') return sharedDecisionKey(event.sheetKey, event.issueKey ?? 'confirm');
  return sharedDecisionKey(event.sheetKey, event.issueKey);
}
function displayEvent(event, state) {
  if (event.kind === 'team') return event.team.map(member => member.name + ' (' + roleLabel(member.role) + (member.active ? ')' : ', inactive)')).join(', ');
  if (event.kind === 'assign') return event.assignee ? `Assign to ${event.assigneeName ?? memberName(state,event.assignee)}` : 'Unassign';
  if (event.kind === 'correction') return `Correct ${event.correction?.field}: ${short(event.correction?.value)}`;
  if (event.kind === 'confirm') return event.confirmed ? 'Mark drawing reviewed' : 'Reopen';
  const decision = event.decision;
  return [decision?.outcome ?? event.kind, short(decision?.reason, 180)].filter(Boolean).join(' · ');
}

function chooseWorkspaceSwitch(save) {
  return new Promise(resolve => {
    const dialog = node('dialog');
    dialog.id = 'shared-workspace-switch';
    dialog.setAttribute('aria-labelledby', 'shared-workspace-switch-title');
    dialog.style.width = 'min(32rem, calc(100% - 2rem))';
    const title = node('h2', 'Switch to the shared review?');
    title.id = 'shared-workspace-switch-title';
    const status = node('p', '', 'hint');
    status.setAttribute('role', 'status');
    const actions = node('div', '', 'actions');
    const close = result => { if (dialog.open) dialog.close(result ? 'switch' : 'cancel'); };
    const cancel = button('Cancel', () => close(false));
    cancel.autofocus = true;
    const discard = button('Switch without saving', () => close(true));
    let saving = false;
    const saveAndSwitch = button('Save and switch', async () => {
      saving = true;
      cancel.disabled = discard.disabled = saveAndSwitch.disabled = true;
      status.textContent = 'Saving the review backup…';
      try {
        if (await save()) { close(true); return; }
        status.textContent = 'The review backup was not saved. It is still open.';
      } catch (error) {
        status.textContent = error?.message || 'The review backup could not be saved. It is still open.';
      } finally {
        saving = false;
        cancel.disabled = discard.disabled = saveAndSwitch.disabled = false;
        if (dialog.open) saveAndSwitch.focus();
      }
    }, {className: 'primary'});
    dialog.addEventListener('cancel', event => {
      event.preventDefault();
      if (!saving) close(false);
    });
    dialog.addEventListener('close', () => {
      const result = dialog.returnValue === 'switch';
      dialog.remove();
      resolve(result);
    }, {once:true});
    actions.append(cancel, discard, saveAndSwitch);
    dialog.append(title, node('p', 'Opening this shared review will replace the solo work currently on screen. Saving a separate recovery copy is optional; choose Switch without saving if you do not need the solo review.'),
      node('p', 'The review backup does not include the drawing PDFs. Keep the original files to reconnect them when you open it.', 'hint'), status, actions);
    document.body.append(dialog);
    dialog.showModal();
  });
}

/** Browser-only coordination. Reviewer identities are self-declared, not authenticated. */
export function createSharedReviewControls({
  mount, getSnapshot, restoreSnapshot, getRows, getRoster = () => [], getBusy = () => false,
  onChanged = () => {}, message = () => {}, canPublish = () => true,
  hasLocalWorkspace = () => getRows().length > 0, saveLocalWorkspace = async () => false,
}) {
  let state = null, actor = '', panel = '', working = false, problem = '', poll = null;
  let status, cancellation = 0, query = '', chosenPackage = '', assignee = '', page = 0;
  let draftRoster = [], publishingActor = '', lastRoster;
  let selection = new Set(), onlyMine = false;
  const supported = typeof globalThis.showDirectoryPicker === 'function';
  const canManage = () => canReview(state?.team,actor);
  const inScope = () => !state || canManage();
  const inView = row => inScope(row) && (!state || !onlyMine || state.assignments?.[sharedSheetKey(row)] === actor);
  const update = (scopeChanged = false) => onChanged(state, actor, { scopeChanged });
  const stateToken = state => JSON.stringify([
    state.pack.id, state.pack.version,
    eventCollection(state).map(event => event.id).sort(),
    (state.replacements??[]).map(record=>record.id).sort(),
    (state.held ?? []).map(item => item.event?.id ?? item.reason).sort(),
    (state.conflicts ?? []).map(item => item.key).sort(),
  ]);
  function setStatus() {
    if (!status) return;
    status.textContent = working ? 'Checking the shared folder…' : state ?
      [timeLabel(state.lastSyncedAt), problem && `Sync problem: ${problem}`].filter(Boolean).join(' · ') : problem;
    status.dataset.sync = problem ? 'error' : working ? 'pending' : state ? 'ok' : '';
  }
  function clearPoll() {
    if (poll !== null) globalThis.clearInterval(poll);
    poll = null;
  }
  function startPoll() {
    clearPoll();
    poll = globalThis.setInterval(() => {
      if (!document.hidden && state && !getBusy() && !working) void sync();
    }, 10_000);
  }
  async function inherit(next, name = '') {
    const persisted = remembered(next.pack);
    state = next;
    actor = rosterFor(next).includes(name || persisted) ? name || persisted : '';
    selection.clear(); onlyMine = false;
    problem = '';
    panel = canManage() ? 'assignments' : '';
    if (actor) remember(next.pack, actor);
    startPoll();
    update(true);
  }
  function scopeToken(record) {
    if (!record || !canReview(record.team,actor)) return '';
    return onlyMine ? 'mine:'+Object.keys(record.assignments ?? {}).filter(key=>record.assignments[key]===actor).sort().join('\n') : 'all-reviewers';
  }
  async function sync({ force = false, verify = false } = {}) {
    force ||= verify;
    if (!state || working || (!force && getBusy())) return false;
    const folder = state.folder;
    const before = stateToken(state), scopeBefore = scopeToken(state), couldManage = canManage(), hadProblem = Boolean(problem);
    const token = cancellation;
    working = true;
    setStatus();
    try {
      const next = await readSharedReview(folder, { verify: force });
      if (token !== cancellation) return false;
      if (next.pack.id !== state.pack.id || next.pack.version !== state.pack.version) {
        throw new Error('The shared drawing set changed in this folder. Reopen the shared review before recording any more decisions.');
      }
      const same = before === stateToken(next);
      state = next;
      if (actor && !rosterFor(next).includes(actor)) {
        actor = ''; panel = ''; selection.clear();
        remember(next.pack,'');
      }
      if (assignee && !rosterFor(next).includes(assignee)) assignee = '';
      if (couldManage !== canManage()) { panel = canManage() ? 'assignments' : ''; selection.clear(); }
      problem = '';
      working = false;
      if (!same || hadProblem) { update(scopeBefore !== scopeToken(next) || !actor); render(); }
      else setStatus();
      return true;
    } catch (error) {
      if (token === cancellation) {
        problem = errorText(error);
        working = false;
        if (!hadProblem) update();
        setStatus();
        if (force) message(problem);
      }
      return false;
    }
  }
  async function open() {
    if (working || getBusy()) return false;
    if (state) { message('Leave this shared review before opening another one.'); return false; }
    if (!supported) { message('This browser cannot open a shared review folder. Solo review is still available.'); return false; }
    working = true;
    problem = '';
    setStatus();
    try {
      const folder = await pickSharedReviewFolder();
      const next = await readSharedReview(folder);
      if (hasLocalWorkspace() && !await chooseWorkspaceSwitch(saveLocalWorkspace)) return false;
      if (getBusy()) { message('Wait for the current operation to finish before switching reviews.'); return false; }
      if (await restoreSnapshot(next.pack.snapshot) === false) return false;
      await inherit(next);
      message('Shared review opened. Choose your name and reconnect the source PDFs if needed.');
      return true;
    } catch (error) {
      if (error?.name !== 'AbortError') problem = errorText(error);
      return false;
    } finally { working = false; render(); if (problem) message(problem); }
  }
  function showPublish() {
    if (state || working || getBusy()) return;
    if (!supported) { message('This browser cannot write to a shared review folder. Keep using Solo review or try the approved desktop browser.'); return; }
    const check = canPublish();
    if (check !== true || !getRows().length) { message(typeof check === 'string' ? check : 'Load and extract drawings before publishing a shared review.'); return; }
    const roster = getRoster() || [];
    draftRoster = normaliseProfileTeam(roster);
    const reviewers = draftRoster.filter(person => person.active);
    publishingActor = reviewers.length === 1 ? reviewers[0].id : '';
    panel = 'publish';
    render();
    mount.querySelector('.shared-publish-edit')?.focus();
  }
  async function publish() {
    if (state || working || getBusy()) return false;
    const check = canPublish();
    if (check !== true || !getRows().length) {
      message(typeof check === 'string' ? check : 'Load and extract drawings before publishing.');
      return false;
    }
    const team = draftRoster.filter(person => person.active);
    try { validateTeam(team,{requireActive:true}); }
    catch (error) { message(error.message); return false; }
    const publisher = publishingActor;
    if (!canReview(team,publisher)) { message('Choose which reviewer is publishing this review.'); return false; }
    working = true;
    problem = '';
    setStatus();
    try {
      const folder = await pickSharedReviewFolder();
      const next = await publishSharedReview(folder, { snapshot: getSnapshot(), publisher, team });
      await inherit(next, publisher);
      message('Shared review published. Assign drawings, then colleagues can open this folder in DC Wizard.');
      return true;
    } catch (error) {
      if (error?.name !== 'AbortError') problem = errorText(error);
      return false;
    } finally { working = false; render(); if (problem) message(problem); }
  }
  function leave() {
    if (!state || working || getBusy()) return false;
    if (!globalThis.confirm('Leave this shared review? The shared folder will not change. The current view remains as an independent solo copy.')) return false;
    cancellation++;
    clearPoll();
    lastRoster = state.team;
    state = null; actor = ''; problem = ''; panel = ''; onlyMine = false;
    selection.clear();
    update(true);
    render();
    message('Shared review left. Any further reviews affect only this local copy.');
    return true;
  }
  function eventWithBasis(event, source = state) {
    if (event.kind === 'dismiss' || event.kind === 'team') return { ...event, actor };
    let current;
    if (event.kind === 'assign') current = source.assignmentEvents?.[event.sheetKey];
    else if (event.kind === 'correction') current = source.corrections?.[basisKey(event)] ?? source.corrections?.[event.sheetKey]?.[event.correction?.field];
    else if (event.kind === 'confirm') current = source.confirmations?.[event.sheetKey] ?? source.confirmations?.[basisKey(event)];
    else current = source.decisions?.[basisKey(event)];
    return {
      ...event,
      actor,
      basis: event.resolve ? null : event.basis !== undefined ? event.basis : current?.id ?? null,
      ...(event.kind !== 'assign' ? { assignmentBasis: event.assignmentBasis !== undefined ?
        event.assignmentBasis : source.assignmentEvents?.[event.sheetKey]?.id ?? null } : {}),
    };
  }
  async function batchWrite(events) {
    if (!state || !actor || !events.length || working || getBusy()) return false;
    const source = state, scopeBefore=scopeToken(source), couldManage = canManage(), hadProblem = Boolean(problem);
    const writes = events.map(event => eventWithBasis(event, source));
    if (!canManage()) {
      message('Choose an active reviewer before recording a decision.');
      return false;
    }
    working = true;
    problem = '';
    setStatus();
    let count = 0;
    try {
      count = (await writeSharedReviewEvents(source.folder, source.pack, writes)).length;
      const next = await readSharedReview(source.folder);
      if (next.pack.id !== source.pack.id || next.pack.version !== source.pack.version) {
        throw new Error('The drawing set changed while syncing. Reopen the shared review before continuing.');
      }
      state = next;
      if (actor && !rosterFor(next).includes(actor)) { actor = ''; remember(next.pack,''); }
      if (assignee && !rosterFor(next).includes(assignee)) assignee = '';
      if (couldManage !== canManage() || !actor) { panel = canManage() ? 'assignments' : ''; selection.clear(); }
      working = false;
      update(couldManage !== canManage() || !actor || scopeBefore !== scopeToken(next));
      render();
      return true;
    } catch (error) {
      working = false;
      const detail = errorText(error);
      problem = Array.isArray(error?.saved) ? detail : count ?
        `${count} of ${writes.length} files written; refresh to confirm the saved changes. ${detail}` : `No changes confirmed. ${detail}`;
      if (!hadProblem) update();
      render();
      message(problem);
      return false;
    }
  }
  const write = event => batchWrite([event]);

  function drawAssignments() {
    const box = node('section', '', 'register-note shared-assignments');
    box.append(node('h3', 'Assignments'),
      node('p', 'Assignments organise the work, but do not restrict access. Every active reviewer can review any drawing. Saved decisions stay on the drawing; wait for reviewers to sync before moving active work.', 'hint'));
    const rows = getRows();
    const options = combinePackageNames(rows.flatMap(row => Array.isArray(row.packages) ? row.packages : [])).sort();
    const scopePackage = chosenPackage === '@none' ? '@none' : options.find(name => packageKey(name) === packageKey(chosenPackage)) ?? '';
    const filtered = rows.filter(row => {
      const pack = row.packages ?? [];
      const name = [lens(row), row.input.name, valueOf(row, 'title'), ...(pack ?? []), memberName(state,state.assignments?.[sharedSheetKey(row)])].join(' ');
      return normal(name).includes(normal(query)) && (!scopePackage || (scopePackage === '@none' ? !pack.length : pack.some(label => packageKey(label) === packageKey(scopePackage))));
    });
    const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
    page = Math.min(page, pages - 1);
    const visible = filtered.slice(page * pageSize, (page + 1) * pageSize);
    const search = node('input'); search.type = 'search'; search.placeholder = 'Drawing number, title or reviewer';
    search.value = query;
    const packageFilter = dropdown([['','All packages'], ['@none','Unpackaged'], ...options.map(name => [name, name])], scopePackage, 'Package');
    const filters = node('div', '', 'actions');
    filters.append(label('Find drawings', search), label('Package', packageFilter));
    search.addEventListener('input', () => {
      const end = search.selectionStart;
      query = search.value; page = 0; selection.clear(); render();
      const newSearch = mount.querySelector('.shared-assignments input[type="search"]');
      newSearch?.focus(); newSearch?.setSelectionRange(end, end);
    });
    packageFilter.addEventListener('change', () => { chosenPackage = packageFilter.value; page = 0; selection.clear(); render(); });
    box.append(filters);
    const summary = node('p', `${filtered.length} drawings · ${selection.size} selected`, 'hint');
    const people = rosterFor(state);
    const workload = state.team.map(({id:name}) => {
      const drawings = rows.filter(row => state.assignments?.[sharedSheetKey(row)] === name);
      return `${memberName(state,name)}: ${drawings.length} drawings / ${drawings.reduce((n, row) => n + openIssues(row).length, 0)} open issues`;
    });
    box.append(node('p', workload.join(' · '), 'hint'));
    const moving = node('p', '', 'hint');
    moving.setAttribute('role', 'status');
    const updateMoving = () => {
      const overlap = [...selection].filter(key => state.assignments?.[key] && state.assignments[key] !== assignee).length;
      moving.textContent = overlap ? `${overlap} selected drawing${overlap === 1 ? ' is' : 's are'} already assigned to someone else.` : '';
    };
    updateMoving();
    const table = node('table'); const head = node('thead'); const header = node('tr');
    for (const text of ['Select', 'Drawing', 'Package', 'Open issues', 'Assigned to']) header.append(node('th', text));
    head.append(header); table.append(head);
    const body = node('tbody');
    for (const row of visible) {
      const key = sharedSheetKey(row);
      const entry = node('tr');
      const td = node('td');
      const checkbox = node('input'); checkbox.type = 'checkbox'; checkbox.checked = selection.has(key);
      checkbox.disabled = working; checkbox.setAttribute('aria-label', `Select ${lens(row)} page ${row.number}`);
      checkbox.addEventListener('change', () => {
        if (checkbox.checked) selection.add(key); else selection.delete(key);
        summary.textContent = `${filtered.length} drawings · ${selection.size} selected`;
        updateMoving();
        apply.disabled = working || !selection.size;
      });
      td.append(checkbox);
      entry.append(td, node('td', `${lens(row)} · page ${row.number}`), node('td', row.packages?.join(', ') || 'Unpackaged'),
        node('td', String(openIssues(row).length)), node('td', memberName(state,state.assignments?.[key]) || 'Unassigned'));
      body.append(entry);
    }
    table.append(body);
    const scroll = node('div', '', 'table-wrap'); scroll.append(table);
    if (visible.length) box.append(scroll); else box.append(node('p', 'No drawings match these filters.', 'hint'));
    const paginate = node('div', '', 'actions');
    paginate.append(button('Previous', () => { page--; render(); }, {disabled: !page}),
      node('span', `Page ${page + 1} of ${pages}`, 'hint'),
      button('Next', () => { page++; render(); }, {disabled: page + 1 >= pages}));
    box.append(paginate, summary, moving);
    if (!visible.length) return box;
    const action = node('div', '', 'actions');
    const selector = dropdown([['','Unassigned'], ...people.map(name => [name,memberName(state,name)])], assignee, 'Assign to');
    selector.disabled = working;
    selector.addEventListener('change', () => { assignee = selector.value; updateMoving(); });
    const apply = button('Assign selected', async () => {
      if (!selection.size) return;
      if (assignee && !rosterFor(state).includes(assignee)) return;
      const captured = [...selection].filter(key => (state.assignments?.[key] || '') !== assignee);
      if (!captured.length) { message('The selected drawings already have that assignment.'); return; }
      const overlap = captured.filter(key => state.assignments?.[key]).length;
      if ((captured.length > 1 || overlap) && !globalThis.confirm(
        `${assignee ? `Assign to ${memberName(state,assignee)}` : 'Remove assignment'} for ${captured.length} drawing${captured.length === 1 ? '' : 's'}?` +
        (overlap ? ` ${overlap} already assigned; existing decisions are kept. The previous reviewer will see the new assignment at the next sync.` : '')
      )) return;
      if (await batchWrite(captured.map(sheetKey => ({kind:'assign',sheetKey,assignee})))) {
        selection.clear(); render(); message(`Updated ${captured.length} drawing assignments.`);
      }
    }, { disabled: working || !selection.size, className: 'primary' });
    action.append(button('Select this page', () => { visible.forEach(row => selection.add(sharedSheetKey(row))); render(); }, {disabled: working}),
      button('Select all matching', () => { filtered.forEach(row => selection.add(sharedSheetKey(row))); render(); }, {disabled: working}),
      button('Clear selection', () => { selection.clear(); render(); }, {disabled: working}),
      label('Assign to', selector), apply);
    box.append(action);
    return box;
  }
  function drawConflicts() {
    const box = node('section', '', 'register-note shared-conflicts');
    const rows = new Map(getRows().map(row => [sharedSheetKey(row), row]));
    box.append(node('h3', 'Sync conflicts'));
    if (!state.conflicts?.length && !state.held?.length) box.append(node('p', 'No shared conflicts or held events.', 'hint'));
    for (const conflict of (state.conflicts ?? []).slice(0, 30)) {
      const row = rows.get(conflict.sheetKey);
      const area = node('div', '', 'register-note');
      let subject = '';
      try { subject = JSON.parse(conflict.issueKey)[1] || ''; } catch { /* Assignment or special field key. */ }
      area.append(node('strong', conflict.kind === 'team' ? 'Review team · conflicting edits' : `${row ? lens(row) : 'Unknown drawing'} · ${conflict.kind}`));
      if (subject) area.append(node('p', short(subject, 300), 'hint'));
      if(conflict.kind==='replacement'){
        area.append(node('p','Two reviewers uploaded different corrections. The previous drawing remains active. Use Upload corrected drawings and explicitly select the intended PDF to resolve this conflict.','hint'));
        for(const record of conflict.events)area.append(node('p',record.actorName+' · '+record.input.name+' · '+record.at,'hint'));
        box.append(area);continue;
      }
      for (const event of conflict.events) {
        const item = node('div', '', 'actions');
        const { kind, sheetKey, issueKey, decision, assignee, correction, confirmed, reviewBasis, team } = event;
        item.append(node('span', `${event.actorName ?? event.actor} · ${displayEvent(event,state)}`));
        if (canManage()) item.append(button('Keep this change', () => {
          if (!globalThis.confirm(`Resolve this conflict using ${event.actorName ?? event.actor}'s change?`)) return;
          void write({ kind, sheetKey, issueKey, decision, assignee, correction, confirmed, reviewBasis, team,
            resolve: conflict.events.map(tip => tip.id) });
        }, { disabled: working }));
        area.append(item);
      }
      box.append(area);
    }
    if (state.held?.length) {
      box.append(node('h4', `Held events (${state.held.length})`));
      box.append(node('p', 'Held changes were not applied. Recheck the drawing and record a new decision if appropriate. Dismissing a held action clears the warning, not the drawing issue; the action and dismissal remain in the audit.', 'hint'));
      for (const { event, reason } of state.held.slice(0, 30)) {
        const row = event && rows.get(event.sheetKey);
        const item = node('div', '', 'register-note');
        const heading = [row ? lens(row) : 'Shared review', event?.actorName ?? event?.actor, reason].filter(Boolean).join(' · ');
        item.append(node('strong', heading));
        if (event) item.append(node('p', displayEvent(event,state), 'hint'));
        if (canManage() && event?.kind !== 'dismiss' && /^[a-z0-9][a-z0-9-]{7,79}$/.test(event?.id ?? '')) {
          const explanation = node('input');
          explanation.type = 'text';
          explanation.maxLength = 1000;
          explanation.placeholder = 'Why should this held action be dismissed?';
          const dismiss = button('Dismiss held action', async () => {
            const note = explanation.value.trim();
            if (!note) return;
            if (await write({kind:'dismiss',sheetKey:row ? event.sheetKey : '',heldEventId:event.id,reason:note})) {
              message('Held action dismissed. The original action and your reason remain in the shared audit.');
            }
          }, {disabled:true});
          explanation.disabled = working;
          explanation.addEventListener('input', () => { dismiss.disabled = working || !explanation.value.trim(); });
          const actions = node('div', '', 'actions');
          actions.append(label('Dismissal reason (required)', explanation), dismiss);
          item.append(actions);
        }
        box.append(item);
      }
    }
    return box;
  }
  function render() {
    if (!mount) return;
    const tools = node('div', '', 'actions');
    const body = node('div', '', 'shared-review-body');
    status = node('p', '', 'hint');
    status.setAttribute('role', 'status');
    if (!state) {
      tools.append(button('Share this review', showPublish, {disabled: working || getBusy()}),
        button('Open shared review', () => void open(), {disabled: working || getBusy()}));
      if (panel === 'publish') {
        const details = node('section', '', 'register-note');
        details.append(node('h3', 'Publish shared review'),
          node('p', 'Choose a shared project folder that does not already contain a shared review. Existing solo decisions carry over. Names are self-declared, not verified sign-in.', 'hint'));
        const reviewers = draftRoster.filter(person => person.active);
        const editTeam = button('Team for this review', () => editLiveTeam({
          team:draftRoster, publishing:true,
          onSave(value) {
            draftRoster = value;
            const active = value.filter(person => person.active);
            if (!canReview(value,publishingActor)) publishingActor = active.length === 1 ? active[0].id : '';
            render();
          },
          onClose:() => mount.querySelector('.shared-publish-edit')?.focus(),
        }), {disabled:working,className:'shared-publish-edit'});
        const chooseReviewer = dropdown([['','Choose a reviewer'],...reviewers.map(person => [person.id,person.name])],publishingActor,'Publishing as');
        chooseReviewer.disabled = working || !reviewers.length;
        const publishButton = button('Choose folder & publish', () => void publish(), { disabled: working || !publishingActor, className:'primary' });
        chooseReviewer.addEventListener('change', () => { publishingActor = chooseReviewer.value; publishButton.disabled = working || !publishingActor; });
        const actions = node('div', '', 'actions');
        actions.append(editTeam,publishButton,button('Cancel', () => { panel = ''; render(); }, {disabled:working}));
        details.append(node('p', reviewers.length ? `${reviewers.length} active ${reviewers.length === 1 ? 'reviewer' : 'reviewers'} · Equal capabilities` :
          'Add at least one reviewer before publishing.', 'hint'),label('Publishing as (self-declared)',chooseReviewer),actions);
        body.append(details);
      }
    } else {
      const names = rosterFor(state);
      const choose = dropdown([['','Choose your name'], ...names.map(name => [name, memberName(state,name)])], actor, 'Reviewing as');
      choose.disabled = working;
      choose.addEventListener('change', () => {
        actor = choose.value; remember(state.pack, actor); panel = canManage() ? 'assignments' : ''; onlyMine = false;
        selection.clear(); update(true); render();
      });
      tools.append(node('strong', canManage() ? onlyMine ? 'Shared review · My assigned drawings' : 'Shared review · All drawings' : 'Shared review'),
        label('Reviewing as (self-declared)', choose),
        button('Refresh now', () => void sync({force:true}), {disabled:working || getBusy()}),
        button('Leave shared review', leave, {disabled:working || getBusy()}));
      const name = state.pack.snapshot.profileName || state.folder?.name || 'Shared drawing set';
      const mine = canManage() ? ' · ' + getRows().filter(row=>state.assignments?.[sharedSheetKey(row)]===actor).length + ' assigned to you' : '';
      body.append(node('p', `${name} · drawing set v${state.pack.version}${mine}`, 'hint'));
      if (!actor) body.append(node('p', 'Choose your name to review and assign drawings. All active reviewers have the same permissions.', 'hint'));
      else if (onlyMine) body.append(node('p','My assigned drawings filters the review and working exports only. Final QA and submission completion always verify the complete drawing set.','hint'));
      if (canManage()) tools.append(button(onlyMine ? 'Show all drawings' : 'My assigned drawings', ()=>{
        onlyMine=!onlyMine; selection.clear(); update(true); render();
      },{pressed:onlyMine,disabled:working||getBusy()}));
      if (canManage()) tools.append(button('Assignments', () => { panel = panel === 'assignments' ? '' : 'assignments'; render(); },
        {pressed:panel === 'assignments', disabled:working}));
      if (actor) tools.append(button('Team members', () => {
        const source = state;
        const conflict = source.conflicts.some(item => item.kind === 'team');
        editLiveTeam({team:source.team, readOnly:!canManage() || conflict,
          async onSave(team) {
            if (JSON.stringify(team) === JSON.stringify(source.team)) return true;
            const updated = await write({kind:'team',sheetKey:'',team,basis:source.teamHead?.id ?? null});
            if (updated) message('Shared review team saved.');
            return updated;
          },
        });
      }, {disabled:working}));
      if (actor) tools.append(button(`Sync conflicts (${(state.conflicts?.length || 0) + (state.held?.length || 0)})`,
        () => { panel = panel === 'conflicts' ? '' : 'conflicts'; render(); }, {pressed:panel === 'conflicts',disabled:working}));
      if (panel === 'assignments' && canManage()) body.append(drawAssignments());
      if (panel === 'conflicts' && actor) body.append(drawConflicts());
    }
    // Secondary shared-review actions belong together rather than forming a long button row.
    const sharedMenu = document.createElement('details');
    sharedMenu.className = 'review-action-menu shared-review-menu';
    sharedMenu.open = Boolean(mount.querySelector('.shared-review-menu')?.open);
    const menuHeading = node('summary', state ? 'Shared review actions' : 'Shared review');
    const menuBody = node('div', '', 'review-menu-body');
    const candidates = [...tools.querySelectorAll('button')].filter(b =>
      !state || /^(Leave shared review|Team members|Sync conflicts|Assignments)/.test(b.textContent));
    if (candidates.length) {
      candidates[0].before(sharedMenu);
      sharedMenu.append(menuHeading, menuBody);
      menuBody.append(...candidates);
      menuBody.addEventListener('click', event => {
        if (event.target.closest('button') && !event.target.closest('button').disabled) sharedMenu.open = false;
      }, {capture:true});
    }
    mount.replaceChildren(tools, status, body);
    setStatus();
  }
  return {
    render, open, publish: showPublish, leave, sync, inScope, inView, write, batchWrite, writeMany: batchWrite,
    get lastRoster() { return lastRoster; }, get active() { return Boolean(state); }, get state() { return state; }, get actor() { return actor; },
    get onlyMine() { return onlyMine; }, get canManage() { return canManage(); }, get isLead() { return canManage(); }, get actorName() { return memberName(state,actor); }, get isSynced() { return Boolean(state?.lastSyncedAt && !problem && !working); },
    get lastError() { return problem; }, get working() { return working; },
  };
}
