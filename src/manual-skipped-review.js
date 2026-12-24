import {reviewFields} from './checks.js';
import {presenceFields} from './presence-fields.js';
import {resolveManualLayout} from './manual-layout.js';
import {verifyWaitingOcrField,isGraphicalField} from './ocr-review.js';

export const needsManualReview = row => Boolean(row?.error || row?.ocrError);
export function skippedManualFields(row,layout) {
  const ids=row.error?[...reviewFields(layout).map(f=>f.id),'history','sheetSize',...presenceFields.map(f=>f.id)]:row.pendingOcr??[];
  return [...new Set(ids)].filter(id=>layout?.boxes?.[id]);
}
// Work on a copy so cancellation, bad input or a stale layout never clears a skip.
export function finishSkippedReview(row,layout,size,responses,identity) {
  if(!needsManualReview(row)||!layout)throw new Error('Choose a title block layout for this skipped drawing.');
  if(!row.error&&JSON.stringify(layout)!==JSON.stringify(row.template))throw new Error('The extracted layout changed. Reopen this drawing.');
  const ids=skippedManualFields(row,layout);
  if(!ids.length||(!row.error&&ids.length!==(row.pendingOcr??[]).length))throw new Error('Some unresolved fields are not mapped. Check the project layout first.');
  if(![size?.width,size?.height].every(v=>Number.isFinite(v)&&v>0))throw new Error('The original PDF page size is unavailable.');
  const draft={...structuredClone(row),input:row.input,template:layout,confirmed:null};
  if(row.error){
    const manual=resolveManualLayout(row,[],layout);
    draft.layoutRecognition=manual.recognition;draft.templateWarning='';
    draft.values={};draft.history=null;draft.presence={};draft.decisions={};
    draft.sheetSize={pdf:size,box:layout.boxes.sheetSize};
    draft.pendingOcr=ids;
    // Classification is independent of QA. Never report old automatic matches as current.
    draft.automaticPackages=[];draft.packages=row.input.manualPackages??[];
    draft.packageDiscoveries=[];delete draft.matchingText;
  } else draft.sheetSize={...draft.sheetSize,pdf:size};
  for(const id of ids){
    if(!responses[id]?.confirmed)throw new Error('Confirm every outstanding field from the original drawing.');
    verifyWaitingOcrField(draft,id,{...responses[id],...identity},{allowAlreadyRead:true,allowGraphics:true});
  }
  if(draft.pendingOcr.length)throw new Error('Some fields are still unresolved.');
  delete draft.error;delete draft.ocrError;delete draft.extractionTimedOut;
  return draft;
}
