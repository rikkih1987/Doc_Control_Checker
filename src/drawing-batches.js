// Bound scheduling windows, not when reviewers see a completed sheet.
export const drawingBatchWindowSize = 100;

export async function runDrawingBatches(files, { signal, loadBatch, size = drawingBatchWindowSize }) {
  let offset = 0;
  const unchecked = [];
  while (!signal.aborted && offset < files.length) {
    const batch = files.slice(offset, offset + size);
    unchecked.push(...await loadBatch(batch, offset));
    offset += batch.length;
  }
  return [...unchecked, ...files.slice(offset)];
}

// PDF opens may overlap, but avoid competing OCR jobs and retain backpressure:
// a reader waits for its own PDF to finish extracting before opening another.
export function queueDrawingExtraction(signal, extract) {
  let tail = Promise.resolve();
  return key => {
    const work = tail.then(() => signal.aborted ? undefined : extract(key));
    // Every caller still receives its own rejection, without poisoning the queue.
    tail = work.catch(() => {});
    return work;
  };
}

export function loadingCoverage(coverage, active) {
  // Future files do not yet have a known number of PDF pages. Do not claim
  // completeness in the gap between one fully processed batch and the next.
  return active ? { ...coverage, incomplete:true, label:'Incomplete · loading drawing batches' } : coverage;
}
