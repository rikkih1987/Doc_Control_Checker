// The overview counts files for intake and sheets for extraction. Never add
// those denominators or infer a QA pass from the completion of extraction.
const number = value => Number(value ?? 0).toLocaleString('en-GB');
export const progressPageKey = (input, page) => JSON.stringify([input.key,page]);
const activeLanes = lanes => [
  lanes?.textPhase==='active'?'PDF text pass first':lanes?.textPhase==='complete'?'Text pass complete':'',
  lanes?.text ? `PDF text: ${number(lanes.text)} active` : '',
  lanes?.ocrActive || lanes?.ocrWaiting ? `OCR / graphics: ${number(lanes.ocrActive)} active · ${number(lanes.ocrWaiting)} waiting` : '',
].filter(Boolean).join(' · ');

export function drawingProgressOverview({run, lastLoad, files, connected, rows, openChecks, failed, pending, partial=0,
  loadSkips, rulesCount, requiredIncomplete, shared, canComplete, needsReview}) {
  const intake = run?.kind === 'load' ? run : lastLoad;
  const loading = run?.kind === 'load' && intake.checked < intake.total;
  const stopped = intake && !loading && intake.checked < intake.total;
  const extracting = run?.extract === true;
  const live = Boolean(run);
  const load = intake ? [
    loading ? 'active' : stopped ? 'failed' : 'done', loading ? 'Loading PDFs' : stopped ? 'PDF loading stopped' : 'PDF loading finished',
    (run?.kind === 'load' ? '' : 'Last batch: ') + `${number(intake.checked)} of ${number(intake.total)} files checked · ${number(intake.connected)} connected` +
       (intake.duplicates ? ` · ${number(intake.duplicates)} already connected` : ''),
    intake.loadFailures ? `${number(intake.loadFailures)} skipped` : '',
  ] : [
    !files ? 'waiting' : connected === files ? 'done' : 'failed',
    shared ? 'Published PDF connections' : 'PDF connections',
    files ? `${number(connected)} of ${number(files)} PDFs connected` : 'Add PDF files to start.',
    loadSkips ? `${number(loadSkips)} skipped` : '',
  ];
  const extract = extracting ? [
    'active','Extracting drawing data', `${number(run.extracted)} sheets extracted this run` +
      (run.extractFailures ? ` · ${number(run.extractFailures)} extraction skips` : ''),
    activeLanes(run.lanes),
  ] : [
    failed ? 'failed' : pending || !rows ? 'waiting' : 'done',
    failed ? 'Extraction needs attention' : pending || !rows ? 'Data extraction' : 'Data extraction finished',
    shared ? 'Extraction is locked in a published shared review.' :
      `${number(rows - failed - partial)} sheets extracted` + (pending ? ` · ${number(pending)} awaiting extraction` : '') +
      (failed ? ` · ${number(failed)} extraction skips` : ''),
    !live && !shared && pending ? 'Use Extract drawing data' : '',
  ];
  const checking = Boolean(extracting && rulesCount);
  const qa = [
    checking ? 'active' : !rows || !rulesCount || pending ? 'waiting' : requiredIncomplete || failed || loadSkips ? 'failed' : 'done',
    checking ? 'Checking drawings as they arrive' : 'Drawing checks',
    rows ? `${number(rows)} review rows · ${number(openChecks)} sheets with open checks` : 'Checks appear as sheets are extracted.',
    !rulesCount ? 'No checks configured' : live ? 'Provisional' : requiredIncomplete || pending || failed || loadSkips ? 'Checks incomplete' : rows ? 'Checks ran' : '',
  ];
  const submission = [
    canComplete && !live && !shared ? 'done' : 'waiting','Export and complete submission',
    shared ? 'Shared review controls apply to this published drawing set.' :
      live ? 'Wait for all processing to finish. You can review available sheets now.' :
      canComplete ? 'Ready to complete. Exporting a draft does not complete the submission.' :
      !rows ? 'Add PDFs and run drawing checks first.' :
      needsReview ? 'Review the outstanding sheets or resolve blockers. Draft export does not complete the submission.' :
      'See Drawing set readiness for any remaining requirements.',
    canComplete && !live && !shared ? 'Ready to complete' : '',
  ];
  return [load,extract,qa,submission];
}

export function drawingProgressItems({inputs, rows, documents, skippedLoads, excludedLoads,
  run, shared, ruleCount, unresolved, blocking, incompleteCheck, reviewStatus}) {
  const items = [];
  const byFile = new Map();
  for (const row of rows) {
    if (!byFile.has(row.input.key)) byFile.set(row.input.key,new Map());
    byFile.get(row.input.key).set(row.number,row);
  }
  for (const input of inputs) {
    const connected = documents.has(input.key);
    const pages = byFile.get(input.key);
    for (let page = 1; page <= input.pages; page++) {
      const id = progressPageKey(input,page);
      const active = run?.pageStates.get(id);
      const row = pages?.get(page);
      const base = {id, name:input.path || input.name, page:input.pages > 1 ? page : undefined,
        loaded:connected ? 'done' : 'notRun'};
      if (active || (run?.extract && connected && (run.queued ? run.queued.has(id) : !row && run.targets.has(input.key)))) {
        const retryQueued=/^retry[23]$/.test(active??''),retryActive=/^retrying[23]$/.test(active??'');
        const current = active === 'text' || active === 'ocr' || retryActive;
        items.push({...base,row,extraction:current ? 'active' : 'waiting',checked:row?.pendingOcr?.length ? 'waiting' : 'notRun',
          result:retryQueued ? 'Retry '+active.slice(-1)+' of 3 queued' : retryActive ? 'Retry '+active.slice(-1)+' of 3 running' : active === 'ocr' ? 'OCR / graphical checks running' : active === 'text' ? 'Reading PDF text' : active === 'waitingOcr' ? 'Waiting for OCR / graphics' : 'Queued for extraction',
          kind:'pending',reason:retryQueued||retryActive?'A timed-out drawing is retried automatically with a longer allowance. Existing reliable readings remain reviewable.':'The drawing checks will run after data extraction.'});
      } else if (row?.pendingOcr?.length) {
        items.push({...base,row,extraction:row.ocrError?'failed':'waiting',checked:'waiting',kind:row.ocrError?'error':'pending',
          result:row.ocrError?'OCR needs retry':'Partial · waiting for OCR / graphics',reason:row.ocrError || 'Text is available to Review. Some fields or graphical checks are still awaiting processing.'});
      } else if (!row) {
        items.push({...base,extraction:'notRun',checked:'notRun',kind:'pending',
          result:connected ? 'Awaiting extraction' : 'Reconnect PDF',
          reason:shared ? 'Reconnect the published original PDF.' : connected ? 'Use Extract drawing data to process this sheet.' : 'Reconnect the original PDF before extracting.'});
      } else if (row.error) {
        items.push({...base,row,extraction:'failed',checked:'notRun',kind:'error',result:'Extraction skipped',reason:`${row.error} Drawing checks did not run. Use Retry skipped extraction if the PDF is connected.`});
      } else if (!Array.isArray(row.issues)) {
        items.push({...base,extraction:'done',checked:'waiting',kind:'pending',result:'Checks queued',reason:'Extraction is complete. The next review update will run the drawing checks.'});
      } else {
        // Detailed per-rule evaluation can be deferred until this row is rendered.
        let detail;
        const state = () => {
          if (detail) return detail;
          const issues = unresolved(row), block = blocking(row).length;
          const incomplete = !ruleCount ? 'No drawing checks are configured.' : incompleteCheck(row);
          const checked = incomplete ? 'notRun' : 'done';
          const reviewedExceptions=!issues.length&&row.issues.length?reviewStatus?.(row):null;
          if(reviewedExceptions?.kind==='pass')
            detail={checked:'done',kind:'pass',result:run?'Passed so far · reviewed exceptions':reviewedExceptions.label,reason:'The findings were accepted and remain in the audit record. Submission sign-off has separate requirements.'};
          else if(reviewedExceptions?.kind==='warning')
            detail={checked:'notRun',kind:'warning',result:reviewedExceptions.label,reason:'Verify the unresolved reading against the PDF.'};
          else if (block) detail = {checked,kind:'error',result:'Blocking checks',reason:issues.slice(0,3).map(issue=>issue.text).join(' ')};
          else if (issues.length) detail = {checked,kind:'warning',result:'Needs review',reason:issues.slice(0,3).map(issue=>issue.text).join(' ')};
          else if (incomplete) detail = {checked,kind:'pending',result:'Checks incomplete',reason:incomplete};
          else if (row.issues?.length) detail = {checked,kind:'warning',result:'Exceptions recorded',reason:'The checks ran and the findings have review decisions.'};
          else detail = {checked,kind:'pass',result:run ? 'Passed so far' : 'Passed',
            reason:run ? 'Later sheets can add findings such as duplicate drawing numbers.' : 'No open check findings. Review and submission sign-off are separate.'};
          return detail;
        };
        // The filter only needs the cheap blocking test. Defer scanning the
        // configured rules to the visible page or an explicit text search.
        items.push({...base,row,extraction:'done',failed:Boolean(blocking(row).length),processing:false,
          get checked(){return state().checked;}, get result(){return state().result;},
          get kind(){return state().kind;}, get reason(){return state().reason;}});
      }
    }
  }
  for (const [file, reason] of skippedLoads) {
    items.push({id:`skip:${file}`,name:file,loaded:'skipped',extraction:'notRun',checked:'notRun',kind:'error',
      result:'Loading skipped',reason:`${reason} Extraction and checks did not run.`});
  }
  for (const [file, detail] of excludedLoads) {
    items.push({id:`excluded:${file}`,name:file,loaded:'skipped',extraction:'notRun',checked:'notRun',kind:'excluded',
      result:'Explicitly excluded',reason:[detail.reason,detail.note].filter(Boolean).join(' · ')});
  }
  for (const item of run?.pendingFiles?.values() ?? []) {
    items.push({...item,extraction:'notRun',checked:'notRun',kind:item.loaded === 'skipped' ? 'error' : 'pending',
      result:item.loaded === 'skipped' ? 'Not reconnected' : item.retryPass ? 'PDF retry '+item.retryPass+' of 3 '+(item.loaded==='active'?'running':'queued') : item.loaded === 'active' ? 'Opening PDF' : 'Queued to load'});
  }
  return items;
}
