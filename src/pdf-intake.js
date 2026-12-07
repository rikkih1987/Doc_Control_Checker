// Three opens overlap network latency without holding a large batch of PDF bytes in memory.
export const pdfLoadConcurrency = 3;

export async function runPdfIntake(files, { signal, load, update, consume, concurrency = pdfLoadConcurrency }) {
  let next = 0;
  const active = new Map();
  const finished = new Set();
  const started = Date.now();
  let failed = false;
  const progress = () => update({ checked:finished.size, current:[...active.values()], total:files.length,
    elapsed:Math.floor((Date.now()-started)/1000) });
  const tick = setInterval(progress,1000);
  const worker = async () => {
    while (!failed && !signal.aborted && next < files.length) {
      const index = next++;
      const file = files[index];
      active.set(index,file);
      // Start progress immediately; the timer also ticks during a stalled read.
      if (finished.size === 0) progress();
      let loaded;
      try {
        loaded = await load(file);
        if (loaded !== false) finished.add(index);
      } catch (error) {
        failed = true;
        throw error;
      } finally {
        active.delete(index);
        if (finished.size === files.length || finished.size % 10 === 0) progress();
      }
      try {
        if (!failed && loaded !== false && !signal.aborted && consume) await consume(loaded);
      } catch (error) {
        failed = true;
        throw error;
      }
    }
  };
  try {
    // Wait for already active readers/extraction to settle before the caller
    // tears down its progress state and OCR workers, including on exceptions.
    const workers = await Promise.allSettled(Array.from({ length:Math.min(concurrency,files.length) },worker));
    const rejected = workers.find(result => result.status === 'rejected');
    if (rejected) throw rejected.reason;
    progress();
    return files.filter((_, index) => !finished.has(index));
  } finally {
    clearInterval(tick);
  }
}
