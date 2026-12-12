// A blocked recognition never occupies a PDF/text slot. OCR backlog contains
// only drawing references (or already-read fields), not open PDF leases.
export const deferDrawingOcr = new Error('Drawing needs OCR');
export const requireDrawingOcr = () => { throw deferDrawingOcr; };

export function createDrawingPipeline({ signal, probe, recognise, complete, changed = () => {}, slowLimit = 1 }) {
  const slow = [];
  const active = new Set();
  let probeCount = 0, head = 0, fatal, accepting = true;
  let wake = () => {};
  function status() {
    changed({ text:probeCount, ocrActive:active.size, ocrWaiting:slow.length - head });
    wake();
  }
  function pump() {
    if (fatal || signal?.aborted) { slow.length = head = 0; }
    while (!fatal && !signal?.aborted && active.size < slowLimit && head < slow.length) {
      const job = slow[head++];
      const task = Promise.resolve().then(() => recognise(job)).then(result => {
        if (result != null && !signal?.aborted && !fatal) complete(result);
      }).catch(error => { if (!signal?.aborted) fatal ??= error; }).finally(() => {
        active.delete(task);
        pump();
      });
      active.add(task);
    }
    if (head === slow.length) { slow.length = head = 0; }
    status();
  }
  async function submit(job) {
    if (!accepting || signal?.aborted || fatal) return;
    probeCount++;
    status();
    try {
      const result = await probe(job);
      if (signal?.aborted || fatal) return;
      if (result.row != null) complete(result.row);
      if (result.next) { slow.push(result.next); pump(); }
    } catch (error) {
      if (!signal?.aborted) { fatal ??= error; pump(); throw error; }
    } finally {
      probeCount--;
      status();
    }
  }
  async function finish() {
    accepting = false;
    pump();
    while (probeCount || active.size || (!fatal && !signal?.aborted && head < slow.length)) {
      await new Promise(resolve => { wake = resolve; });
    }
    if (fatal) throw fatal;
  }
  return { submit, finish };
}
