// Three opens overlap network latency without holding a large batch of PDF bytes in memory.
export const pdfLoadConcurrency = 3;

export async function runPdfIntake(files, { signal, load, update, concurrency = pdfLoadConcurrency }) {
  let next = 0;
  const active = new Map();
  const finished = new Set();
  const started = Date.now();
  const progress = () => update({ checked:finished.size, current:[...active.values()], total:files.length,
    elapsed:Math.floor((Date.now()-started)/1000) });
  const tick = setInterval(progress,1000);
  const worker = async () => {
    while (!signal.aborted && next < files.length) {
      const index = next++;
      const file = files[index];
      active.set(index,file);
      // Start progress immediately; the timer also ticks during a stalled read.
      if (finished.size === 0) progress();
      try {
        if (await load(file) !== false) finished.add(index);
      } finally {
        active.delete(index);
        if (finished.size === files.length || finished.size % 10 === 0) progress();
      }
    }
  };
  try {
    await Promise.all(Array.from({ length:Math.min(concurrency,files.length) },worker));
    progress();
    return files.filter((_, index) => !finished.has(index));
  } finally {
    clearInterval(tick);
  }
}
