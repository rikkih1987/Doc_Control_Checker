// A bounded dashboard projection. Keep the full per-rule details lazy for large sets.
export const intakePageSize = 25;
export function intakeSkipped(item) {
  return !String(item.id??'').startsWith('excluded:') && (item.loaded === 'skipped' || item.extraction === 'failed');
}
export function intakeNeedsAction(item) {
  return !String(item.id??'').startsWith('excluded:') && (item.loaded !== 'done' || item.extraction !== 'done' || item.failed || !item.row?.confirmed);
}
export function filterIntakeItems(items, filter, query, drawingNumber) {
  const term=String(query??'').trim().toLocaleLowerCase();
  return items.filter(item=>{
    if(filter==='skipped'&&!intakeSkipped(item))return false;
    if(filter==='needs'&&!intakeNeedsAction(item))return false;
    return !term || [item.name,item.row?drawingNumber(item.row):''].some(value=>String(value??'').toLocaleLowerCase().includes(term));
  });
}
const number = value => Math.max(0,Number(value)||0).toLocaleString('en-GB');
const node=(tag,text='',cls='')=>{const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;return e;};
function badge(text,tone='gray') {const e=node('span',text,'intake-status');e.dataset.tone=tone;return e;}
export function intakeConnection(item) {
  if(String(item.id??'').startsWith('excluded:'))return ['Excluded','gray'];
  if(item.retryPass&&['waiting','active'].includes(item.loaded))return [item.result??'Retry queued','blue'];
  return item.loaded==='done'?['Connected','green']:item.loaded==='skipped'?['Skipped','red']:
    item.loaded==='active'?['Opening PDF','blue']:item.loaded==='waiting'?['Queued','blue']:
      item.row?['Needs reconnect','amber']:['Not connected','gray'];
}
export function intakeExtraction(item) {
  if(item.extraction==='failed')return ['Needs retry','red'];
  if(item.extraction==='done')return item.loaded==='done'?['Extracted','green']:['Saved extraction','blue'];
  if(item.extraction==='active'||item.extraction==='waiting')return [item.result??'Waiting','blue'];
  return ['Not run','gray'];
}
export function createIntakeDashboard(ui,{drawingNumber,onPreview}) {
  let state={items:[],files:0,connected:0,extracted:0,partial:0,ready:0,skipped:0,run:null};
  let selected='all',page=0,painted=-Infinity;
  const search=ui['intake-progress-search'], tbody=ui['intake-progress-rows'];
  const render=(metrics=true)=>{
    const {items,files,connected,extracted,partial,ready,skipped,run,shared,canPreview,scopeLimited}=state;
    if(metrics){
      const retryCount=(run?.loadRetryWaiting??0)+(run?.loadRetryActive??0)+(run?.lanes?.retryWaiting??0)+(run?.lanes?.retryActive??0);
      const values=run?.extract?
        [[connected,'PDFs connected','green'],[extracted,'Fully extracted sheets','blue'],[partial,'Sheets with pending OCR / graphics','amber'],[ready,'Extracted + connected sheets','green']]:
        [[connected,'PDFs connected','green'],[Math.max(0,files-connected),'PDFs to reconnect','amber'],[skipped,'Skipped (PDFs or sheets)','red'],[extracted,'Fully extracted sheets','blue']];
      ui['intake-metrics'].replaceChildren(...values.map(([value,label,tone])=>{
        const e=node('article','','intake-metric');e.dataset.tone=value?tone:'gray';
        e.append(node('strong',number(value)),node('span',label));return e;
      }));
      const status=ui['intake-dashboard-state'];
      status.textContent=run?(retryCount?'Processing · '+number(retryCount)+' retrying/queued':'Processing'):skipped||files>connected?'Needs attention':files?'Drawing set loaded':'Ready to add PDFs';
      status.dataset.tone=run?'blue':skipped||files>connected?'amber':files?'green':'gray';
      ui['intake-dashboard-hint'].textContent=(scopeLimited?'Assigned drawing scope. ':'')+
        (files>connected?'Saved drawing data and decisions are retained. Only the original PDF evidence needs connecting; no re-extraction. ':
          !files?'Manage drawings to choose individual PDFs or a folder. ':'')+
        (shared?'Shared review: extraction is locked. ':run?.extract?'Native text runs before OCR and graphical checks. Partial sheets may be reviewed but cannot be signed off. ':files?'Only outstanding sheets need extraction. ':'')+
        'Extraction totals count sheets; connection totals count files. Extracted does not mean passed or reviewed.';
      ui['intake-full-progress'].disabled=!items.length;
    }
    const matches=filterIntakeItems(items,selected,search.value,drawingNumber);
    const pages=Math.max(1,Math.ceil(matches.length/intakePageSize));
    page=Math.max(0,Math.min(page,pages-1));
    const visible=matches.slice(page*intakePageSize,(page+1)*intakePageSize);
    const focused=tbody.contains(document.activeElement)?document.activeElement.dataset.intakeItem:null;
    const fragment=document.createDocumentFragment();
    for(const item of visible){
      const tr=node('tr');if(intakeSkipped(item))tr.dataset.skipped='true';
      const first=node('td');const n=item.row&&drawingNumber(item.row);
      first.append(node('strong',String(n||item.name||'PDF')),node('small',String(n?item.name:'' )+(item.page?' · page '+item.page:'')));
      if(item.name)first.title=item.name;
      const connection=node('td');connection.append(badge(...intakeConnection(item)));
      const extraction=node('td');extraction.append(badge(...intakeExtraction(item)));
      const review=node('td');
      // Only ask for detailed rule outcomes on the visible 25 rows.
      let reviewText=item.result||'Not run', tone=item.kind==='error'?'red':item.kind==='warning'?'amber':item.kind==='pass'?'green':'gray';
      if(item.extraction!=='done'){reviewText=String(item.id??'').startsWith('excluded:')?'Explicitly excluded':item.checked==='waiting'?'Checks pending':'Not run';tone=item.checked==='waiting'?'blue':'gray';}
      else if(item.row?.confirmed&&item.kind==='pass'){reviewText='Reviewed';tone='green';}
      review.append(badge(reviewText,tone));if(item.reason)review.title=item.reason;
      const action=node('td');const preview=node('button','Preview');preview.type='button';preview.disabled=!canPreview||item.loaded!=='done';
      preview.dataset.intakeItem=item.id;
      preview.setAttribute('aria-label','Preview '+item.name+(item.page?' page '+item.page:''));
      preview.onclick=()=>onPreview(item);action.append(preview);
      tr.append(first,connection,extraction,review,action);fragment.append(tr);
    }
    tbody.replaceChildren(fragment);
    if(focused) [...tbody.querySelectorAll('button')].find(control=>control.dataset.intakeItem===focused)?.focus({preventScroll:true});
    ui['intake-progress-empty'].hidden=Boolean(matches.length);ui['intake-progress-empty'].textContent=items.length?'No matching drawings. Change search or filter.':'No drawing references yet.';
    ui['intake-progress-count'].textContent=matches.length?number(page*intakePageSize+1)+'–'+number(Math.min(matches.length,(page+1)*intakePageSize))+' of '+number(matches.length):'0 drawings';
    ui['intake-progress-prev'].disabled=page===0;ui['intake-progress-next'].disabled=page+1>=pages;
  };
  const filters=ui['intake-progress-filters'];
  filters.addEventListener('click',event=>{
    const button=event.target.closest('[data-intake-filter]');if(!button)return;
    selected=button.dataset.intakeFilter;page=0;
    for(const control of filters.querySelectorAll('[data-intake-filter]'))control.setAttribute('aria-pressed',String(control===button));
    render(false);
  });
  search.addEventListener('input',()=>{page=0;render(false);});
  ui['intake-progress-prev'].onclick=()=>{page--;render(false);};
  ui['intake-progress-next'].onclick=()=>{page++;render(false);};
  return {update(next){state=next;painted=performance.now();render();},elapsed(now){return now-painted;}};
}
