import { advancedFieldDependencies } from './advanced-field-checks.js';
import { advancedSetDependencies } from './advanced-set-checks.js';
import {parseManualOcrVerification} from './manual-verification-record.js';
export {parseManualOcrVerification} from './manual-verification-record.js';
import { presenceFields } from './presence-fields.js';
import { checkedReadingConflict, readingConflictText } from './ocr-evidence.js';
import { parsePaperSize } from './sheet-size.js';
const graphicIds=new Set(presenceFields.map(field=>field.id));
export const isGraphicalField = id => graphicIds.has(id);
export const awaitingGraphics = row => (row?.pendingOcr??[]).some(isGraphicalField);
export const pendingReadingLabel = row => awaitingGraphics(row) ? ((row.pendingOcr??[]).every(isGraphicalField) ? 'Waiting for graphical checks' : 'Waiting for OCR / graphical checks') : 'Waiting for OCR';
export function rowAwaitingOcr(row) {
  return Boolean(row?.pendingOcr?.length);
}

// Only completed dependencies are evaluated. Custom rule keys are resolved by
// the caller to the layout-specific field IDs before checking the source.
export function checkDependencies(check) {
  const ids = [check.field];
  if (check.kind === 'filenameComposition') ids.push(...check.filenameParts.map(part => part.field));
  if (check.kind === 'filenameNumber' || check.kind === 'filenameRevision') ids.push('number');
  if (check.kind === 'filenameRevision' || check.kind === 'historyRevision') ids.push('revision');
  if (check.revisionFormat?.mode === 'field') ids.push(check.revisionFormat.source);
  return [...new Set([...ids,...advancedFieldDependencies(check),...advancedSetDependencies(check)])];
}

export function ocrDependencyState(row, dependencies) {
  const pending = row.pendingOcr ?? [];
  for (const id of dependencies) {
    const reading = mappedReading(row,id);
    if(uncertainReading(row,id))return {pending:false,id,blocking:true,reason:'Conflicting extracted readings: '+readingConflictText(reading)+'. Verify the PDF value before using this check.'};
    if (reading?.override !== undefined) continue;
    if (pending.includes(id)) return {pending:true,id,reason:row.ocrError || (isGraphicalField(id)?'Waiting for graphical check.':'Waiting for OCR.')};
    if (reading?.source === 'PDF text missing') return {pending:false,id,reason:'PDF text was not found in a text-only field. Check the capture area or enable OCR fallback.'};
  }
  return null;
}

export function mergeOcrFields(row, update) {
  if (!rowAwaitingOcr(row)) return true;
  if (update.error) {
    row.ocrError = update.error;
    row.extractionTimedOut = update.extractionTimedOut;
    return false;
  }
  for (const id of row.pendingOcr ?? []) {
    if (id === 'history') { row.history = update.history; continue; }
    if (id==='sheetSize') { row.sheetSize=update.sheetSize??row.sheetSize; continue; }
    if (isGraphicalField(id)) { row.presence??={}; row.presence[id]=update.presence?.[id]??{status:'untested'}; continue; }
    const before = row.values[id];
    const after = update.values[id] ?? {value:'',source:'OCR unavailable',review:true};
    row.values[id] = before?.override === undefined ? after : {...after,override:before.override};
  }
  row.pendingOcr = [];
  delete row.ocrError;
  delete row.extractionTimedOut;
  return true;
}


export function mappedReading(row,field) {
  return field==='history'?row.history:field==='sheetSize'?row.sheetSize?.printed:isGraphicalField(field)?row.presence?.[field]:row.values?.[field];
}
export function currentManualOcrVerification(row, field) {
  const reading=mappedReading(row,field);
  const record=parseManualOcrVerification(reading?.manualVerification);
  const value=field==='history' ? reading?.revision : field==='sheetSize'?reading?.code:isGraphicalField(field)?reading?.status:reading?.override ?? reading?.value;
  return record && record.value===value ? record : null;
}
export function uncertainReading(row,field) {
  return Boolean(checkedReadingConflict(mappedReading(row,field)?.readingConflict) && !currentManualOcrVerification(row,field));
}

export function manualOcrVerifications(row) {
  return [...Object.keys(row.values??{}), 'history','sheetSize',...graphicIds].flatMap(field=>{
    const record=currentManualOcrVerification(row,field);
    const previousReadings=checkedReadingConflict(mappedReading(row,field)?.readingConflict);
    return record ? [{field,...record,...(previousReadings?{previousReadings}:{})}] : [];
  });
}

export function verifyWaitingOcrField(row, id, input, {allowAlreadyRead=false,allowGraphics=false}={}) {
  if ((isGraphicalField(id)&&!allowGraphics) || (id==='sheetSize'&&!uncertainReading(row,id)&&!allowAlreadyRead) || !row.template?.boxes?.[id] || (!row.pendingOcr?.includes(id) && !allowAlreadyRead)) {
    throw new Error('This field is no longer waiting for OCR.');
  }
  const record=parseManualOcrVerification(input);
  if (!record) throw new Error('Enter your name and the value you read on the drawing.');
  if (!record.value && input.blank!==true) throw new Error('Enter the value or explicitly confirm the field is blank.');
  if (isGraphicalField(id)) {
    if(!['present','missing'].includes(record.value))throw new Error('Choose Present or Missing from the PDF.');
    row.presence??={};
    row.presence[id]={status:record.value,manualVerification:record};
  } else if (id==='sheetSize') {
    const code=parsePaperSize(record.value);
    if(!code)throw new Error('Enter the printed size (A0–A6).');
    record.value=code;
    row.sheetSize??={box:row.template.boxes[id]};
    row.sheetSize.printed={...row.sheetSize.printed,code,source:'Manually verified',manualVerification:record};
  } else if (id==='history') {
    const previous=typeof input.previousRevision==='string' ? input.previousRevision.trim().slice(0,120) : '';
    row.history={...(row.history??{}),revision:record.value,previousRevision:previous,source:'Manually verified',manualVerification:record};
  } else {
    row.values ??= {};
    const reading=row.values[id] ?? {value:'',source:'Not read'};
    const {ocrFallback, ...prior}=reading;
    row.values[id]={...prior,source:prior.source==='Waiting for OCR' ? 'OCR not used' : prior.source,
      override:record.value,review:false,manualVerification:record};
  }
  row.pendingOcr=(row.pendingOcr??[]).filter(field=>field!==id);
  row.confirmed=null;
  if (!row.pendingOcr.length) {
    delete row.ocrError;
    delete row.extractionTimedOut;
  }
  return record;
}
