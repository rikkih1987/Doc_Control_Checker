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
  if (check.kind === 'revisionFormat' && check.revisionFormat.mode === 'field') ids.push(check.revisionFormat.source);
  return ids;
}

export function ocrDependencyState(row, dependencies) {
  const pending = row.pendingOcr ?? [];
  for (const id of dependencies) {
    const reading = id === 'history' ? row.history : row.values?.[id];
    if (reading?.override !== undefined) continue;
    if (pending.includes(id)) return {pending:true,id,reason:row.ocrError || 'Waiting for OCR.'};
    if (reading?.source === 'PDF text missing') return {pending:false,id,reason:'PDF text was not found in a text-only field. Check the capture area or enable OCR fallback.'};
  }
  return null;
}

export function mergeOcrFields(row, update) {
  if (update.error) {
    row.ocrError = update.error;
    row.extractionTimedOut = update.extractionTimedOut;
    return false;
  }
  for (const id of row.pendingOcr ?? []) {
    if (id === 'history') { row.history = update.history; continue; }
    const before = row.values[id];
    const after = update.values[id] ?? {value:'',source:'OCR unavailable',review:true};
    row.values[id] = before?.override === undefined ? after : {...after,override:before.override};
  }
  row.pendingOcr = [];
  delete row.ocrError;
  delete row.extractionTimedOut;
  return true;
}
