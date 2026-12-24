import { usableFolder } from './recent-workspaces.js';
import { assignmentWorkload, filterAssignmentRows, unassignedFilter } from './assignment-workload.js';
import { combinePackageNames, packageKey } from './drawing-manager-model.js';
import { editLiveTeam } from './review-team.js';
import { canReview, normaliseProfileTeam, roleLabel, validateTeam } from './team-model.js';
import { openIssues } from './review-decisions.js';
import { valueOf } from './checks.js';
import { pickSharedReviewFolder, publishSharedReview, readSharedReview, writeSharedReviewEvents,
  sharedDecisionKey, sharedSheetKey } from './shared-review.js';

const pageSize = 30;
const assignmentCollator=new Intl.Collator('en-GB',{numeric:true,sensitivity:'base'});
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
  mount, teamMount, showTeam = () => {}, teamVisible = () => false, getSnapshot, restoreSnapshot, getRows, getRoster = () => [], getBusy = () => false,
  onChanged = () => {}, onSyncStatus = () => {}, onOpened = async () => {}, message = () => {}, canPublish = () => true,
  hasLocalWorkspace = () => getRows().length > 0, saveLocalWorkspace = async () => false,
}) {
  let state = null, actor = '', panel = '', working = false, problem = '', poll = null;
  let status, cancellation = 0, query = '', chosenPackage = '', assignee = '', page = 0, chosenPerson='', chosenIssues='';
  let draftRoster = [], publishingActor = '', lastRoster;
  let selection = new Set(), onlyMine = false;
  const supported = typeof globalThis.showDirectoryPicker === 'function';
  const canManage = () => canReview(state?.team,actor);
  const inScope = () => !state || canManage();
  const inView = row => inScope(row) && (!state || !onlyMine || state.assignments?.[sharedSheetKey(row)] === actor);
  const update = (scopeChanged = false) => onChanged(state, actor, { scopeChanged });
  const stateToken = state => JSON.stringify([
    state.pack.id, state.pack.version, state.projectLink?.projectPin??null, (state.projectLinks??[]).map(record=>record.id).sort(), state.projectLinkConflict??false,
    eventCollection(state).map(event => event.id).sort(),
    (state.replacements??[]).map(record=>record.id).sort(),
    (state.held ?? []).map(item => item.event?.id ?? item.reason).sort(),
    (state.conflicts ?? []).map(item => item.key).sort(),
  ]);
  function setStatus() {
    onSyncStatus();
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
    selection.clear(); onlyMine = false;query=chosenPackage=chosenPerson=chosenIssues=assignee='';page=0;
    problem = '';
    panel = '';
    if (actor) remember(next.pack, actor);
    startPoll();
    update(true);
    try {await onOpened(next);}catch{/* Recents must never block a valid shared review. */}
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
      if (couldManage !== canManage()) { panel = ''; selection.clear(); }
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
  async function open(recent=null, chooseFolder=false) {
    if (working || getBusy()) return false;
    if (state) { message('Leave this shared review before opening another one.'); return false; }
    if (!supported) { message('This browser cannot open a shared review folder. Solo review is still available.'); return false; }
    working = true;
    problem = '';
    setStatus();
    try {
      const folder = (!chooseFolder&&recent ? await usableFolder(recent.folder,'readwrite') : null) ?? await pickSharedReviewFolder();
      const next = await readSharedReview(folder);
      if(recent&&next.pack.id!==recent.id)throw new Error('This folder contains a different shared review. Choose the original folder for “'+recent.name+'”, or use Open shared review for another submission.');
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
      if (couldManage !== canManage() || !actor) { panel = ''; selection.clear(); }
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
  function setOnlyMine(value){if(!canManage()||working||getBusy())return;onlyMine=Boolean(value);selection.clear();update(true);render();}

  function editTeam() {
    const source=state;
    if(!source||!actor)return;
    const conflict=source.conflicts.some(item=>item.kind==='team');
    editLiveTeam({team:source.team,readOnly:!canManage()||conflict,
      async onSave(team){
        if(JSON.stringify(team)===JSON.stringify(source.team))return true;
        const updated=await write({kind:'team',sheetKey:'',team,basis:source.teamHead?.id??null});
        if(updated)message('Shared review team saved.');
        return updated;
      },
    });
  }
  function renderTeam() {
    if(!teamMount)return;
    if(!teamVisible()){teamMount.replaceChildren();return;}
    if(!state||!canManage()){
      teamMount.replaceChildren(node('p','Choose your reviewer name in the shared review bar to view the team and its assignments.','register-note'));
      return;
    }
    teamMount.replaceChildren(drawAssignments(),...(panel==='conflicts'?[drawConflicts()]:[]));
  }
  function drawAssignments() {
    const box=node('section','','shared-assignments team-assignments-workbench');
    const overview=node('div','','team-assignment-heading');
    const intro=node('div');intro.append(node('h3','Team & drawing assignments'),node('p','Manage responsibility across this submission. Every active reviewer retains full review permissions. Assignments never restrict access.','hint'));
    const buttons=node('div','','actions');
    buttons.append(button('Manage team',editTeam,{disabled:working||getBusy()}));
    const conflicts=(state.conflicts?.length||0)+(state.held?.length||0);
    if(conflicts)buttons.append(button('Sync conflicts ('+conflicts+')',()=>{panel=panel==='conflicts'?'':'conflicts';renderTeam();},{pressed:panel==='conflicts'}));
    overview.append(intro,buttons);box.append(overview);
    const rows=getRows(), workload=assignmentWorkload(rows,state.assignments,state.team);
    const counts=node('div','','team-workload-metrics');
    const metric=(label,value,tone,click,pressed)=>{const item=button('',click,{pressed,className:'team-workload-metric'});item.dataset.tone=tone;item.append(node('strong',value.toLocaleString('en-GB')),node('span',label));return item;};
    const reset=()=>{query=chosenPackage=chosenPerson=chosenIssues='';page=0;selection.clear();renderTeam();};
    const choosePerson=id=>{chosenPerson=id;page=0;selection.clear();renderTeam();};
    counts.append(metric('Total drawings',workload.total,'neutral',reset,!chosenPerson&&!chosenIssues&&!chosenPackage&&!query),
      metric('Assigned',workload.assigned,'ready',()=>choosePerson('@assigned'),chosenPerson==='@assigned'),
      metric('Unassigned',workload.unassigned.drawings,'warning',()=>choosePerson(unassignedFilter),chosenPerson===unassignedFilter),
      metric('Drawings with open issues',workload.openDrawings,'issue',()=>{chosenIssues='open';page=0;selection.clear();renderTeam();},chosenIssues==='open'));
    box.append(counts);
    const options=combinePackageNames(rows.flatMap(row=>Array.isArray(row.packages)?row.packages:[])).sort();
    const scopePackage=chosenPackage==='@none'?'@none':options.find(name=>packageKey(name)===packageKey(chosenPackage))??'';
    const people=rosterFor(state),allPeople=[...workload.byPerson.keys()];
    if(chosenPerson&&!['@assigned',unassignedFilter,...allPeople].includes(chosenPerson))chosenPerson='';
    const filtered=filterAssignmentRows(workload.items,{query,packageName:scopePackage,assignee:chosenPerson==='@assigned'?'':chosenPerson,issueFilter:chosenIssues},id=>memberName(state,id)||'Unassigned').filter(item=>chosenPerson!=='@assigned'||item.assignee).sort((a,b)=>assignmentCollator.compare(lens(a.row),lens(b.row))||a.row.number-b.row.number);
    const eligible=new Set(filtered.map(item=>item.key));
    for(const key of selection)if(!eligible.has(key))selection.delete(key);
    const pages=Math.max(1,Math.ceil(filtered.length/pageSize));page=Math.min(page,pages-1);
    const visible=filtered.slice(page*pageSize,(page+1)*pageSize);
    const layout=node('div','','team-assignment-layout'), tablePane=node('div','','team-assignment-table-pane'), sidebar=node('aside','','team-reviewer-sidebar');
    const search=node('input');search.type='search';search.placeholder='Drawing number, title or filename';search.value=query;
    const packageFilter=dropdown([['','All packages'],['@none','Unpackaged'],...options.map(name=>[name,name])],scopePackage,'Package');
    const personFilter=dropdown([['','All reviewers'],['@assigned','All assigned'],[unassignedFilter,'Unassigned'],...allPeople.map(name=>[name,memberName(state,name)])],chosenPerson,'Assignee filter');
    const issueFilter=dropdown([['','All drawings'],['open','Open issues only'],['clear','No open issues']],chosenIssues,'Open issues filter');
    const filters=node('div','','team-assignment-filters');
    filters.append(label('Search drawings',search),label('Package',packageFilter),label('Assignee',personFilter),label('Open issues',issueFilter),button('Reset',reset));
    search.addEventListener('input',()=>{
      const end=search.selectionStart;query=search.value;page=0;selection.clear();renderTeam();
      const next=teamMount.querySelector('.team-assignment-filters input[type=search]');next?.focus();next?.setSelectionRange(end,end);
    });
    packageFilter.addEventListener('change',()=>{chosenPackage=packageFilter.value;page=0;selection.clear();renderTeam();});
    personFilter.addEventListener('change',()=>choosePerson(personFilter.value));
    issueFilter.addEventListener('change',()=>{chosenIssues=issueFilter.value;page=0;selection.clear();renderTeam();});
    tablePane.append(filters);
    const summary=node('strong','','team-selection-count');summary.setAttribute('role','status');
    const moving=node('p','','hint team-assignment-moving');moving.setAttribute('role','status');
    const locked=working||getBusy();
    const selector=dropdown([['','Unassigned'],...people.map(name=>[name,memberName(state,name)])],assignee,'Assign to');
    selector.disabled=locked;
    selector.addEventListener('change',()=>{assignee=selector.value;updateSelection();});
    const apply=button('Assign selected',async()=>{
      if(!selection.size||working||getBusy()||assignee&&!rosterFor(state).includes(assignee))return;
      const captured=[...selection].filter(key=>(state.assignments?.[key]||'')!==assignee);
      if(!captured.length){message('The selected drawings already have that assignment.');return;}
      const overlap=captured.filter(key=>state.assignments?.[key]).length;
      if((captured.length>1||overlap)&&!globalThis.confirm(
        `${assignee?`Assign to ${memberName(state,assignee)}`:'Remove assignment'} for ${captured.length} drawing${captured.length===1?'':'s'}?`+
        (overlap?` ${overlap} already assigned; existing decisions are kept. The previous reviewer will see the new assignment at the next sync.`:'')))return;
      if(await batchWrite(captured.map(sheetKey=>({kind:'assign',sheetKey,assignee})))){selection.clear();renderTeam();message(`Updated ${captured.length} drawing assignments.`);}
    },{disabled:locked||!selection.size,className:'primary'});
    const all=button('Select all matching',()=>{filtered.forEach(({key})=>selection.add(key));renderTeam();},{disabled:locked||!filtered.length});
    const selectPage=button('Select this page',()=>{visible.forEach(({key})=>selection.add(key));renderTeam();},{disabled:locked||!visible.length});
    const clear=button('Clear selection',()=>{selection.clear();renderTeam();},{disabled:locked||!selection.size});
    const actions=node('div','','team-assignment-actions'),selectActions=node('div','','actions'),assignActions=node('div','','actions');
    selectActions.append(summary,selectPage,all,clear);assignActions.append(label('Assign to',selector),apply);actions.append(selectActions,assignActions);tablePane.append(actions,moving);
    const table=node('table'),head=node('thead'),header=node('tr'),body=node('tbody');
    const pageCheck=node('input');pageCheck.type='checkbox';pageCheck.setAttribute('aria-label','Select all drawings on this page');pageCheck.disabled=locked||!visible.length;
    pageCheck.addEventListener('change',()=>{for(const item of visible)pageCheck.checked?selection.add(item.key):selection.delete(item.key);renderTeam();});
    const checkHead=node('th');checkHead.append(pageCheck);header.append(checkHead);
    for(const name of ['Drawing number','Drawing title','Package','Assignee','Open issues'])header.append(node('th',name));
    head.append(header);table.append(head);
    for(const {row,key,assignee:owner,issueCount} of visible){
      const entry=node('tr');entry.classList.toggle('team-selected',selection.has(key));
      const td=node('td'),checkbox=node('input');checkbox.type='checkbox';checkbox.checked=selection.has(key);checkbox.disabled=locked;
      checkbox.setAttribute('aria-label',`Select ${lens(row)} page ${row.number}`);
      checkbox.addEventListener('change',()=>{if(checkbox.checked)selection.add(key);else selection.delete(key);entry.classList.toggle('team-selected',checkbox.checked);updateSelection();});
      td.append(checkbox);
      const drawing=node('td');drawing.append(node('strong',lens(row)),node('small',`Page ${row.number} · ${row.input.name}`,'hint'));
      const assignment=node('td'),badge=node('span',memberName(state,owner)||'Unassigned','team-assignment-badge');badge.dataset.tone=owner?'ready':'warning';assignment.append(badge);
      const issue=node('td'),issueBadge=node('span',issueCount?issueCount+' open':'No open issues','team-assignment-badge');issueBadge.dataset.tone=issueCount?'warning':'neutral';issue.append(issueBadge);
      entry.append(td,drawing,node('td',valueOf(row,'title')||'—'),node('td',row.packages?.join(', ')||'Unpackaged'),assignment,issue);body.append(entry);
    }
    table.append(body);
    const scroll=node('div','','table-wrap team-assignment-table');scroll.append(table);
    if(visible.length)tablePane.append(scroll);else tablePane.append(node('p','No drawings match these filters. Reset filters to see the full team workload.','register-note'));
    function updateSelection(){
      summary.textContent=`${selection.size} selected`;apply.disabled=locked||!selection.size;clear.disabled=locked||!selection.size;
      const overlap=[...selection].filter(key=>state.assignments?.[key]&&state.assignments[key]!==assignee).length;
      moving.textContent=overlap?`${overlap} selected drawing${overlap===1?' is':'s are'} already assigned to someone else.`:'';
      moving.hidden=!overlap;
      pageCheck.checked=visible.length>0&&visible.every(({key})=>selection.has(key));
      pageCheck.indeterminate=!pageCheck.checked&&visible.some(({key})=>selection.has(key));
    }
    updateSelection();
    const paginate=node('div','','team-assignment-pagination');
    paginate.append(node('span',`${visible.length? page*pageSize+1:0}–${Math.min((page+1)*pageSize,filtered.length)} of ${filtered.length} drawings · ${pages} page${pages===1?'':'s'}`,'hint'));
    const paginationButtons=node('div','','actions');
    paginationButtons.append(button('‹ Previous',()=>{page--;renderTeam();},{disabled:!page}),button('Next ›',()=>{page++;renderTeam();},{disabled:page+1>=pages}));
    paginate.append(paginationButtons);tablePane.append(paginate,node('p','Your personal review filter does not change this full-team assignment register. Assignment changes preserve all saved review decisions.','hint'));
    sidebar.append(node('h3','Review team'),node('p','Select a reviewer to view their assigned drawings. All active reviewers have equal permissions.','hint'));
    for(const id of allPeople){
      const counts=workload.byPerson.get(id);
      const item=button('',()=>choosePerson(id),{pressed:chosenPerson===id,className:'team-reviewer-row'});
      const identity=node('div');identity.append(node('strong',memberName(state,id)+(id===actor?' · You':'')),node('small',counts.openDrawings+' drawing'+(counts.openDrawings===1?'':'s')+' with open issues','hint'));
      item.append(identity,node('strong',String(counts.drawings),'team-reviewer-count'));sidebar.append(item);
    }
    const unassigned=button('',()=>choosePerson(unassignedFilter),{pressed:chosenPerson===unassignedFilter,className:'team-reviewer-row'});
    unassigned.append(node('strong','Unassigned'),node('strong',String(workload.unassigned.drawings),'team-reviewer-count'));sidebar.append(unassigned);
    layout.append(tablePane,sidebar);box.append(layout);return box;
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
        actor = choose.value; remember(state.pack, actor); panel = ''; onlyMine = false;
        selection.clear(); update(true); render();
      });
      tools.className+=' shared-review-bar';
      const scope=node('strong', canManage() ? onlyMine ? 'Shared review · My assigned drawings' : 'Shared review · All drawings' : 'Shared review','shared-review-scope');
      scope.dataset.scope=onlyMine?'mine':'all';
      tools.append(scope,
        label('Reviewing as (self-declared)', choose),
        button('Refresh now', () => void sync({force:true}), {disabled:working || getBusy()}),
        button('Leave shared review', leave, {disabled:working || getBusy()}));
      const name = state.pack.snapshot.profileName || state.folder?.name || 'Shared drawing set';
      const mine = canManage() ? ' · ' + getRows().filter(row=>state.assignments?.[sharedSheetKey(row)]===actor).length + ' assigned to you' : '';
      body.append(node('p', `${name} · drawing set v${state.pack.version}${mine}`, 'hint'));
      if(canManage()){const total=getRows().length,mineCount=getRows().filter(row=>state.assignments?.[sharedSheetKey(row)]===actor).length;const badge=node('span',onlyMine?`Viewing ${mineCount.toLocaleString('en-GB')} of ${total.toLocaleString('en-GB')} drawings · Personal filter`:`Viewing all ${total.toLocaleString('en-GB')} drawings`,'shared-review-scope-count');badge.dataset.scope=onlyMine?'mine':'all';tools.append(badge);}
      if (!actor) body.append(node('p', 'Choose your name to review and assign drawings. All active reviewers have the same permissions.', 'hint'));
      else if (onlyMine) body.append(node('p','Personal filter applies to Review and working exports only. Team & assignments and final QA always use the full drawing set.','hint'));
      if (canManage()) tools.append(button(onlyMine ? 'Show all drawings' : 'My assigned drawings', ()=>{
        setOnlyMine(!onlyMine);
      },{pressed:onlyMine,disabled:working||getBusy()}));
      if (canManage()) {tools.append(button('Team & assignments →',()=>{panel='';showTeam();renderTeam();},{className:'primary',disabled:working||getBusy()}),button('Assignments',()=>{panel='';showTeam();renderTeam();},{disabled:working||getBusy()}));}
      if(actor)tools.append(button('Team members',editTeam,{disabled:working}));
      if (actor) tools.append(button(`Sync conflicts (${(state.conflicts?.length || 0) + (state.held?.length || 0)})`,
        () => { panel = 'conflicts'; showTeam();renderTeam(); }, {pressed:panel === 'conflicts',disabled:working}));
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
    setStatus();renderTeam();
  }
  return {
    render, renderTeam, setOnlyMine, open, publish: showPublish, leave, sync, inScope, inView, write, batchWrite, writeMany: batchWrite,
    assignmentName(row){return state ? (memberName(state,state.assignments?.[sharedSheetKey(row)])||'Unassigned') : '';},
    get lastRoster() { return lastRoster; }, get active() { return Boolean(state); }, get state() { return state; }, get actor() { return actor; },
    get onlyMine() { return onlyMine; }, get canManage() { return canManage(); }, get isLead() { return canManage(); }, get actorName() { return memberName(state,actor); }, get isSynced() { return Boolean(state?.lastSyncedAt && !problem && !working); },
    get lastError() { return problem; }, get working() { return working; },
  };
}
