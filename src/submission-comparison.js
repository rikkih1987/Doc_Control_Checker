import { drawingOutcomes, fieldOutcomes } from './reference-comparison.js';

export function summariseSubmissionComparison({required=false, configured=false, seen=false, stale=false, comparison, rows, globalScope=true, source='', readAt='', details=false}={}) {
  const mode=required?'required':configured?'optional':'not-configured';
  const policy=required?'Required':configured?'Optional':'Not configured';
  const base={mode, policy, status:'not-run', label:configured||required?policy+' · Not run':policy,
    checked:0,matches:0,unresolved:0,referenceOnly:0,source:'',readAt:'',blockers:[],drawings:[],registerOnly:[]};
  if (!seen || !comparison || stale) {
    if (required) base.blockers.push(stale?'The required register comparison uses an outdated source or different mapping. Reload the register in Step 5: Compare.':
      'Run the required reference register comparison in Step 5: Compare.');
    if (stale) {base.status='stale';base.label=policy+' · Refresh needed';}
    return base;
  }
  const selected=rows?new Set(rows):null;
  const identified=comparison.drawings.filter(item=>item.row&&(!selected||selected.has(item.row)));
  const represented=new Set(identified.map(item=>item.row));
  const drawings=[...identified,...(rows??[]).filter(row=>!represented.has(row)).map(row=>({
    row,kind:'review',detail:'No register comparison result recorded for this drawing.',checks:[]
  }))];
  const registerOnly=globalScope?comparison.drawings.filter(item=>item.kind==='referenceOnly'):[];
  const pending=Boolean(comparison.coverage?.pending || comparison.coverage?.incomplete || !drawings.length);
  const matches=drawings.filter(item=>item.kind==='complete').length;
  const unresolved=drawings.length-matches;
  const status=pending?'pending':unresolved?'differences':'matched';
  const result={...base,status,source,readAt,checked:drawings.length,matches,unresolved,referenceOnly:registerOnly.length,
    label:policy+' · '+(pending?'Provisional':unresolved?unresolved+' not matched':'All submitted drawings match')};
  if(required&&pending)result.blockers.push('Finish processing the drawing set and recheck the required register comparison.');
  if(required&&unresolved)result.blockers.push(unresolved+' submitted drawing(s) do not fully match the required register. Resolve them in Step 5: Compare.');
  if(details){
    result.drawings=drawings.map(item=>({row:item.row,kind:item.kind,label:drawingOutcomes[item.kind]?.label??'Not compared',detail:item.detail,
      fields:item.checks.filter(check=>check.kind!=='match'&&check.kind!=='unchecked').map(check=>({label:check.label,result:fieldOutcomes[check.kind]?.label,expected:check.expected,extracted:check.extracted}))}));
    result.registerOnly=registerOnly.map(item=>item.number);
  }
  return result;
}
