import { progressPageKey } from './drawing-progress.js';

// The same sheet can be in the existing results and pending OCR lists.
// Schedule it once, preferring the existing row and its manual values.
export function uniqueExtractionQueue(queue) {
  const byPage=new Map();
  for(const row of queue) {
    const key=progressPageKey(row.input,row.number);
    if(!byPage.has(key))byPage.set(key,row);
  }
  return [...byPage.values()];
}
export function reviewFresh(row, run) {
  return !run?.reextracting?.has(row);
}
export function interruptedReExtraction(row) {
  return {...row,confirmed:null,decisions:{},pendingOcr:[],ocrError:'',
    error:'Re-extraction was not finished. Previous values are not current. Retry skipped extraction before review.'};
}
