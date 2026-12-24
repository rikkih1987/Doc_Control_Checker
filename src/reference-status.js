import {groupReferenceRows} from './reference-comparison.js';

// Count unique eligible drawing numbers, duplicate groups and excluded rows
// independently. Preserve the previous status-line counts and definitions.
export function referenceStatusMetrics(rows,stats) {
  const groups=groupReferenceRows(rows);
  const duplicates=[...groups.values()].filter(group=>group.length>1);
  const skippedRows=duplicates.reduce((count,group)=>count+group.length,0);
  return [
    {label:'Expected drawings',value:groups.size-duplicates.length,tone:'ready'},
    {label:'Duplicate numbers',value:duplicates.length,tone:duplicates.length?'warning':'neutral',
      detail:duplicates.length?skippedRows+' rows skipped':undefined},
    ...(stats?[
      {label:'Blank numbers',value:stats.blank,tone:stats.blank?'warning':'neutral'},
      {label:'Outside scope',value:stats.excluded,tone:'neutral'},
      {label:'Rows read',value:stats.scanned,tone:'neutral'},
    ]:[]),
  ];
}

export function drawReferenceStatusMetrics(node,{heading,detail,rows,stats}){
  const doc=node.ownerDocument;
  const make=(tag,className,text)=>{
    const item=doc.createElement(tag);item.className=className;
    if(text!==undefined)item.textContent=text;
    return item;
  };
  const metrics=make('span','reference-status-metrics');
  for(const metric of referenceStatusMetrics(rows,stats)){
    const tile=make('span','reference-status-metric');tile.dataset.tone=metric.tone;
    const number=make('strong','reference-status-number',metric.value.toLocaleString('en-GB'));
    const label=make('span','reference-status-label',metric.label);
    tile.append(number,doc.createTextNode(' '),label);
    if(metric.detail)tile.append(doc.createTextNode(' '),make('small','reference-status-detail',metric.detail));
    metrics.append(tile,doc.createTextNode(' '));
  }
  node.replaceChildren(...(heading?[make('span','reference-status-heading',heading+' ')]:[]),metrics,
    ...(detail?[make('span','reference-status-meta',detail)]:[]));
}
