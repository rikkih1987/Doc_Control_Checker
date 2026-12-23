import test from 'node:test';
import assert from 'node:assert/strict';
import { canReview, collectTeamDirectory, normaliseProfileTeam, resolveProfileTeam, validateTeam } from '../src/team-model.js';

test('old profile roles collapse to equal reviewer permissions; stable directory IDs are retained', () => {
  const savedA = {members:[{id:'sam',name:'Sam Taylor',role:'lead'}]};
  const savedB = {members:[{id:'sam',name:'Sam Taylor',role:'reviewer'}]};
  const directory = [{id:'sam',name:'Sam T'}];
  const left = resolveProfileTeam(savedA,directory);
  const right = resolveProfileTeam(savedB,directory);
  assert.equal(canReview(left,'sam'),true);
  assert.equal(canReview(right,'sam'),true);
  assert.equal(left[0].name,'Sam T');
  assert.equal(savedA.members[0].name,'Sam Taylor');
  assert.equal(resolveProfileTeam(savedA,[])[0].name,'Sam Taylor'); // Portable profile snapshot.
});

test('older single-lead profile names can be linked to the same reusable people without changing historical files', () => {
  const old = {lead:'Rikki',reviewers:['Alex','alex']};
  const team = resolveProfileTeam(old,[{id:'a',name:'Alex'}]);
  assert.equal(team.length,2);
  assert.equal(team[1].id,'a');
  assert.equal(team[1].role,'reviewer');
  assert.equal(normaliseProfileTeam(old)[1].id,'Alex');
  assert.doesNotThrow(() => validateTeam([team[1]],{requireActive:true}));
  assert.throws(() => validateTeam([],{requireActive:true}),/active reviewer/);
  assert.doesNotThrow(() => validateTeam([])); // Solo profiles need no team.
});

test('existing and imported profile teams fill an empty reusable list with equal reviewer permissions', () => {
  const architecture = {lead:'Alex',reviewers:['Sam']};
  const structure = {members:[{id:'person-stable',name:'Priya',role:'lead'},{id:'sam-from-other-browser',name:'sam',role:'lead'}]};
  const directory = collectTeamDirectory([], [architecture,structure]);
  assert.deepEqual(directory,[{id:'Alex',name:'Alex'},{id:'Sam',name:'Sam'},{id:'person-stable',name:'Priya'}]);
  assert.equal(resolveProfileTeam(architecture,directory).find(person => person.id === 'Sam').role,'reviewer');
  assert.equal(resolveProfileTeam(structure,directory).find(person => person.id === 'Sam').role,'reviewer');
  assert.deepEqual(collectTeamDirectory(directory,[architecture,structure]),directory);
});

test('directory adoption keeps an existing rename or archive and never imports roles to the reusable list', () => {
  const directory = [{id:'local',name:'Sam Taylor',archived:true}];
  const roster = {members:[{id:'local',name:'Samantha Taylor',role:'lead'},{id:'another-id',name:'sam taylor',role:'reviewer'}]};
  assert.deepEqual(collectTeamDirectory(directory,[roster]),directory);
  assert.deepEqual(directory,[{id:'local',name:'Sam Taylor',archived:true}]);
});
