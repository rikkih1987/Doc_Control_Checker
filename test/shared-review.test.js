import test from 'node:test';
import assert from 'node:assert/strict';
import {
  deriveSharedReview, publishSharedReview, readSharedReview, sharedDecisionKey, sharedSheetKey,
  writeSharedReviewEvent, writeSharedReviewEvents, writeSharedProjectLink,
} from '../src/shared-review.js';

const missing = () => new DOMException('Missing', 'NotFoundError');
class Directory {
  constructor(store = new Map(), behavior = {}) { this.store = store; this.behavior = behavior; this.kind = 'directory'; }
  async *entries() { for (const [name, entry] of this.store) yield [name, entry]; }
  async getDirectoryHandle(name, { create } = {}) {
    if (!this.store.has(name)) {
      if (!create) throw missing();
      this.store.set(name, new Directory(new Map(), this.behavior));
    }
    return this.store.get(name);
  }
  async getFileHandle(name, { create } = {}) {
    if (!this.store.has(name)) {
      if (!create) throw missing();
      const state = { text: '', revision: Date.now() };
      const behavior = this.behavior;
      this.store.set(name, {
        kind: 'file', state,
        async getFile() { return { size: state.text.length, lastModified: state.revision, text: async () => state.text }; },
        async createWritable() {
          if (behavior.denyWrite && name.startsWith('decision-')) throw new DOMException('Test share unavailable', 'NotAllowedError');
          let draft;
          return {
            write: async text => { draft = text; },
            close: async () => { state.text = draft; state.revision++; },
            abort: async () => { draft = undefined; },
          };
        },
      });
    }
    return this.store.get(name);
  }
  async removeEntry(name) { this.store.delete(name); }
}

const rows = [
  { inputKey: 'drawing-a', number: 1, values: { number: { value: 'S-1001' } } },
  { inputKey: 'drawing-b', number: 1, values: { number: { value: 'S-1002' } } },
];
const [a, b] = rows.map(sharedSheetKey);
const key = sharedDecisionKey(a, 'test-issue');
const snapshot = {
  type: 'hdr-doc-control-session', version: 1, templates: [], rows,
  inputs: rows.map((row, i) => ({ key: row.inputKey, name: `${row.inputKey}.pdf`, hash: String(i + 1).repeat(64), pages: 1 })),
};
const decision = (actor, sheetKey = a, outcome = 'approve') => ({
  kind: 'decision', actor, sheetKey, issueKey: 'test-issue', decision: { outcome, reason: 'Test decision' },
});
async function fixture() {
  const folder = new Directory();
  const { pack } = await publishSharedReview(folder, {
    snapshot, lead: 'Rikki', reviewers: ['Alex', 'Priya'], assignments: { [a]: 'Alex', [b]: 'Priya' },
  });
  return { folder, other: new Directory(folder.store, folder.behavior), pack };
}

test('workers on separate assigned sheets publish to one immutable journal and see each other’s actions', async () => {
  const { folder, other, pack } = await fixture();
  await Promise.all([
    writeSharedReviewEvent(folder, pack, decision('Alex')),
    writeSharedReviewEvent(other, pack, decision('Priya', b, 'reject')),
  ]);
  const [first, second] = await Promise.all([readSharedReview(folder), readSharedReview(other)]);
  assert.equal(first.decisions[key].actor, 'Alex');
  assert.equal(first.decisions[sharedDecisionKey(b, 'test-issue')].decision.outcome, 'reject');
  assert.equal(first.events.length, 2);
  assert.deepEqual(first.decisions, second.decisions);
  assert.deepEqual(first.pack.snapshot, snapshot);
  assert.match(second.lastSyncedAt, /Z$/);
});

test('simultaneous incompatible decisions are held; only an explicit resolution supersedes both', async () => {
  const { folder, other, pack } = await fixture();
  await Promise.all([
    writeSharedReviewEvent(folder, pack, decision('Alex')),
    writeSharedReviewEvent(other, pack, decision('Rikki', a, 'reject')),
  ]);
  const view = await readSharedReview(folder);
  assert.equal(view.conflicts.length, 1);
  assert.equal(view.conflicts[0].events.length, 2);
  assert.equal(view.decisions[key], undefined);
  await assert.rejects(writeSharedReviewEvent(folder, pack, decision('Rikki')), /on hold/);
  const resolved = await writeSharedReviewEvent(folder, pack, {
    ...decision('Alex'), resolve: view.conflicts[0].events.map(event => event.id),
  });
  const latest = await readSharedReview(other);
  assert.equal(latest.conflicts.length, 0);
  assert.equal(latest.decisions[key].id, resolved.id);
  assert.equal(latest.events.length, 3);
  await assert.rejects(writeSharedReviewEvent(folder, pack, decision('Alex')), /shared item changed/);
});

test('assignment changes, corrections, confirmations and deliberate clears have independent histories', async () => {
  const { folder, pack } = await fixture();
  const original = await writeSharedReviewEvent(folder, pack, decision('Alex'));
  // Unassigned reviewers can record a new decision on the same sheet, but not overwrite stale history.
  const unassigned = await writeSharedReviewEvent(folder, pack, {...decision('Priya'),issueKey:'unassigned-issue'});
  assert.equal(unassigned.actor,'Priya');
  const assignment = await writeSharedReviewEvent(folder, pack, { kind: 'assign', actor: 'Rikki', sheetKey: a, assignee: 'Priya' });
  await assert.rejects(writeSharedReviewEvent(folder, pack, { ...decision('Alex'), basis: original.id, assignmentBasis: null }), /assignment changed/);
  const correction = await writeSharedReviewEvent(folder, pack, {
    kind: 'correction', actor: 'Priya', sheetKey: a, issueKey: 'field:number',
    correction: { field: 'number', value: 'S-1010' }, assignmentBasis: assignment.id,
  });
  await writeSharedReviewEvent(folder, pack, {
    kind: 'confirm', actor: 'Priya', sheetKey: a, confirmed: true, assignmentBasis: assignment.id,
  });
  const clear = await writeSharedReviewEvent(folder, pack, { ...decision('Priya', a, 'clear'), basis: original.id });
  const latest = await readSharedReview(folder);
  assert.equal(latest.assignments[a], 'Priya');
  assert.equal(latest.assignmentEvents[a].id, assignment.id);
  assert.equal(latest.corrections[sharedDecisionKey(a, 'field:number')].id, correction.id);
  assert.equal(latest.confirmations[a].confirmed, true);
  assert.equal(latest.decisions[key].id, clear.id);
  assert.equal(latest.decisions[key].decision.outcome, 'clear');
  assert.deepEqual(latest.held, []);
});

test('batch validates all targets before writing; incompatible pack versions are rejected and old records held', async () => {
  const { folder, pack } = await fixture();
  await assert.rejects(writeSharedReviewEvents(folder, pack, [decision('Alex'), decision('Alex')]), /same review target/);
  assert.equal((await readSharedReview(folder)).events.length, 0);
  await assert.rejects(writeSharedReviewEvent(folder, { ...pack, version: 2 }, decision('Alex')), /drawing set changed/);
  const [event] = await writeSharedReviewEvents(folder, pack, [decision('Alex'), decision('Priya', b)]);
  const held = deriveSharedReview({ ...pack, version: 2 }, [event]);
  assert.match(held.held[0].reason, /different drawing set version/);
  assert.equal(held.decisions[key], undefined);
  await assert.rejects(publishSharedReview(folder, { snapshot, lead: 'Rikki' }), /already contains a shared review/);
});

test('failed writes do not show as synced; editing or removing existing immutable files is surfaced', async () => {
  const { folder, pack } = await fixture();
  folder.behavior.denyWrite = true;
  await assert.rejects(writeSharedReviewEvent(folder, pack, decision('Alex')), /0 of 1 changes were confirmed saved/);
  assert.equal((await readSharedReview(folder)).events.length, 0);
  folder.behavior.denyWrite = false;
  const event = await writeSharedReviewEvent(folder, pack, decision('Alex'));
  await readSharedReview(folder);
  const journal = await folder.getDirectoryHandle('DC Wizard changes');
  const name = `decision-${event.id}.json`;
  const file = await journal.getFileHandle(name);
  file.state.text = JSON.stringify({ ...event, decision: { outcome: 'reject', reason: 'Edited outside app' } });
  await assert.rejects(readSharedReview(folder, { verify: true }), /edited outside DC Wizard/);
  await journal.removeEntry(name);
  await assert.rejects(readSharedReview(folder), /previously synced decision file is missing/);
});

test('competing publication never overwrites either baseline; readers refuse an ambiguous folder', async () => {
  const folder = new Directory();
  await Promise.allSettled([
    publishSharedReview(folder, { snapshot, lead: 'Rikki' }),
    publishSharedReview(folder, { snapshot, lead: 'Alex' }),
  ]);
  const published = [...folder.store.keys()].filter(name => name.startsWith('DCW-pack-'));
  assert.equal(published.length, 2);
  await assert.rejects(readSharedReview(folder), /Multiple shared reviews/);
});

test('new malformed files prevent a successful-sync timestamp, then recovery loads the valid records', async () => {
  const { folder, pack } = await fixture();
  const event = await writeSharedReviewEvent(folder, pack, decision('Alex'));
  const before = await readSharedReview(folder);
  const journal = await folder.getDirectoryHandle('DC Wizard changes');
  await journal.getFileHandle('decision-unknown-id.json', { create: true });
  await assert.rejects(readSharedReview(folder), /not readable as a complete review record/);
  assert.equal(before.decisions[key].id, event.id);
  await journal.removeEntry('decision-unknown-id.json');
  assert.equal((await readSharedReview(folder)).decisions[key].id, event.id);
});

test('reassignment preserves reviewed history but holds an old reviewer’s concurrent unseen action', async () => {
  const { folder, other, pack } = await fixture();
  const historical = await writeSharedReviewEvent(folder, pack, decision('Alex'));
  const [late, reassignment] = await Promise.all([
    writeSharedReviewEvent(folder, pack, { ...decision('Alex'), issueKey: 'second-issue' }),
    writeSharedReviewEvent(other, pack, { kind: 'assign', actor: 'Rikki', sheetKey: a, assignee: 'Priya' }),
  ]);
  const view = await readSharedReview(folder);
  assert.equal(view.assignments[a], 'Priya');
  assert.equal(view.decisions[key].id, historical.id);
  assert.equal(view.decisions[sharedDecisionKey(a, late.issueKey)], undefined);
  assert.deepEqual(reassignment.seenReviewEvents, [historical.id]);
  assert.deepEqual(view.held.map(item => item.event.id), [late.id]);
  const dismissal = await writeSharedReviewEvent(other, pack, {
    kind: 'dismiss', actor: 'Priya', sheetKey: a, heldEventId: late.id, reason: 'Superseded by reassignment',
  });
  const latest = await readSharedReview(folder);
  assert.equal(latest.dismissals[late.id].id, dismissal.id);
  assert.equal(latest.decisions[sharedDecisionKey(a, late.issueKey)], undefined);
  assert.deepEqual(latest.held, []);
  assert.equal(latest.events.length, 4);
  await assert.rejects(writeSharedReviewEvent(other, pack, {
    kind: 'dismiss', actor: 'Rikki', sheetKey: a, heldEventId: historical.id,
  }), /no longer on hold/);
});

test('any reviewer can acknowledge a well-formed stale-pack record with an unknown drawing without deleting it', async () => {
  const { folder, other, pack } = await fixture();
  const original = await writeSharedReviewEvent(folder, pack, decision('Alex'));
  const foreign = { ...original, id: crypto.randomUUID(), packVersion: pack.version + 1, sheetKey: 'absent' };
  const journal = await folder.getDirectoryHandle('DC Wizard changes');
  const file = await journal.getFileHandle(`decision-${foreign.id}.json`, { create: true });
  const writer = await file.createWritable();
  await writer.write(JSON.stringify(foreign));
  await writer.close();
  assert.match((await readSharedReview(other)).held[0].reason, /different drawing set version/);
  const dismissal = await writeSharedReviewEvent(folder, pack, {
    kind: 'dismiss', actor: 'Rikki', sheetKey: foreign.sheetKey, heldEventId: foreign.id,
  });
  const renewed = await readSharedReview(other, { verify: true });
  assert.deepEqual(renewed.held, []);
  assert.equal(renewed.dismissals[foreign.id].id, dismissal.id);
  assert.equal(renewed.events.find(event => event.id === foreign.id).sheetKey, 'absent');
});

test('a zero-byte temporary placeholder retries and reads the completed record without an interrupted sync', async () => {
  const { folder, other, pack } = await fixture();
  const journal = await folder.getDirectoryHandle('DC Wizard changes');
  const getFileHandle = journal.getFileHandle.bind(journal);
  let started, resume;
  const paused = new Promise(resolve => { started = resolve; });
  const finish = new Promise(resolve => { resume = resolve; });
  journal.getFileHandle = async (name, opts) => {
    const handle = await getFileHandle(name, opts);
    if (opts?.create) {
      const createWritable = handle.createWritable.bind(handle);
      handle.createWritable = async () => {
        const stream = await createWritable();
        return { ...stream, async close() { started(); await finish; await stream.close(); } };
      };
    }
    return handle;
  };
  const saving = writeSharedReviewEvent(folder, pack, decision('Alex'));
  await paused;
  const reading = readSharedReview(other);
  setTimeout(resume, 25);
  const [saved, view] = await Promise.all([saving, reading]);
  assert.equal(view.decisions[key].id, saved.id);
});

test('team updates preserve assignments and audit names while adding, renaming and deactivating reviewers', async () => {
  const {folder,other,pack} = await fixture();
  const first = await writeSharedReviewEvent(folder,pack,decision('Alex'));
  const before = await readSharedReview(folder);
  const team = [...before.team.map(person => person.id === 'Alex' ? {...person, name:'Alex Morgan',active:false} : person),
    {id:'new-reviewer',name:'Sam Taylor',active:true}];
  const update = await writeSharedReviewEvent(folder,pack,{kind:'team',actor:'Rikki',team,basis:null});
  const next = await readSharedReview(other,{verify:true});
  assert.equal(next.teamHead.id,update.id);
  assert.equal(next.assignments[a],'Alex');
  assert.equal(next.decisions[key].id,first.id);
  assert.equal(next.decisions[key].actorName,'Alex');
  assert.deepEqual(next.pack.snapshot,snapshot);
  await assert.rejects(writeSharedReviewEvent(other,pack,decision('Alex')), /inactive/);
  await assert.rejects(writeSharedReviewEvent(other,pack,{kind:'assign',actor:'Rikki',sheetKey:b,assignee:'Alex'}), /Invalid assignment/);
  const assignment = await writeSharedReviewEvent(folder,pack,{kind:'assign',actor:'Rikki',sheetKey:a,assignee:'new-reviewer'});
  assert.equal(assignment.assigneeName,'Sam Taylor');
  const confirm = await writeSharedReviewEvent(other,pack,{kind:'confirm',actor:'new-reviewer',sheetKey:a,confirmed:true});
  assert.equal(confirm.actorName,'Sam Taylor');
  assert.equal((await readSharedReview(folder)).decisions[key].actorName,'Alex');
  assert.deepEqual((await readSharedReview(folder)).held,[]);
});

test('a deactivation holds unseen stale actions without losing synced reviews', async () => {
  const {folder,pack} = await fixture();
  const old = await writeSharedReviewEvent(folder,pack,decision('Alex'));
  const first = await readSharedReview(folder);
  const roster = first.team.map(person => person.id === 'Alex' ? {...person,active:false} : person);
  const update = await writeSharedReviewEvent(folder,pack,{kind:'team',actor:'Rikki',team:roster,basis:null});
  const stale = {...old,id:'unseen-action-123',basis:old.id,decision:{outcome:'reject',reason:'From offline view'}};
  const reviewed = deriveSharedReview(pack,[old,stale,update]);
  assert.equal(reviewed.decisions[key].id,old.id);
  assert.match(reviewed.held[0].reason,/made inactive/);
  const resumed = await writeSharedReviewEvent(folder,pack,{kind:'team',actor:'Rikki',team:first.team,basis:update.id});
  const confirm = await writeSharedReviewEvent(folder,pack,{kind:'confirm',actor:'Alex',sheetKey:a,confirmed:true});
  assert.equal(confirm.teamBasis,resumed.id);
  assert.equal((await readSharedReview(folder)).held.length,0);
});

test('two team changes from the same starting point are held until explicitly resolved', async () => {
  const {folder,other,pack} = await fixture();
  const {team} = await readSharedReview(folder);
  const edit = (name) => ({kind:'team',actor:'Rikki',team:team.map(person => person.id === 'Alex' ? {...person,name} : person),basis:null});
  await Promise.all([writeSharedReviewEvent(folder,pack,edit('Alex Morgan')),writeSharedReviewEvent(other,pack,{...edit('Alex M'),actor:'Alex'})]);
  const conflict = (await readSharedReview(folder)).conflicts[0];
  assert.equal(conflict.kind,'team');
  await assert.rejects(writeSharedReviewEvent(folder,pack,decision('Alex')), /conflicting team changes/);
  await writeSharedReviewEvent(folder,pack,{...edit('Alex Morgan'),actor:'Priya',resolve:conflict.events.map(event => event.id)});
  const after = await readSharedReview(other);
  assert.equal(after.conflicts.length,0);
  assert.equal(after.team.find(person => person.id === 'Alex').name,'Alex Morgan');
  await assert.rejects(writeSharedReviewEvent(folder,pack,edit('Stale change')), /shared item changed/);
});

const roles = [
  {id:'lead-alex',name:'Alex Morgan',role:'lead',active:true},
  {id:'lead-priya',name:'Priya Shah',role:'lead',active:true},
  {id:'review-sam',name:'Sam Taylor',role:'reviewer',active:true},
];

async function rolesFixture() {
  const folder = new Directory();
  const {pack} = await publishSharedReview(folder,{snapshot,lead:'lead-alex',team:structuredClone(roles)});
  return {pack,folder,other:new Directory(folder.store,folder.behavior)};
}

test('all active reviewers have assignment and conflict-resolution rights with individual audit names', async () => {
  const {pack,folder,other} = await rolesFixture();
  await writeSharedReviewEvent(folder,pack,{kind:'assign',actor:'lead-priya',sheetKey:b,assignee:'review-sam'});
  const assigned=(await readSharedReview(other)).assignmentEvents[b];
  await writeSharedReviewEvent(other,pack,{kind:'assign',actor:'review-sam',sheetKey:b,assignee:'lead-alex',basis:assigned.id});
  await Promise.all([
    writeSharedReviewEvent(folder,pack,decision('review-sam',b)),
    writeSharedReviewEvent(other,pack,decision('lead-alex',b,'reject')),
  ]);
  const clash = (await readSharedReview(folder)).conflicts[0];
  const resolution = await writeSharedReviewEvent(other,pack,{...decision('lead-priya',b,'return'),resolve:clash.events.map(event => event.id)});
  const next = await readSharedReview(folder,{verify:true});
  assert.equal(next.conflicts.length,0);
  assert.equal(next.decisions[sharedDecisionKey(b,'test-issue')].id,resolution.id);
  assert.equal(resolution.actorName,'Priya Shah');
  assert.deepEqual(next.team,roles.map(person=>({...person,role:'reviewer'})));
});

test('any reviewer can make a colleague inactive, but not the last active reviewer', async () => {
  const {pack,folder} = await rolesFixture();
  const prior = await writeSharedReviewEvent(folder,pack,{kind:'assign',actor:'lead-alex',sheetKey:a,assignee:'review-sam'});
  const split = roles.map(person => ({...person,role:'reviewer',active:person.id !== 'lead-alex'}));
  const change = await writeSharedReviewEvent(folder,pack,{kind:'team',actor:'review-sam',team:split,basis:null});
  await assert.rejects(writeSharedReviewEvent(folder,pack,{kind:'assign',actor:'lead-alex',sheetKey:b,assignee:'review-sam'}),/inactive/);
  await assert.rejects(writeSharedReviewEvent(folder,pack,{kind:'team',actor:'lead-priya',
    team:split.map(person => ({...person,active:false})),basis:change.id}),/at least one active reviewer/);
  const stale = {...prior,id:'old-lead-write-123',sheetKey:b};
  const read = deriveSharedReview(pack,[prior,change,stale]);
  assert.equal(read.assignments[a],'review-sam');
  assert.equal(read.assignments[b],undefined);
  assert.match(read.held[0].reason,/made inactive/);
  assert.equal(read.team.find(person => person.id === 'lead-alex').active,false);
  assert.equal(read.pack,undefined); // Projection does not rewrite the published baseline.
  assert.equal(pack.team[0].active,true);
});

test('legacy review actions retain original authority and held actions remain held, but new equal actions are allowed', async () => {
  const {pack:modern} = await rolesFixture();
  const {permissions,publisher,...base}=modern;
  const pack={...base,team:roles};
  const fields={type:'dcw-shared-review-event',format:1,packId:pack.id,packVersion:pack.version,at:new Date().toISOString(),
    kind:'assign',sheetKey:a,basis:null,assignee:'review-sam'};
  const historic={...fields,id:'old-invalid-action',actor:'review-sam'};
  const updated={...fields,id:'new-equal-action',actor:'review-sam',permissions:'equal-reviewers'};
  const latest=deriveSharedReview(pack,[historic,updated]);
  assert.equal(latest.assignmentEvents[a].id,updated.id);
  assert.deepEqual(latest.held.map(item=>item.event.id),[historic.id]);
  assert.match(latest.held[0].reason,/Invalid assignment/);
});

test('concurrent team changes show the last agreed roster until a reviewer resolves them', async () => {
  const {pack,folder,other} = await rolesFixture();
  const promoted = roles.map(person => ({...person,role:'reviewer'}));
  const promote = await writeSharedReviewEvent(folder,pack,{kind:'team',actor:'lead-priya',team:promoted,basis:null});
  const left = promoted.map(person => person.id === 'lead-alex' ? {...person,name:'Alex M'} : person);
  const right = promoted.map(person => person.id === 'lead-priya' ? {...person,name:'Priya S'} : person);
  await Promise.all([
    writeSharedReviewEvent(folder,pack,{kind:'team',actor:'lead-alex',team:left,basis:promote.id}),
    writeSharedReviewEvent(other,pack,{kind:'team',actor:'review-sam',team:right,basis:promote.id}),
  ]);
  const conflict = await readSharedReview(folder);
  assert.equal(conflict.teamHead.id,promote.id);
  assert.deepEqual(conflict.team,promoted);
  const resolved = await writeSharedReviewEvent(other,pack,{kind:'team',actor:'review-sam',
    team:right,resolve:conflict.conflicts[0].events.map(event => event.id)});
  const next = await readSharedReview(folder);
  assert.equal(next.teamHead.id,resolved.id);
  assert.deepEqual(next.team,right);
  assert.equal(next.conflicts.length,0);
  assert.equal(next.held.length,0);
});

test('any active reviewer can publish, including a member with a historical reviewer role', async () => {
  const {pack}=await publishSharedReview(new Directory(),{snapshot,publisher:'review-sam',team:roles});
  assert.equal(pack.publisher,'review-sam');
  assert.ok(pack.team.every(member=>member.role==='reviewer'));
  await assert.rejects(publishSharedReview(new Directory(),{snapshot,publisher:'review-sam',team:roles.map(member=>member.id==='review-sam'?{...member,active:false}:member)}),/valid publishing reviewer/);
});

test('explicit verification metadata is preserved across competing reviewers and conflict resolution', async()=>{
  const {folder,other,pack}=await fixture();
  const verify=(actor,value)=>({kind:'correction',actor,sheetKey:a,issueKey:'field:revision',correction:{field:'revision',value,verify:true}});
  await Promise.all([writeSharedReviewEvent(folder,pack,verify('Alex','P01')),writeSharedReviewEvent(other,pack,verify('Priya','P02'))]);
  const state=await readSharedReview(folder,{verify:true});
  assert.equal(state.conflicts.length,1);
  assert.equal(state.corrections[sharedDecisionKey(a,'field:revision')],undefined);
  await writeSharedReviewEvent(folder,pack,{...verify('Rikki','P01'),resolve:state.conflicts[0].events.map(event=>event.id)});
  const second=await readSharedReview(other,{verify:true});
  assert.equal(second.conflicts.length,0);
  assert.equal(second.corrections[sharedDecisionKey(a,'field:revision')].correction.verify,true);
  assert.equal(second.corrections[sharedDecisionKey(a,'field:revision')].correction.value,'P01');
});

test('unlinked shared review can attach an immutable project reference without rewriting pack or decisions',async()=>{
 const {folder,other,pack}=await fixture();
 await writeSharedReviewEvent(folder,pack,decision('Alex'));
 const pin={projectId:crypto.randomUUID(),hash:'a'.repeat(64),version:1,name:'MOR1A'};
 const linked=await writeSharedProjectLink(folder,pack,'Priya',pin);
 assert.deepEqual(linked.projectLink.projectPin,pin);
 assert.deepEqual(linked.pack.snapshot,snapshot);
 assert.equal(linked.decisions[key].actor,'Alex');
 assert.equal(linked.assignments[a],'Alex');
 const remote=await readSharedReview(other,{verify:true});
 assert.deepEqual(remote.projectLink.projectPin,pin);
 assert.equal(remote.projectLinkConflict,false);
 assert.equal((await writeSharedProjectLink(other,pack,'Alex',pin)).projectLinks.length,1);
 await assert.rejects(writeSharedProjectLink(other,pack,'Alex',{...pin,projectId:crypto.randomUUID()}),/already linked/);
 // An independently introduced incompatible link is detected rather than silently chosen.
 const journal=await folder.getDirectoryHandle('DC Wizard changes');
 const second={...linked.projectLink,id:crypto.randomUUID(),projectPin:{...pin,projectId:crypto.randomUUID()}};
 const file=await journal.getFileHandle('project-link-'+second.id+'.json',{create:true});
 const writer=await file.createWritable();await writer.write(JSON.stringify(second));await writer.close();
 const conflicted=await readSharedReview(other,{verify:true});
 assert.equal(conflicted.projectLinkConflict,true);
 assert.equal(conflicted.projectLink,null);
 assert.equal(conflicted.decisions[key].actor,'Alex');
});
