import { action, createManagementDialog, el, group, openListDialog } from './list-dialog.js';
import { leadRole, maxProfileTeam, normaliseProfileTeam, personKey, reviewerRole, validatePerson, validateTeam } from './team-model.js';

export { personKey, validatePerson };
const newMemberId = () => {
  // randomUUID is secure-context only. Adding a local member also works when
  // standalone HTML is opened from a browser location without that method.
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
  return 'person-' + Array.from(bytes, value => value.toString(16).padStart(2,'0')).join('');
};
export function normaliseRoster(value) {
  const team = normaliseProfileTeam(value);
  const oldLead = Array.isArray(value?.members) ? value.members.find(person => person.role === leadRole)?.name : value?.lead;
  const lead = team.find(person => personKey(person.name) === personKey(oldLead))?.name ?? '';
  return {lead, reviewers:team.filter(person => person.name !== lead).map(person => person.name)};
}

function selectRole(member, change) {
  const select = el('select');
  select.setAttribute('aria-label', `Membership for ${member.name}`);
  select.append(new Option('Not assigned',''),new Option('Reviewer',reviewerRole));
  select.value = member.role ?? '';
  select.addEventListener('change', () => change(select.value));
  return select;
}

export function editTeamDirectory(directory, onSave, onClose) {
  return openListDialog({
    id:'team-directory-dialog', title:'Manage review team',
    description:'Reusable team directory stored in this browser. Add, rename or archive people here; choose the reviewers for each project using Edit team.',
    item:'Member', inputLabel:'Name', addEntryLabel:'Add member', columns:['Name','Status'], initial:directory,
    display:member => [member.name, member.archived ? 'Archived' : 'Available'],
    textOf:member => member.name, makeEntry:(name,old) => old ? {...old,name} : {id:newMemberId(),name},
    key:personKey, validate:validatePerson, limit:1000, saveLabel:'Save team list',
    hiddenRow:member => member.archived, showHiddenLabel:'Show archived', onSave, onClose,
    getRowAction(member, set) {
      return action(member.archived ? 'Restore' : 'Archive', () => set({...member,archived:!member.archived}));
    },
  });
}

export function editProfileTeam({name, roster, directory, onSave, onClose, onManage}) {
  const {dialog, body, footer, status, show} = createManagementDialog('Edit team',
    `${name || 'Current workspace'} · Choose the reviewers for this project. This will not change any live shared review.`, 'profile-team-dialog');
  const original = new Map(roster.map(person => [person.id,person]));
  const selected = new Map(original);
  const people = new Map([...roster,...directory.filter(person => !person.archived || selected.has(person.id))].map(person => [person.id,person]));
  const search = el('input');
  search.type = 'search'; search.placeholder = 'Find team members…'; search.setAttribute('aria-label','Search team members');
  const list = el('div','','management-table'), summary = el('span','','hint');
  const toolbar = el('div','','management-toolbar');
  const allowedToClose = () => !saving && (!dirty() || window.confirm('Discard the unsaved project team changes?'));
  toolbar.append(search, ...(onManage ? [action('Manage team list', () => {
    if (!allowedToClose()) return;
    dialog.close('manage'); onManage();
  })] : []));
  const assignedFilter = el('select'); assignedFilter.setAttribute('aria-label','Filter team members');
  assignedFilter.append(new Option('All team members','all'),new Option('Assigned only','assigned'),new Option('Not assigned','unassigned'));
  toolbar.append(assignedFilter);
  const pageControls = el('div','','actions');
  body.append(toolbar,list,pageControls,el('p','Names are self-declared. All active reviewers have equal capabilities. Add at least one reviewer before publishing a shared review. A solo project can have an empty team.','hint'));
  let page = 0, saving = false;
  function values() { return [...selected.values()]; }
  function dirty() { return JSON.stringify(values()) !== JSON.stringify([...original.values()]); }
  function draw() {
    const visible = [...people.values()].filter(person => personKey(person.name).includes(personKey(search.value)) &&
      (assignedFilter.value === 'all' || (assignedFilter.value === 'assigned') === selected.has(person.id)));
    const pages = Math.max(1,Math.ceil(visible.length/30)); page = Math.min(page,pages-1);
    const table = el('table'), head = el('thead'), header = el('tr'), tbody = el('tbody');
    header.append(el('th','Name'),el('th','Project membership'));
    head.append(header); table.append(head,tbody);
    for (const person of visible.slice(page*30,(page+1)*30)) {
      const row = el('tr'), role = el('td'), member = selected.get(person.id);
      role.append(selectRole({...person,role:member?.role}, value => {
        if (value) selected.set(person.id,{id:person.id,name:person.name,role:value,active:true});
        else selected.delete(person.id);
        status.textContent = '';
        updateSummary();
        // In filtered views an unassigned/assigned change removes the row immediately.
        if (assignedFilter.value !== 'all') { draw(); search.focus(); }
      }));
      row.append(el('td',person.name + (person.archived ? ' (archived)' : '')),role); tbody.append(row);
    }
    list.replaceChildren(visible.length ? table : el('p',people.size ? 'No matching people.' : 'No people added yet. Add them in Manage project → Team.', 'register-note hint'));
    const prev = action('Previous', () => {page--; draw(); search.focus();}); prev.disabled = !page;
    const next = action('Next', () => {page++; draw(); search.focus();}); next.disabled = page + 1 >= pages;
    pageControls.replaceChildren(...(pages > 1 ? [prev,el('span',`Page ${page+1} of ${pages}`,'hint'),next] : []));
    updateSummary();
  }
  function updateSummary() {
    summary.textContent = `${selected.size} ${selected.size === 1 ? 'reviewer' : 'reviewers'} assigned`;
  }
  const cancel = action('Cancel', () => dialog.dispatchEvent(new Event('cancel',{cancelable:true})));
  const save = action('Save project team', async () => {
    if (saving) return;
    saving = true; body.inert = true; save.disabled = cancel.disabled = true; status.textContent = '';
    try {
      const team = values();
      validateTeam(team);
      if (await onSave({members:team}) !== false) dialog.close();
    } catch (error) { status.textContent = error.message; }
    finally { saving = false; body.inert = false; save.disabled = cancel.disabled = false; }
  },'primary');
  search.addEventListener('input', () => {page=0; draw();});
  assignedFilter.addEventListener('change', () => {page=0; draw();});
  dialog.addEventListener('cancel', event => {event.preventDefault(); if (allowedToClose()) dialog.close();});
  dialog.addEventListener('close', () => {if (dialog.returnValue !== 'manage') onClose?.();}, {once:true});
  footer.append(summary,group(cancel,save));
  draw(); show(); search.focus();
}

export function editLiveTeam({team, onSave, readOnly, publishing = false, onClose}) {
  return openListDialog({
    id:'team-members-dialog', title:publishing ? 'Team for this review' : 'Team members',
    description:publishing ? 'Choose at least one active reviewer. All reviewers have equal capabilities. These changes apply to this review only, not the project.' :
      readOnly ? 'Select an active reviewer and resolve any team conflicts before editing the shared team.' :
        'Names are self-declared. Inactive members keep their history and assignments. Reassign their work in Review.',
    item:'Member', columns:['Name','Status'], initial:team,
    display:member => [member.name,member.active ? 'Active' : 'Inactive'],
    textOf:member => member.name, makeEntry:(name,old) => old ? {...old,name} : {id:newMemberId(),name,active:true,role:reviewerRole},
    key:personKey, validate:validatePerson, limit:maxProfileTeam, saveLabel:'Save team', readOnly, hiddenRow:member => !member.active, onClose,
    onSave(members) { validateTeam(members,{requireActive:true}); return onSave(members.map(member => ({...member,role:reviewerRole}))); },
    getRowAction(member, set) {
      const box = group(action(member.active ? 'Set inactive' : 'Reactivate', () => set({...member,active:!member.active})));
      return box;
    },
  });
}
