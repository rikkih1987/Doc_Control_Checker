export const leadRole = 'lead';
export const reviewerRole = 'reviewer';
export const maxProfileTeam = 101;
export const personKey = name => String(name ?? '').normalize('NFKC').trim().toLowerCase();
export const validatePerson = name => !name || name.length > 80 || /[\x00-\x1f\x7f]/.test(name)
  ? 'Enter a name of 1–80 characters without line breaks.' : '';
export const roleLabel = () => 'Reviewer';
// Historic lead roles are retained in immutable review records, but new actions use the same permissions.
export const equalReviewerPermissions = 'equal-reviewers';
export const canReview = (team, id) => Boolean(id && team?.some(person => person.id === id && person.active));
export const canLead = (team, id) => Boolean(id && team?.some(person => person.id === id && person.active && person.role === leadRole));
const validId = id => typeof id === 'string' && id.length > 0 && id.length <= 90 && id.trim() === id && !/[\x00-\x1f\x7f]/.test(id);

export function normaliseProfileTeam(value) {
  if (Array.isArray(value?.members)) return value.members
    .filter(person => validId(person?.id) && typeof person.name === 'string' && !validatePerson(person.name.trim()))
    .map(({id,name,role}) => ({id,name:name.trim(),role:reviewerRole,active:true}))
    .slice(0,maxProfileTeam);
  const lead = String(value?.lead ?? '').trim().slice(0,80);
  const legacy = [...(validatePerson(lead) ? [] : [{id:lead,name:lead,role:reviewerRole,active:true}])];
  for (const raw of Array.isArray(value?.reviewers) ? value.reviewers : []) {
    if (typeof raw !== 'string') continue;
    const name = raw.trim().slice(0,80);
    if (!validatePerson(name) && !legacy.some(person => personKey(person.name) === personKey(name))) legacy.push({id:name,name,role:reviewerRole,active:true});
  }
  return legacy.slice(0,maxProfileTeam);
}

export function validateTeam(team, {requireLead = false, requireActive = false} = {}) {
  if (!Array.isArray(team) || team.length > maxProfileTeam) {
    throw new Error(`Use at most ${maxProfileTeam} team members per profile or shared review.`);
  }
  if (team.some(person => !validId(person?.id) || typeof person.name !== 'string' || person.name.trim() !== person.name ||
    validatePerson(person.name) || typeof person.active !== 'boolean' || ![leadRole,reviewerRole].includes(person.role))) {
    throw new Error('Use valid team names, roles and member identifiers.');
  }
  if (new Set(team.map(person => personKey(person.name))).size !== team.length ||
      new Set(team.map(person => person.id)).size !== team.length) {
    throw new Error('Use distinct names for the people on this team.');
  }
  if (requireActive && !team.some(person => person.active)) {
    throw new Error('Keep at least one active reviewer.');
  }
  if (requireLead && !team.some(person => person.active && person.role === leadRole)) {
    throw new Error('Keep at least one active Lead reviewer.');
  }
}

export function resolveProfileTeam(roster, directory) {
  const records = new Map(directory.map(member => [member.id,member]));
  const byName = new Map(directory.map(member => [personKey(member.name),member]));
  return normaliseProfileTeam(roster).map(member => {
    const person = records.get(member.id) || byName.get(personKey(member.name));
    return person ? {...member,id:person.id,name:person.name} : member;
  });
}


// Profiles travel with their people. The reusable list is local to a browser.
// Seed missing people without changing existing names, archives, or any role.
export function collectTeamDirectory(directory, rosters) {
  const next = Array.isArray(directory) ? [...directory] : [];
  const ids = new Set(next.map(person => person.id));
  const names = new Set(next.map(person => personKey(person.name)));
  for (const roster of rosters) {
    for (const {id,name} of normaliseProfileTeam(roster)) {
      const key = personKey(name);
      if (ids.has(id) || names.has(key)) continue;
      next.push({id,name});
      ids.add(id);
      names.add(key);
    }
  }
  return next;
}
