import test from 'node:test';
import assert from 'node:assert/strict';
import { canLead, normaliseProfileTeam, resolveProfileTeam, validateTeam } from '../src/team-model.js';

test('a person’s role is scoped to their profile; directory names are resolved by stable ID', () => {
  const savedA = {members:[{id:'sam',name:'Sam Taylor',role:'lead'}]};
  const savedB = {members:[{id:'sam',name:'Sam Taylor',role:'reviewer'}]};
  const directory = [{id:'sam',name:'Sam T'}];
  const left = resolveProfileTeam(savedA,directory);
  const right = resolveProfileTeam(savedB,directory);
  assert.equal(canLead(left,'sam'),true);
  assert.equal(canLead(right,'sam'),false);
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
  assert.throws(() => validateTeam([team[1]],{requireLead:true}),/Lead reviewer/);
  assert.doesNotThrow(() => validateTeam([])); // Solo profiles need no team.
});
