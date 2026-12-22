import test from 'node:test';
import assert from 'node:assert/strict';
import {addStandardsVersion,adoptStandards,hasProjectOverrides,latestStandards,mappedFieldPurpose,makeStandardsProfile,parseStandardsProfile,standardsFields,standardsRules} from '../src/standards-profile.js';
const rules={drawingChecks:[{field:'number',kind:'mask',values:['S-###']},{field:'custom:MILESTONE',kind:'required'}],
  drawingPackages:[{name:'Private zone',manualOnly:true}],referenceComparisonMode:'required',referenceMapping:null};
test('standards contain rules, declared fields and export defaults but no project data',()=>{
  const profile=makeStandardsProfile('Client A',rules,['Milestone','Zone']);
  assert.equal(profile.revision,1);assert.deepEqual(profile.fields,['Milestone','Zone']);
  assert.equal(profile.rules.referenceComparisonMode,'required');
  assert.equal(profile.rules.drawingPackages,undefined);assert.equal(profile.rules.referenceMapping,undefined);
  assert.equal(parseStandardsProfile({...profile,templates:[{secret:1}],reviewRoster:{members:['private']}}).templates,undefined);
  assert.equal(standardsFields(profile.rules,profile.fields).get('custom:MILESTONE'),'Milestone');
});
test('project retains an independent pinned copy and separate project-only settings',()=>{
  const profile=makeStandardsProfile('Client A',rules,['Milestone']);
  const project=adoptStandards({drawingPackages:[{name:'Alpha',manualOnly:true}],referenceComparisonMode:'optional'},profile);
  assert.equal(project.drawingPackages[0].name,'Alpha');
  assert.equal(project.referenceComparisonMode,'optional');
  assert.equal(hasProjectOverrides(project,profile),true);
  assert.equal(hasProjectOverrides(adoptStandards({},profile,{newProject:true}),profile),false);
  project.drawingChecks[0].values.push('A-###');
  assert.deepEqual(profile.rules.drawingChecks[0].values,['S-###']);
});
test('later versions remain independent; conflicts are rejected',()=>{
  const v1=makeStandardsProfile('Client A',rules);
  const v2=makeStandardsProfile('Client A', {drawingChecks:[]},[],v1);
  const library=addStandardsVersion(addStandardsVersion([],v1),v2);
  assert.equal(library.length,2);assert.equal(latestStandards(library)[0].revision,2);
  assert.deepEqual(addStandardsVersion(library,v1),library);
  assert.throws(()=>addStandardsVersion(library,{...v1,name:'Conflict'}),/Conflicting/);
  assert.equal(v1.rules.drawingChecks.length,2);
});

test('mapped field purpose follows applied check dependencies, not OCR choice',()=>{
  const rules={drawingChecks:[{field:'filename',kind:'filenameComposition',filenameParts:[{field:'number'},{field:'title',separator:' - '}]}]};
  assert.equal(mappedFieldPurpose({id:'number',label:'Drawing number',readMode:'ocr'},rules),'QA check');
  assert.equal(mappedFieldPurpose({id:'title',label:'Title'},rules),'QA check');
  assert.equal(mappedFieldPurpose({id:'status',label:'Status',readMode:'ocr'},rules),'Metadata');
});
