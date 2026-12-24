import assert from 'node:assert/strict';
import test from 'node:test';
import {assignmentWorkload,filterAssignmentRows,unassignedFilter} from '../src/assignment-workload.js';
import {sharedSheetKey} from '../src/shared-review.js';
test('workload counts whole submission and independently filters reviewers, packages and issues',()=>{
 const rows=Array.from({length:5000},(_,i)=>({input:{key:'pdf'+i,name:'D-'+i+'.pdf'},number:1,
  values:{number:{value:'D-'+i},title:{value:'Drawing '+i}},packages:i%2?['Mechanical']:['Structures'],
  issues:i%5===0?[{field:'revision',text:'Wrong revision'}]:[]}));
 const assigned=Object.fromEntries(rows.slice(0,4500).map((row,i)=>[sharedSheetKey(row),i<2500?'alex':'jordan']));
 const team=[{id:'alex'},{id:'jordan'},{id:'priya'}];
 const result=assignmentWorkload(rows,assigned,team);
 assert.equal(result.total,5000);assert.equal(result.assigned,4500);assert.equal(result.unassigned.drawings,500);assert.equal(result.openDrawings,1000);
 assert.deepEqual(result.byPerson.get('alex'),{drawings:2500,openDrawings:500,openIssues:500});
 assert.deepEqual(result.byPerson.get('priya'),{drawings:0,openDrawings:0,openIssues:0});
 assert.equal(filterAssignmentRows(result.items,{assignee:'jordan',packageName:'Structures',issueFilter:'open'}).length,200);
 assert.equal(filterAssignmentRows(result.items,{assignee:unassignedFilter,issueFilter:'clear'}).length,400);
 assert.equal(filterAssignmentRows(result.items,{query:'D-4999.pdf'}).length,1);
});
