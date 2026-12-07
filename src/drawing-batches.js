// First review appears quickly. Later bounded chunks avoid rebuilding the UI for every file.
export const firstDrawingBatchSize = 5;
export const laterDrawingBatchSize = 20;

export async function runDrawingBatches(files, { signal, loadBatch, extractBatch,
  first = firstDrawingBatchSize, later = laterDrawingBatchSize }) {
  let offset = 0;
  const unchecked = [];
  while (!signal.aborted && offset < files.length) {
    const batch = files.slice(offset, offset + (offset === 0 ? first : later));
    const skipped = await loadBatch(batch, offset);
    unchecked.push(...skipped);
    offset += batch.length;
    if (!signal.aborted) await extractBatch();
  }
  return [...unchecked, ...files.slice(offset)];
}

export function loadingCoverage(coverage, active) {
  // Future files do not yet have a known number of PDF pages. Do not claim
  // completeness in the gap between one fully processed batch and the next.
  return active ? { ...coverage, incomplete:true, label:'Incomplete · loading drawing batches' } : coverage;
}
