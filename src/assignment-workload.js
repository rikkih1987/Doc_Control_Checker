import { sharedSheetKey } from './shared-review.js';
import { openIssues } from './review-decisions.js';
import { valueOf } from './checks.js';
import { packageKey } from './drawing-manager-model.js';

export const unassignedFilter='@unassigned';
export function assignmentWorkload(rows,assignments={},team=[]){
  const byPerson=new Map(team.map(person=>[person.id,{drawings:0,openDrawings:0,openIssues:0}]));
  const unassigned={drawings:0,openDrawings:0,openIssues:0};
  let assigned=0,openDrawings=0;
  const items=rows.map(row=>{
    const key=sharedSheetKey(row),assignee=assignments[key]??'';
    const issueCount=openIssues(row).length;
    if(assignee)assigned++;
    if(issueCount)openDrawings++;
    const workload=assignee?(byPerson.get(assignee)??{drawings:0,openDrawings:0,openIssues:0}):unassigned;
    if(assignee&&!byPerson.has(assignee))byPerson.set(assignee,workload);
    workload.drawings++;workload.openDrawings+=Number(issueCount>0);workload.openIssues+=issueCount;
    return {row,key,assignee,issueCount};
  });
  return {items,total:rows.length,assigned,unassigned,openDrawings,byPerson};
}
export function filterAssignmentRows(items,{query='',packageName='',assignee='',issueFilter=''}={},nameFor=id=>id){
  const q=String(query).trim().toLocaleLowerCase();
  return items.filter(({row,assignee:owner,issueCount})=>{
    const packages=row.packages??[];
    return (!q||[valueOf(row,'number'),row.input.name,valueOf(row,'title'),...packages,nameFor(owner)].join(' ').toLocaleLowerCase().includes(q))&&
      (!packageName||(packageName==='@none'?!packages.length:packages.some(label=>packageKey(label)===packageKey(packageName))))&&
      (!assignee||(assignee===unassignedFilter?!owner:owner===assignee))&&
      (!issueFilter||(issueFilter==='open'?issueCount>0:issueCount===0));
  });
}
