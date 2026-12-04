import { action, el, field, openListDialog } from './list-dialog.js';

export const personKey = name => String(name ?? '').normalize('NFKC').trim().toLowerCase();
export const validatePerson = name => !name || name.length > 80 || /[\x00-\x1f\x7f]/.test(name)
  ? 'Enter a name of 1–80 characters without line breaks.' : '';

export function normaliseRoster(value) {
  const lead = String(value?.lead ?? '').trim().slice(0,80);
  const reviewers = new Map();
  for (const name of Array.isArray(value?.reviewers) ? value.reviewers : []) {
    if (typeof name !== 'string') continue;
    const text = name.trim().slice(0,80), key = personKey(text);
    if (!validatePerson(text) && key !== personKey(lead) && !reviewers.has(key)) reviewers.set(key, text);
  }
  return {lead:validatePerson(lead) ? '' : lead,reviewers:[...reviewers.values()].slice(0,100)};
}

export function editDraftTeam(roster, onSave, onClose) {
  const current = normaliseRoster(roster);
  let lead = current.lead;
  return openListDialog({
    id:'team-members-dialog', title:'Team members',
    description:'Optional for Shared review. Names are self-declared, not Windows sign-in. Assign drawings in Review.',
    item:'Reviewer', columns:['Name','Role'], initial:current.reviewers, display:name => [name,'Reviewer'],
    key:personKey, validate:validatePerson, limit:100, saveLabel:'Save team', additionalDirty:() => lead !== current.lead,
    reservedKeys:() => lead.trim() ? [lead] : [],
    setup() {
      const input = el('input'); input.value = lead; input.maxLength = 80;
      input.addEventListener('input', () => { lead = input.value; });
      return field('Lead name (self-declared)', input);
    },
    onSave(reviewers) {
      const name = lead.trim();
      if (name && validatePerson(name)) throw new Error(validatePerson(name));
      if (name && reviewers.some(item => personKey(item) === personKey(name))) throw new Error('The lead name must be different from reviewer names.');
      return onSave({lead:name,reviewers});
    }, onClose,
  });
}

export function editLiveTeam({team, lead, onSave, readOnly}) {
  return openListDialog({
    id:'team-members-dialog', title:'Team members',
    description:readOnly ? 'Names are self-declared. Only the lead can edit the shared team.' :
      'Names are self-declared. Setting a member inactive keeps their decisions and assignments; reassign their work in Review.',
    item:'Member', columns:['Name','Role','Status'], initial:team,
    display:member => [member.name, member.id === lead ? 'Lead' : 'Reviewer', member.active ? 'Active' : 'Inactive'],
    textOf:member => member.name, makeEntry:(name,old) => old ? {...old,name} : {id:globalThis.crypto.randomUUID(),name,active:true},
    key:personKey, validate:validatePerson, limit:101, saveLabel:'Save team', onSave, readOnly, hiddenRow:member => !member.active,
    getRowAction(member, set) {
      if (member.id === lead) return el('span', 'Lead stays active', 'hint');
      return action(member.active ? 'Set inactive' : 'Reactivate', () => set({...member,active:!member.active}));
    },
  });
}
