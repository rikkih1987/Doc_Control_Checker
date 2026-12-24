import {parseSubmissionDetails} from './submission-details.js';
import {deriveReplacementSnapshot} from './drawing-replacements.js';
import { canLead, canReview, equalReviewerPermissions, leadRole, reviewerRole, validateTeam } from './team-model.js';
const format = 1;
const packPrefix = 'DCW-pack-';
const eventPrefix = 'decision-';
const replacementPrefix = 'replacement-';
const projectLinkPrefix = 'project-link-';
const journalName = 'DC Wizard changes';
const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const readCache = new WeakMap();
const token = /^[a-z0-9][a-z0-9-]{7,79}$/;
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const own = (record, key) => Object.hasOwn(record, key);
const cleanName = value => typeof value === 'string' ? value.trim() : '';
const limit = (value, max) => typeof value === 'string' && value.length <= max;
const identifier = value => typeof value === 'string' && token.test(value);
const advanceError = 'The shared item changed. Refresh and review the latest state before trying again.';

export const sharedSheetKey = row => JSON.stringify([row.input?.key ?? row.inputKey, row.number]);
export const sharedDecisionKey = (sheetKey, issueKey) => JSON.stringify([sheetKey, issueKey]);

function validSnapshot(snapshot) {
  if (!object(snapshot) || snapshot.type !== 'hdr-doc-control-session' || snapshot.version !== 1 ||
      !Array.isArray(snapshot.rows) || !Array.isArray(snapshot.inputs) || !Array.isArray(snapshot.templates) ||
      !snapshot.rows.length) throw new Error('Extract at least one drawing before sharing a drawing set.');
  parseSubmissionDetails(snapshot.submissionDetails);
  const inputs = new Map();
  for (const input of snapshot.inputs) {
    if (!limit(input?.key, 8000) || !input.key || !Number.isSafeInteger(input.pages) || input.pages < 1 ||
        !/^[0-9a-f]{64}$/.test(input.hash ?? '') || inputs.has(input.key)) throw new Error('Invalid PDF reference in the shared drawing set.');
    inputs.set(input.key, input.pages);
  }
  const keys = new Set();
  for (const row of snapshot.rows) {
    const key = sharedSheetKey(row);
    if (!Number.isSafeInteger(row.number) || row.number < 1 || row.number > (inputs.get(row.inputKey) ?? 0) || keys.has(key)) {
      throw new Error('Invalid sheet reference in the shared drawing set.');
    }
    keys.add(key);
  }
  return keys;
}

function validatePack(pack) {
  if (pack?.type !== 'dcw-shared-review-pack' || pack.format !== format || !identifier(pack.id) ||
      !Number.isSafeInteger(pack.version) || pack.version < 1 || !limit(pack.createdAt, 40) ||
      !Array.isArray(pack.reviewers) || pack.reviewers.length > 100 || !object(pack.assignments)) {
    throw new Error('The shared folder has an invalid or unsupported shared review.');
  }
  const roster = initialTeam(pack);
  if (pack.permissions !== undefined && pack.permissions !== equalReviewerPermissions) throw new Error('Unsupported shared review permissions.');
  const equal = pack.permissions === equalReviewerPermissions;
  validateTeam(roster,equal ? {requireActive:true} : {requireLead:true});
  if (!(equal ? canReview(roster,pack.publisher ?? pack.lead) : canLead(roster,pack.lead))) throw new Error('The published review does not name a valid publishing reviewer.');
  const members = roster.filter(person => person.active).map(person => person.id);
  const sheets = validSnapshot(pack.snapshot);
  for (const [sheet, reviewer] of Object.entries(pack.assignments)) {
    if (!sheets.has(sheet) || !members.includes(reviewer)) throw new Error('An initial assignment has an unknown drawing or reviewer.');
  }
  return { members, sheets, roster };
}

const outcomes = new Set(['approve', 'reject', 'ignore', 'clear', 'return']);
const kinds = new Set(['team', 'assign', 'decision', 'return', 'correction', 'confirm', 'dismiss']);
function targetOf(event) {
  if (event.kind === 'team') return 'team';
  if (event.kind === 'dismiss') return event.heldEventId;
  return event.kind === 'assign' || event.kind === 'confirm' ? event.sheetKey :
    sharedDecisionKey(event.sheetKey, event.issueKey);
}
const scopeOf = kind => kind === 'return' ? 'decision' : kind;

function initialTeam(pack) {
  return pack.team ?? [pack.lead, ...pack.reviewers].map(id => ({id,name:id,active:true,role:id === pack.lead ? leadRole : reviewerRole}));
}

// Older journals are evaluated with their original permissions so a held
// legacy action is never silently promoted. New records identify equal permissions.
const equalAction = (pack,event) => pack.permissions === equalReviewerPermissions || event.permissions === equalReviewerPermissions;
const memberCanManage = (pack,event,roster) => (equalAction(pack,event) ? canReview : canLead)(roster,event.actor);
const roleTeam = (team, pack, equal = false) => Array.isArray(team) ? team.map(person => person && ({
  ...person, role:equal && (person.role === undefined || [leadRole,reviewerRole].includes(person.role)) ? reviewerRole :
    person.role ?? (person.id === pack.lead ? leadRole : reviewerRole),
})) : team;
function validTeam(team,equal) {
  try { validateTeam(team,equal ? {requireActive:true} : {requireLead:true}); return true; } catch { return false; }
}
function validateEvent(pack, context, event) {
  if (event?.type !== 'dcw-shared-review-event' || event.format !== format || !identifier(event.id) ||
      !kinds.has(event.kind) || !limit(event.at, 40) || !Number.isFinite(Date.parse(event.at))) return 'Invalid event format.';
  if (event.packId !== pack.id || event.packVersion !== pack.version) return 'The action refers to a different drawing set version.';
  if (event.teamBasis !== undefined && event.teamBasis !== null && !identifier(event.teamBasis)) return 'Invalid team change reference.';
  if (event.permissions !== undefined && event.permissions !== equalReviewerPermissions) return 'Unsupported review permissions.';
  const canManage = memberCanManage(pack,event,context.roster);
  if (event.kind === 'dismiss') {
    return canManage && event.basis === null && event.resolve === undefined &&
      (event.sheetKey === '' || context.sheets.has(event.sheetKey)) && identifier(event.heldEventId) &&
      event.heldEventId !== event.id && limit(event.reason, 1000) ? '' : 'Invalid held-action dismissal.';
  }
  if (event.kind === 'team') {
    return canManage && event.sheetKey === '' && (event.basis === null || identifier(event.basis)) &&
      validTeam(roleTeam(event.team,pack,equalAction(pack,event)),equalAction(pack,event)) && Array.isArray(event.seenReviewEvents) && event.seenReviewEvents.every(identifier) &&
      (event.resolve === undefined || (event.basis === null && Array.isArray(event.resolve) && event.resolve.length >= 2 &&
        event.resolve.length <= 1000 && event.resolve.every(identifier) && new Set(event.resolve).size === event.resolve.length)) ? '' : 'Invalid team change.';
  }
  if (event.actorName !== undefined && (typeof event.actorName !== 'string' || !limit(event.actorName, 90))) return 'Invalid reviewer display name.';
  if (!context.sheets.has(event.sheetKey)) return 'The drawing is no longer part of this drawing set.';
  if (!context.members.includes(event.actor)) return 'The reviewer is not on the shared review roster.';
  if (event.basis !== null && !identifier(event.basis)) return 'Invalid previous decision reference.';
  if (event.resolve !== undefined && (!canManage || event.basis !== null ||
      !Array.isArray(event.resolve) || event.resolve.length < 2 || event.resolve.length > 1000 ||
      !event.resolve.every(identifier) || new Set(event.resolve).size !== event.resolve.length)) return 'Invalid conflict resolution.';
  if (event.kind === 'assign') {
    if (!canManage || event.assignee !== '' && !context.members.includes(event.assignee)) return 'Invalid assignment.';
    if (event.seenReviewEvents !== undefined && (!Array.isArray(event.seenReviewEvents) ||
      !event.seenReviewEvents.every(identifier))) return 'Invalid reassignment history.';
    return '';
  }
  if (event.assignmentBasis !== null && !identifier(event.assignmentBasis)) return 'Invalid assignment reference.';
  if (event.kind === 'confirm') return typeof event.confirmed === 'boolean' &&
    (event.reviewBasis === undefined || Array.isArray(event.reviewBasis) && event.reviewBasis.length <= 1000 &&
      event.reviewBasis.every(identifier)) ? '' : 'Invalid drawing confirmation.';
  if (!limit(event.issueKey, 16_000) || !event.issueKey) return 'Invalid issue reference.';
  if (event.kind === 'correction') {
    const correction = event.correction;
    if (!object(correction) || !limit(correction.field, 160) || !correction.field ||
        event.issueKey !== `field:${correction.field}` || !limit(correction.value, 4000) ||
        (correction.verify!==undefined&&correction.verify!==true) ||
        (correction.previousRevision!==undefined&&(!correction.verify||correction.field!=='history'||!limit(correction.previousRevision,120)))) return 'Invalid field correction.';
    return '';
  }
  if (!object(event.decision) || !outcomes.has(event.decision.outcome) || !limit(event.decision.reason, 1000) ||
      (event.kind === 'return' && event.decision.outcome !== 'return')) return 'Invalid review decision.';
  return '';
}

function scopeGroups(events) {
  const out = new Map();
  for (const event of events) {
    const k = JSON.stringify([scopeOf(event.kind), targetOf(event)]);
    if (!out.has(k)) out.set(k, []);
    out.get(k).push(event);
  }
  return [...out.values()].sort((a, b) => compare(a[0].sheetKey, b[0].sheetKey) || compare(targetOf(a[0]), targetOf(b[0])));
}

function component(events, held, validate = () => '') {
  const accepted = new Map(), tips = new Map();
  let pending = events;
  while (pending.length) {
    const deferred = [];
    let acceptedAny = false;
    for (const event of pending) {
      const parents = event.resolve ?? (event.basis ? [event.basis] : []);
      if (parents.some(id => !accepted.has(id))) { deferred.push(event); continue; }
      const invalid = validate(event, accepted);
      if (invalid) { held.push({event,reason:invalid}); continue; }
      accepted.set(event.id, event);
      for (const id of parents) tips.delete(id);
      tips.set(event.id, event);
      acceptedAny = true;
    }
    if (!acceptedAny) {
      for (const event of deferred) held.push({ event, reason: 'The earlier action is missing or refers to a different target.' });
      break;
    }
    pending = deferred;
  }
  return { accepted, tips: [...tips.values()].sort((a, b) => compare(a.id, b.id)) };
}

export function deriveSharedReview(pack, events) {
  const context = validatePack(pack);
  const assignments = Object.assign(Object.create(null), pack.assignments);
  const assignmentEvents = Object.create(null), decisions = Object.create(null);
  const corrections = Object.create(null), confirmations = Object.create(null);
  const conflicts = [], held = [], identifiers = new Map();
  // Team changes use the same immutable journal and conflict rules as drawing decisions.
  // Resolve their graph first so future reviewers can be validated without changing the baseline.
  for (const event of events) {
    if (!identifier(event?.id)) { held.push({ event, reason:'Invalid event format.' }); continue; }
    const matches = identifiers.get(event.id) ?? [];
    if (!matches.some(old => JSON.stringify(old) === JSON.stringify(event))) matches.push(event);
    identifiers.set(event.id, matches);
  }
  let valid = [];
  for (const matches of identifiers.values()) {
    if (matches.length === 1) valid.push(matches[0]);
    else for (const event of matches) held.push({ event, reason: 'Duplicate event identifier with different content.' });
  }
  valid.sort((a, b) => compare(a.id, b.id));
  const originalTeam = initialTeam(pack);
  const ancestry = (head, records) => {
    const ancestors = new Set(), pending = [head];
    while (pending.length) {
      const id = pending.pop();
      if (!id || ancestors.has(id)) continue;
      ancestors.add(id);
      const item = records.get(id);
      if (item) pending.push(...(item.resolve ?? [item.basis]));
    }
    return ancestors;
  };
  const commonHead = (tips, records) => {
    const paths = tips.map(tip => ancestry(tip.id,records));
    const shared = [...(paths[0] ?? [])].filter(id => paths.every(path => path.has(id)));
    const leaves = shared.filter(id => !shared.some(other => other !== id && ancestry(other,records).has(id)));
    return leaves.length === 1 ? records.get(leaves[0]) : null;
  };
  const pendingTeam = valid.filter(event => event.kind === 'team').flatMap(event => {
    if ((event.basis !== null && !identifier(event.basis)) ||
        (event.resolve !== undefined && (!Array.isArray(event.resolve) || !event.resolve.every(identifier)))) {
      held.push({event,reason:'Invalid team change reference.'});
      return [];
    }
    const team = roleTeam(event.team,pack,equalAction(pack,event));
    return [{...event,team}];
  });
  const {accepted: teamEvents, tips: teamTips} = component(pendingTeam, held, (event, accepted) => {
    const parent = event.resolve ? commonHead(event.resolve.map(id => accepted.get(id)),accepted) : accepted.get(event.basis);
    // Edits must come from the parent roster under the action's permissions.
    // A resolution comes from the last agreed roster, not one created by a fork.
    if (event.teamBasis !== undefined && event.teamBasis !== (parent?.id ?? null)) return 'Invalid team change reference.';
    return validateEvent(pack,{...context,roster:parent?.team ?? originalTeam},event);
  });
  const teamHead = teamTips.length === 1 ? teamTips[0] : commonHead(teamTips,teamEvents);
  const team = teamHead?.team ?? originalTeam;
  if (teamTips.length > 1) conflicts.push({key:'team',kind:'team',sheetKey:'',events:teamTips});
  const dismissals = Object.create(null);
  const targetRecords = new Map(events.filter(event => identifier(event?.id) && event.kind !== 'dismiss')
    .map(event => [event.id, event]));
  const teamAncestors = new Map();
  const onBranch = (head, ancestor) => {
    if (head === ancestor) return true;
    if (!head) return false;
    if (!teamAncestors.has(head)) {
      const ancestors = new Set(), pending = [head];
      while (pending.length) {
        const id = pending.pop();
        if (!id || ancestors.has(id)) continue;
        ancestors.add(id);
        const event = teamEvents.get(id);
        if (event) pending.push(...(event.resolve ?? [event.basis]));
      }
      teamAncestors.set(head,ancestors);
    }
    return teamAncestors.get(head).has(ancestor);
  };
  const fencesByMember = new Map();
  for (const update of teamEvents.values()) {
    const former = (update.resolve ?? [update.basis]).flatMap(id => id ? teamEvents.get(id)?.team ?? [] : originalTeam);
    const active = new Map(update.team.filter(person => person.active).map(person => [person.id,person.role]));
    const seen = new Set(update.seenReviewEvents);
    for (const person of former.filter(person => person.active)) {
      const blocked = !active.has(person.id) ? 'inactive' : !equalAction(pack,update) && person.role === leadRole && active.get(person.id) !== leadRole ? 'demoted' : '';
      if (!blocked) continue;
      if (!fencesByMember.has(person.id)) fencesByMember.set(person.id, []);
      fencesByMember.get(person.id).push({id:update.id,seen,blocked});
    }
  }
  const eventManagers = new Set();
  valid = valid.filter(event => {
    if (event.kind === 'team') return false;
    const basis = event.teamBasis ?? null;
    const roster = basis ? teamEvents.get(basis)?.team : originalTeam;
    if (!roster) { held.push({event,reason:'The team record for this action could not be found.'}); return false; }
    const error = validateEvent(pack, {...context, roster,members:roster.filter(person => person.active).map(person => person.id)}, event);
    if (error) { held.push({event,reason:error}); return false; }
    const manager = memberCanManage(pack,event,roster);
    const fence = (fencesByMember.get(event.actor) ?? []).find(item =>
      (item.blocked === 'inactive' || !equalAction(pack,event) && manager) && !item.seen.has(event.id) && !onBranch(basis,item.id));
    if (fence) {
      held.push({event,reason:fence.blocked === 'inactive' ? 'This change was not visible when the reviewer was made inactive.' :
        'This lead change was not visible when the reviewer’s role changed.'});
      return false;
    }
    if (manager) eventManagers.add(event.id);
    if (event.kind === 'dismiss') {
      const target = targetRecords.get(event.heldEventId);
      const targetSheet = context.sheets.has(target?.sheetKey) ? target.sheetKey : '';
      if (!target || event.sheetKey !== targetSheet) {
        held.push({event,reason:'The dismissed review action is missing or refers to a different drawing.'});
      } else dismissals[event.heldEventId] ??= event;
      return false;
    }
    return true;
  }).filter(event => !own(dismissals,event.id));
  const eligibleAssignmentEvents = new Map(), contestedAssignments = new Set();
  const handoffFences = new Map();
  const fenceKey = (sheet, parent) => JSON.stringify([sheet, parent]);

  function put(group, store, assignment = false) {
    const { accepted, tips } = component(group, held);
    const { kind, sheetKey, issueKey } = group[0];
    const key = targetOf(group[0]);
    if (assignment) for (const [id, event] of accepted) {
      eligibleAssignmentEvents.set(id, event);
      if (event.seenReviewEvents === undefined) continue; // Legacy clients did not record a handoff fence.
      const seen = new Set(event.seenReviewEvents);
      for (const parent of event.resolve ?? [event.basis]) {
        const key = fenceKey(event.sheetKey, parent);
        if (!handoffFences.has(key)) handoffFences.set(key, []);
        handoffFences.get(key).push(seen);
      }
    }
    if (tips.length > 1) {
      conflicts.push({ key, kind: scopeOf(kind), sheetKey, issueKey, events: tips });
      if (assignment) {
        contestedAssignments.add(sheetKey);
        delete assignments[sheetKey];
      }
    } else if (tips.length === 1) {
      store[key] = tips[0];
      if (assignment) {
        if (tips[0].assignee) assignments[sheetKey] = tips[0].assignee;
        else delete assignments[sheetKey];
      }
    }
  }
  for (const group of scopeGroups(valid.filter(event => event.kind === 'assign'))) put(group, assignmentEvents, true);
  const actionable = valid.filter(event => {
    if (event.kind === 'assign') return false;
    if (eventManagers.has(event.id)) {
      if (!equalAction(pack,event)) return true; // Original legacy lead behaviour.
      const assignment = event.assignmentBasis ? eligibleAssignmentEvents.get(event.assignmentBasis) : null;
      if (event.assignmentBasis && assignment?.sheetKey !== event.sheetKey) {
        held.push({event,reason:'The recorded drawing assignment could not be found.'});
        return false;
      }
      // No reviewer needs an assignment to act, but a concurrent reassignment
      // still fences unseen changes and a contested assignment must be resolved.
      const fences = handoffFences.get(fenceKey(event.sheetKey,event.assignmentBasis)) ?? [];
      if (contestedAssignments.has(event.sheetKey) || fences.some(seen=>!seen.has(event.id))) {
        held.push({event,reason:contestedAssignments.has(event.sheetKey) ?
          'The drawing assignment has conflicting changes.' : 'The change was not visible when this drawing was reassigned.'});
        return false;
      }
      return true;
    }
    const assigned = event.assignmentBasis ? eligibleAssignmentEvents.get(event.assignmentBasis) : null;
    const hasAssignment = event.assignmentBasis ?
      assigned?.sheetKey === event.sheetKey && assigned.assignee === event.actor : pack.assignments[event.sheetKey] === event.actor;
    const fences = handoffFences.get(fenceKey(event.sheetKey, event.assignmentBasis)) ?? [];
    if (hasAssignment && !contestedAssignments.has(event.sheetKey)) {
      if (fences.every(seen => seen.has(event.id))) return true;
      held.push({ event, reason: 'The prior reviewer’s change was not visible when this drawing was reassigned.' });
      return false;
    }
    held.push({ event, reason: contestedAssignments.has(event.sheetKey) ?
      'The drawing assignment has conflicting changes.' : 'The reviewer was not assigned to this drawing on the recorded assignment.' });
    return false;
  });
  for (const group of scopeGroups(actionable)) {
    const kind = scopeOf(group[0].kind);
    put(group, kind === 'correction' ? corrections : kind === 'confirm' ? confirmations : decisions);
  }
  return { assignments, assignmentEvents, decisions, corrections, confirmations, conflicts, team, teamHead, acceptedTeamEvents:teamEvents,
    dismissals, held: held.filter(({ event }) => !own(dismissals, event?.id)) };
}

export async function pickSharedReviewFolder() {
  if (typeof globalThis.showDirectoryPicker !== 'function') {
    throw new Error('This browser cannot grant shared folder access. Open the standalone HTML in desktop Edge or Chrome, or continue solo.');
  }
  return globalThis.showDirectoryPicker({ mode: 'readwrite', id: 'dc-wizard-shared-review' });
}

async function entries(folder, prefix) {
  const matches = [];
  for await (const [name, handle] of folder.entries()) {
    if (name.startsWith(prefix) && name.endsWith('.json') && handle.kind === 'file') matches.push([name, handle]);
  }
  return matches.sort(([a], [b]) => compare(a, b));
}

async function readEntry(name, handle, file) {
  file ??= await handle.getFile();
  const raw = await file.text();
  try { return JSON.parse(raw); }
  catch {
    const error = new Error(`“${name}” is not readable as a complete review record. Retry sync; if it persists, ask a reviewer to inspect the shared folder.`);
    error.incompleteWrite = true;
    throw error;
  }
}

async function writeNewFile(folder, name, data) {
  try {
    await folder.getFileHandle(name);
    throw new Error('A file already uses this review record identifier. Nothing was overwritten.');
  } catch (error) {
    if (error.name !== 'NotFoundError') throw error;
  }
  const handle = await folder.getFileHandle(name, { create: true });
  // These filenames are random, and writers never intentionally reuse them. A browser
  // directory handle does not provide a cross-machine exclusive create primitive.
  let writer;
  try {
    writer = await handle.createWritable();
    await writer.write(JSON.stringify(data));
    await writer.close();
  } catch (error) {
    try { await writer?.abort(); } catch { /* The original write error is more useful. */ }
    // Some implementations expose an empty placeholder before closing the writer.
    // Only clean up an abandoned empty record; a commit can survive a lost reply.
    try { if (!(await handle.getFile()).size) await folder.removeEntry(name); } catch { /* Retry or inspect the share. */ }
    throw error;
  }
}

export async function publishSharedReview(folder, { snapshot, publisher, lead = publisher, reviewers = [], team, assignments = {}, version = 1 }) {
  if (!folder) throw new Error('Choose a shared project folder first.');
  publisher = cleanName(publisher ?? lead);
  const members = roleTeam(team ?? [publisher,...reviewers.map(cleanName)].map(id=>({id,name:id,active:true})),{lead:publisher},true);
  const pack = {
    type: 'dcw-shared-review-pack', format, id: globalThis.crypto.randomUUID(), version,
    permissions:equalReviewerPermissions, createdAt: new Date().toISOString(), snapshot,
    // Keep the existing schema fields for old readers/audit; this is the publisher identity, not a privileged role.
    publisher, lead:publisher, reviewers:members.filter(person=>person.id!==publisher).map(person=>person.id),
    team:members, assignments: { ...assignments },
  };
  validatePack(pack);
  if ((await entries(folder, packPrefix)).length) throw new Error('This folder already contains a shared review. Open it or choose a separate folder for a new one.');
  await folder.getDirectoryHandle(journalName, { create: true });
  await writeNewFile(folder, `${packPrefix}${pack.id}.json`, pack);
  return readSharedReview(folder);
}

export async function readSharedReview(folder, { verify = false } = {}) {
  const delays = [60, 140, 280, 520];
  for (let attempt = 0; ; attempt++) {
    try { return await readSharedReviewOnce(folder, verify); }
    catch (error) {
      if ((!error.incompleteWrite && error.name !== 'NotFoundError') || attempt >= delays.length) throw error;
      // A share can expose an empty or incomplete filename before the writer closes.
      // Re-enumerate, as a failed writer may remove its placeholder during the wait.
      await new Promise(resolve => setTimeout(resolve, delays[attempt]));
    }
  }
}

async function readSharedReviewOnce(folder, verify) {
  if (!folder) throw new Error('Choose a shared project folder first.');
  const started = Date.now(), cache = readCache.get(folder);
  const packs = await entries(folder, packPrefix);
  if (!packs.length) throw new Error('No DC Wizard shared review was found in this folder.');
  if (packs.length !== 1) throw new Error('Multiple shared reviews are present in this folder. Confirm which drawing set to open.');
  const [packName, packHandle] = packs[0];
  const packFile = await packHandle.getFile();
  let pack;
  if (cache?.packName === packName && cache.packFile.size === packFile.size && cache.packFile.lastModified === packFile.lastModified && !verify) {
    pack = cache.pack;
  } else {
    pack = await readEntry(packName, packHandle, packFile);
    validatePack(pack);
    if (packName !== `${packPrefix}${pack.id}.json`) throw new Error('The shared review filename does not match its drawing set identifier.');
    if (cache?.packName === packName && JSON.stringify(cache.pack) !== JSON.stringify(pack)) {
      throw new Error('The shared drawing set was edited in place. Restore the original immutable review file before continuing.');
    }
  }
  const journal = await folder.getDirectoryHandle(journalName);
  const files = [...await entries(journal,eventPrefix),...await entries(journal,replacementPrefix),...await entries(journal,projectLinkPrefix)];
  const currentNames = new Set(files.map(([name]) => name));
  const prior = cache?.packName === packName ? cache.records : new Map();
  if ([...prior.keys()].some(name => !currentNames.has(name))) {
    throw new Error('A previously synced decision file is missing. Check the shared folder before continuing.');
  }
  const records = new Map(prior);
  const queue = verify ? files : files.filter(([name]) => !prior.has(name));
  // A normal refresh enumerates filenames but reads only new immutable records.
  // Explicit verification also checks that known records have not been replaced.
  for (let i = 0; i < queue.length; i += 24) {
    for (const [name, event] of await Promise.all(queue.slice(i, i + 24).map(async ([name, handle]) => {
      const event = await readEntry(name, handle);
      const prefix=name.startsWith(replacementPrefix)?replacementPrefix:name.startsWith(projectLinkPrefix)?projectLinkPrefix:eventPrefix;
      if (name !== `${prefix}${event?.id}.json`) throw new Error(`Shared record “${name}” has a mismatched identifier.`);
      if (prior.has(name) && JSON.stringify(prior.get(name)) !== JSON.stringify(event)) {
        throw new Error(`Shared record “${name}” was edited outside DC Wizard. Check the shared folder before continuing.`);
      }
      return [name, event];
    }))) records.set(name, event);
  }
  const events = [...records].filter(([name])=>name.startsWith(eventPrefix)).map(([,event])=>event).sort((a,b)=>compare(a.id,b.id));
  const replacements=[...records].filter(([name])=>name.startsWith(replacementPrefix)).map(([,record])=>record);
  const knownPeople=new Set([...initialTeam(pack),...events.filter(event=>event.kind==='team').flatMap(event=>Array.isArray(event.team)?event.team:[])].map(person=>person?.id));
  if(replacements.some(record=>record?.packId!==pack.id||!identifier(record.id)||!knownPeople.has(record.actor)))throw new Error('A correction record does not belong to this drawing set.');
  const amended=deriveReplacementSnapshot(pack.snapshot,replacements);
  if(amended.invalid.length)throw new Error('A corrected drawing record is invalid. Check the shared folder before continuing.');
  const historical={...pack,snapshot:amended.historicalSnapshot};
  const derived=deriveSharedReview(historical,events);
  for(const record of replacements){
    const roster=record.teamBasis?derived.acceptedTeamEvents.get(record.teamBasis)?.team:initialTeam(pack);
    if(!canReview(roster,record.actor))throw new Error('A correction record has no valid active reviewer on its recorded team. Check the shared folder.');
  }
  const activeKeys=new Set(amended.snapshot.rows.map(sharedSheetKey));
  const retiredKeys=new Set(amended.historicalSnapshot.rows.map(sharedSheetKey).filter(key=>!activeKeys.has(key)));
  // Preserve the assignment across a replacement, but never a review decision.
  for(const [key,ancestors] of amended.lineage){
    const active=JSON.stringify([key,1]);
    if(!derived.assignmentEvents[active]&&!derived.assignments[active]){
      for(const ancestor of [...ancestors].reverse()){
        const old=JSON.stringify([ancestor,1]);
        if(derived.assignmentEvents[old]||derived.assignments[old]){
          const person=derived.assignments[old];
          if(person&&derived.team.some(member=>member.id===person&&member.active))derived.assignments[active]=person;
          break;
        }
      }
    }
  }
  for(const map of [derived.assignments,derived.assignmentEvents,derived.decisions,derived.corrections,derived.confirmations]){
    for(const [key,value] of Object.entries(map)){
      const sheet=typeof value==='string'?key:value.sheetKey;
      if(retiredKeys.has(sheet))delete map[key];
    }
  }
  derived.conflicts=derived.conflicts.filter(item=>!retiredKeys.has(item.sheetKey));
  derived.held=derived.held.filter(item=>!retiredKeys.has(item.event?.sheetKey));
  for(const conflict of amended.conflicts)derived.conflicts.push({kind:'replacement',key:conflict.fromKey,sheetKey:JSON.stringify([conflict.fromKey,1]),events:conflict.records});
  const projectLinks=[...records].filter(([name])=>name.startsWith(projectLinkPrefix)).map(([,record])=>record);
  const validLinks=projectLinks.filter(record=>{
    const roster=record?.teamBasis?derived.acceptedTeamEvents.get(record.teamBasis)?.team:initialTeam(pack);
    return record?.type==='dcw-shared-project-link'&&record.format===format&&identifier(record.id)&&
      record.packId===pack.id&&record.packVersion===pack.version&&Number.isFinite(Date.parse(record.at))&&
      validSharedProjectPin(record.projectPin)&&canReview(roster,record.actor);
  });
  const uniquePins=new Set(validLinks.map(record=>JSON.stringify(record.projectPin)));
  const projectLinkConflict=validLinks.length!==projectLinks.length||uniquePins.size>1||
    Boolean(pack.snapshot.projectPin&&validLinks.some(record=>JSON.stringify(record.projectPin)!==JSON.stringify(pack.snapshot.projectPin)));
  const projectLink=projectLinkConflict?null:validLinks[0]??null;
  const state={folder,projectLink,projectLinks,projectLinkConflict,pack:{...pack,snapshot:amended.snapshot,assignments:Object.fromEntries(Object.entries(pack.assignments).filter(([key])=>activeKeys.has(key)))},events,...derived,
    replacements:amended.records,replacementHeads:amended.heads,replacementConflicts:amended.conflicts,
    lastSyncedAt:new Date().toISOString()};
  if (!cache || started >= cache.started) {
    const newest = readCache.get(folder);
    if (!newest || started >= newest.started) readCache.set(folder, { started, packName, packFile, pack, records });
  }
  return state;
}

export function sharedSheetReviewBasis(state, sheetKey) {
  return [...Object.values(state.corrections ?? {}), ...Object.values(state.decisions ?? {})]
    .filter(event => event.sheetKey === sheetKey).map(event => event.id).sort(compare);
}

function prepareEvent(current, expectedPack, action, context, seenByDrawing) {
  const { pack } = current;
  if (pack.id !== expectedPack?.id || pack.version !== expectedPack?.version) {
    throw new Error('The drawing set changed. Reopen the shared review before saving.');
  }
  const actor = current.team.find(person => person.id === cleanName(action.actor) && person.active);
  if (!actor) throw new Error('This reviewer is inactive. Refresh and choose an active team member.');
  if (action.kind !== 'team' && current.conflicts.some(item => item.kind === 'team')) {
    throw new Error('An active reviewer must resolve conflicting team changes before other actions can be saved.');
  }
  const event = {
    type: 'dcw-shared-review-event', format, permissions:equalReviewerPermissions, id: globalThis.crypto.randomUUID(), packId: pack.id, packVersion: pack.version,
    at: new Date().toISOString(), kind: action.kind, actor: cleanName(action.actor), sheetKey: action.sheetKey,
    basis: action.basis ?? null, actorName:actor.name, ...(current.teamHead ? {teamBasis:current.teamHead.id} : {}),
  };
  if (action.resolve !== undefined) event.resolve = [...action.resolve].sort(compare);
  if (event.kind === 'team') {
    event.sheetKey = '';
    const competing = current.conflicts.find(item => item.kind === 'team');
    if (competing ? JSON.stringify(event.resolve) !== JSON.stringify(competing.events.map(item => item.id).sort(compare)) :
        event.resolve !== undefined || event.basis !== (current.teamHead?.id ?? null)) throw new Error(advanceError);
    event.team = roleTeam(action.team,pack,true);
    validateTeam(event.team,{requireActive:true});
    const supplied = new Set(event.team.map(person => person.id));
    if (!competing && current.team.some(person => !supplied.has(person.id))) {
      throw new Error('Set a reviewer inactive instead of removing them. This keeps their history.');
    }
    const active = new Map(event.team.filter(person => person.active).map(person => [person.id,person.role]));
    const inactive = new Set((competing?.events.flatMap(item => item.team) ?? current.team)
      .filter(person => person.active && !active.has(person.id)).map(person => person.id));
    event.seenReviewEvents = [...current.events,...(current.replacements??[])].filter(item => inactive.has(item.actor) && identifier(item.id)).map(item => item.id);
  } else if (event.kind === 'assign') {
    event.assignee = cleanName(action.assignee);
    event.assigneeName = current.team.find(person => person.id === event.assignee)?.name ?? '';
    event.seenReviewEvents = seenByDrawing.get(event.sheetKey) ?? [];
  } else if (event.kind === 'dismiss') {
    const item = current.held.find(({ event }) => event?.id === action.heldEventId)?.event;
    if (!item || item.kind === 'dismiss') throw new Error('This action is no longer on hold. Refresh to see the latest state.');
    event.sheetKey = context.sheets.has(item.sheetKey) ? item.sheetKey : '';
    event.heldEventId = action.heldEventId;
    event.reason = action.reason ?? '';
  } else {
    const latestAssignment = current.assignmentEvents[event.sheetKey]?.id ?? null;
    event.assignmentBasis = own(action, 'assignmentBasis') ? action.assignmentBasis : latestAssignment;
    if (event.assignmentBasis !== latestAssignment || current.conflicts.some(item => item.kind === 'assign' && item.sheetKey === event.sheetKey)) {
      throw new Error('This drawing’s assignment changed. Refresh the shared review before saving.');
    }
    if (event.kind === 'confirm') {
      event.confirmed = action.confirmed;
      if (action.reviewBasis !== undefined) event.reviewBasis = [...action.reviewBasis].sort(compare);
      if (event.confirmed && event.reviewBasis !== undefined &&
          JSON.stringify(event.reviewBasis) !== JSON.stringify(sharedSheetReviewBasis(current, event.sheetKey))) {
        throw new Error('The drawing review changed before confirmation. Refresh and review the latest decisions.');
      }
    }
    else {
      event.issueKey = action.issueKey;
      if (event.kind === 'correction') event.correction = { field: action.correction?.field, value: action.correction?.value,
        ...(action.correction?.verify===true?{verify:true,...(action.correction.field==='history'?{previousRevision:action.correction.previousRevision??''}:{})}:{}) };
      else event.decision = { outcome: event.kind === 'return' ? 'return' : action.decision?.outcome, reason: action.decision?.reason ?? '' };
    }
  }
  const problem = validateEvent(pack, context, event);
  if (problem) throw new Error(problem);
  if (event.kind === 'dismiss' || event.kind === 'team') return event;
  const kind = scopeOf(event.kind), key = targetOf(event);
  const conflict = current.conflicts.find(item => item.kind === kind && item.key === key);
  const head = (kind === 'assign' ? current.assignmentEvents :
    kind === 'correction' ? current.corrections : kind === 'confirm' ? current.confirmations : current.decisions)[key];
  if (conflict) {
    if (JSON.stringify(event.resolve) !== JSON.stringify(conflict.events.map(item => item.id).sort(compare))) {
      throw new Error('Conflicting actions are on hold. Resolve them before saving.');
    }
  } else if (event.resolve !== undefined || event.basis !== (head?.id ?? null)) throw new Error(advanceError);
  return event;
}

export async function writeSharedReviewEvents(folder, expectedPack, actions) {
  if (!Array.isArray(actions) || !actions.length || actions.length > 5000) {
    throw new Error('Choose between one and 5,000 review actions.');
  }
  const current = await readSharedReview(folder);
  const context = {...validatePack(current.pack),members:current.team.filter(person => person.active).map(person => person.id),roster:current.team};
  const seenByDrawing = new Map();
  if (actions.some(action => action.kind === 'assign')) {
    for (const item of current.events) {
      if (item.kind === 'assign' || item.kind === 'dismiss' || !identifier(item.id)) continue;
      if (!seenByDrawing.has(item.sheetKey)) seenByDrawing.set(item.sheetKey, []);
      seenByDrawing.get(item.sheetKey).push(item.id);
    }
  }
  const events = actions.map(action => prepareEvent(current, expectedPack, action, context, seenByDrawing));
  if (new Set(events.map(event => JSON.stringify([scopeOf(event.kind), targetOf(event)]))).size !== events.length) {
    throw new Error('This batch contains two actions for the same review target. Nothing was written.');
  }
  const journal = await folder.getDirectoryHandle(journalName);
  const saved = [], failed = [];
  for (let i = 0; i < events.length; i += 6) {
    const batch = events.slice(i, i + 6);
    const writes = await Promise.allSettled(batch.map(event =>
      writeNewFile(journal, `${eventPrefix}${event.id}.json`, event)));
    for (const [index, write] of writes.entries()) {
      if (write.status === 'fulfilled') saved.push(batch[index]);
      else failed.push({ event: batch[index], error: write.reason });
    }
  }
  if (failed.length) {
    throw Object.assign(new Error(`${saved.length} of ${events.length} changes were confirmed saved. Refresh before retrying the rest. ${failed[0].error.message ?? ''}`), { saved, failed });
  }
  return saved;
}

export async function writeSharedReviewEvent(folder, expectedPack, action) {
  return (await writeSharedReviewEvents(folder, expectedPack, [action]))[0];
}

export async function writeSharedReplacements(folder, expectedPack, actorId, drafts) {
  if(!drafts.length||drafts.length>5000)throw new Error('Choose between 1 and 5,000 corrected PDFs.');
  const current=await readSharedReview(folder,{verify:true});
  if(current.pack.id!==expectedPack.id||current.pack.version!==expectedPack.version)throw new Error('The shared review changed. Reopen it before replacing drawings.');
  const actor=current.team.find(person=>person.id===actorId&&person.active);
  if(!actor)throw new Error('Choose an active reviewer before replacing drawings.');
  if(current.conflicts.some(item=>item.kind==='team'))throw new Error('Resolve team conflicts before replacing drawings.');
  if(new Set(drafts.map(record=>record.fromKey)).size!==drafts.length)throw new Error('Two updated PDFs target the same drawing.');
  const active=new Map(current.pack.snapshot.inputs.map(input=>[input.key,input]));
  const records=drafts.map(draft=>{
    const source=active.get(draft.fromKey);
    if(!source||source.hash!==draft.fromHash)throw new Error('A drawing was already replaced. Refresh and match the updated PDFs again.');
    const heads=current.replacementHeads.get(source.key)??[];
    const expected=heads.length>1?heads.map(record=>record.id).sort():[];
    if(JSON.stringify(expected)!==JSON.stringify(draft.resolves??[]))throw new Error('A competing correction changed. Refresh before resolving it.');
    return {...draft,actor:actor.id,actorName:actor.name,packId:current.pack.id,teamBasis:current.teamHead?.id??null};
  });
  // Validate all candidate records before writing anything.
  if(deriveReplacementSnapshot(current.pack.snapshot,records.map(r=>({...r,resolves:[]}))).invalid.length)throw new Error('Invalid corrected PDF or extraction record.');
  const journal=await folder.getDirectoryHandle(journalName);
  const saved=[];
  for(const record of records){
    try{await writeNewFile(journal,`${replacementPrefix}${record.id}.json`,record);saved.push(record);}
    catch(error){throw Object.assign(new Error(saved.length+' of '+records.length+' corrections saved. Refresh to confirm before retrying. '+error.message),{saved});}
  }
  return saved;
}

function validSharedProjectPin(pin){
  return object(pin)&&/^[a-f0-9-]{36}$/.test(pin.projectId??'')&&/^[a-f0-9]{64}$/.test(pin.hash??'')&&
    Number.isSafeInteger(pin.version)&&pin.version>0&&limit(pin.name,100)&&Boolean(pin.name.trim());
}
export async function writeSharedProjectLink(folder,expectedPack,actorId,pin){
  if(!validSharedProjectPin(pin))throw new Error('Invalid published project version.');
  const current=await readSharedReview(folder,{verify:true});
  if(current.pack.id!==expectedPack.id||current.pack.version!==expectedPack.version)throw new Error('The shared review changed. Reopen it before linking a project.');
  const actor=current.team.find(person=>person.id===actorId&&person.active);
  if(!actor||current.conflicts.some(item=>item.kind==='team'))throw new Error('Choose an active reviewer and resolve team conflicts before linking.');
  if(current.projectLinkConflict)throw new Error('Conflicting project links exist; resolve them with your review team before completing.');
  const existing=current.pack.snapshot.projectPin??current.projectLink?.projectPin;
  if(existing){
    if(JSON.stringify(existing)===JSON.stringify(pin))return current;
    throw new Error('This shared review is already linked to another published project version.');
  }
  const record={type:'dcw-shared-project-link',format,id:crypto.randomUUID(),packId:current.pack.id,packVersion:current.pack.version,
    projectPin:pin,actor:actor.id,actorName:actor.name,at:new Date().toISOString(),teamBasis:current.teamHead?.id??null};
  const journal=await folder.getDirectoryHandle(journalName);
  await writeNewFile(journal,projectLinkPrefix+record.id+'.json',record);
  const next=await readSharedReview(folder,{verify:true});
  if(next.projectLinkConflict||JSON.stringify(next.projectLink?.projectPin)!==JSON.stringify(pin))
    throw new Error('The project link could not be verified; refresh and check for competing links.');
  return next;
}
