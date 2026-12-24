// Progress denominators are independent: file checks are not sheet extraction,
// and completing a stage never implies the drawing has passed QA.
const n=v=>Math.max(0,v||0).toLocaleString('en-GB');
const stage=(id,title,state,detail,done,total,unit)=>({id,title,state,detail,done:Math.min(Math.max(0,done),total),total,unit});
export function processingStages({run,lastLoad,files,connected,pages,rows,failed,partial,ocrFailed=0,textAttempted,
  evaluated,loadSkips,rulesCount,openChecks,shared,scopeLimited}) {
  const intake=run?.kind==='load'?run:lastLoad;
  const loading=run?.kind==='load'&&intake.checked<intake.total;
  const loadTotal=intake?.total??files+loadSkips;
  const loadChecked=intake?.checked??connected+loadSkips;
  const skipped=intake?.loadFailures??loadSkips;
  const reconnecting=!intake&&rows>0&&connected<files;
  const loadState=loading?'active':loadTotal===0?'waiting':reconnecting&&!loadSkips?'attention':loadChecked<loadTotal?'failed':
    skipped?'attention':connected<files?'attention':'done';
  const retryLoadNote=run?.loadRetryWaiting||run?.loadRetryActive?` · Retry: ${n(run.loadRetryActive)} active / ${n(run.loadRetryWaiting)} queued`:'';
  const loadingNote=intake?`${n(intake.connected)} connected · ${n(intake.duplicates)} already connected · ${n(skipped)} skipped`:
    `${n(connected)} connected · ${n(files-connected)} to reconnect · ${n(loadSkips)} skipped`;
  const live=Boolean(run?.extract), lanes=run?.lanes??{};
  const textDone=Math.min(pages,textAttempted??rows);
  const textState=!pages?'waiting':live&&(textDone<pages||lanes.textPhase!=='complete'||loading)?'active':
    textDone<pages?'waiting':failed?'attention':'done';
  const ocrDone=Math.max(0,rows-partial-failed);
  const ocrActive=lanes.ocrActive??0, ocrWaiting=lanes.ocrWaiting??0;
  const ocrState=!pages?'waiting':live&&ocrActive?'active':
    live&&(lanes.textPhase!=='complete'||loading)?'waiting':live&&ocrWaiting?'active':ocrFailed||failed?'attention':
    ocrDone<pages?'waiting':'done';
  const checkState=!rulesCount||!pages?'waiting':live&&(evaluated<pages||loading)?'active':
    evaluated<pages?(failed||ocrFailed?'attention':'waiting'):(failed||ocrFailed?'attention':'done');
  const known=loading?' · total grows as PDFs connect':'';
  const saved=shared?' · saved shared extraction':'';
  return [
    stage('load',reconnecting?'Original PDF evidence':'PDF loading',loadState,loadingNote+retryLoadNote+(reconnecting?' · saved extraction retained':''),loadChecked,loadTotal,'files'),
    stage('text','Native text extraction',textState,`${n(textDone)} text passes attempted${lanes.text?' · '+n(lanes.text)+' active':''}${failed?' · '+n(failed)+' unreadable':''}${known}${saved}`,textDone,pages,'sheets'),
    stage('ocr','OCR / graphics',ocrState,`${n(ocrDone)} resolved or not needed${live?' · '+n(ocrActive)+' active · '+n(ocrWaiting)+' waiting':''}${ocrFailed?' · '+n(ocrFailed)+' need retry':''}${lanes.retryWaiting||lanes.retryActive?' · Retry: '+n(lanes.retryActive)+' active / '+n(lanes.retryWaiting)+' queued':''}${known}`,ocrDone,pages,'sheets'),
    stage('checks','Drawing checks',checkState,rulesCount?`${n(evaluated)} fully extracted and evaluated · ${n(openChecks)} with open findings${live?' · provisional until processing finishes':''}`:'No drawing checks configured',rulesCount?evaluated:0,pages,'sheets'),
  ];
}
export const processingGlyphs={done:'✓',active:'↻',attention:'!',failed:'×',waiting:'–'};
export const processingLabels={done:'Complete',active:'Processing',attention:'Needs attention',failed:'Stopped / incomplete',waiting:'Waiting'};
export const processingPercent=spec=>spec.total?Math.floor(spec.done/spec.total*100):null;
