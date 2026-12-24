// A blocked recognition never occupies a PDF/text slot. OCR backlog contains
// only drawing references (or already-read fields), not open PDF leases.
export const deferDrawingOcr = new Error('Drawing needs OCR');
export const requireDrawingOcr = () => { throw deferDrawingOcr; };

function fifo() {
  let entries = [], head = 0;
  return {
    get length() { return entries.length - head; },
    push(entry) { entries.push(entry); },
    take() {
      if (head >= entries.length) return undefined;
      const entry = entries[head];
      entries[head++] = undefined;
      if (head === entries.length) this.clear();
      return entry;
    },
    pending() { return entries.slice(head); },
    drain() {
      const remaining = entries.slice(head);
      this.clear();
      return remaining;
    },
    clear() { entries = []; head = 0; },
  };
}

export function createDrawingPipeline({ signal, probe, recognise, complete, changed = () => {}, slowLimit = 1, textFirst = false }) {
  const required = [fifo(),fifo()], optional = [fifo(),fifo()], retries = [[fifo(),fifo()],[fifo(),fifo()]];
  const tiers = [required,...retries,optional];
  const queueFor = (job,isOptional) => isOptional ? optional : retries[job.retryPass-2] ?? required;
  const active = new Map(), waiters = new Set();
  const limit = slowLimit === 2 ? 2 : 1;
  let probeCount = 0, sequence = 0;
  let fatal, hasFatal = false, accepting = true, predicate = null;
  const stopped = () => hasFatal || Boolean(signal?.aborted);
  const size = queue => queue[0].length + queue[1].length;
  const wake = () => {
    for (const resolve of waiters) resolve();
    waiters.clear();
  };
  function status() {
    changed({ text:probeCount, ocrActive:active.size, ocrWaiting:tiers.reduce((n,q)=>n+size(q),0), retryWaiting:retries.reduce((n,q)=>n+size(q),0), retryActive:[...active.values()].filter(e=>!e.isOptional&&e.job.retryPass>=2).length, ...(textFirst?{textPhase:!accepting&&!probeCount?'complete':'active'}:{}) });
    wake();
  }
  function isPriority(job) {
    return predicate?.(job) === true;
  }
  function enqueue(job, isOptional) {
    queueFor(job,isOptional)[isPriority(job) ? 0 : 1].push({job, isOptional, order:sequence++});
  }
  function clear() {
    for (const queue of tiers.flat()) queue.clear();
  }
  function fail(error) {
    if (!hasFatal && !signal?.aborted) {
      hasFatal = true;
      fatal = error;
    }
  }
  function pump() {
    if (stopped()) clear();
    // The application can choose a strict text pass: no slow work until every
    // submitted PDF has finished its native probe and intake has ended.
    if(textFirst && (accepting || probeCount)) { status(); return; }
    for (let lane = 0; lane < limit && !stopped(); lane++) {
      if (active.has(lane)) continue;
      // Do not spend an idle lane on grouping while any text probe can still
      // discover required OCR, or while title-block OCR is in flight.
      // Drain a complete attempt tier before beginning the next: a free
      // lane must not retry while another first attempt is still running.
      let entry;
      for(const tier of tiers) {
        if(tier!==required && (accepting || probeCount)) break;
        entry=tier[0].take() ?? tier[1].take();
        if(entry || [...active.values()].some(e=>queueFor(e.job,e.isOptional)===tier)) break;
      }
      if (!entry) break;
      active.set(lane, entry);
      void Promise.resolve().then(() => {
        if (!stopped()) return recognise(entry.job, lane);
      }).then(result => {
        if (result == null || stopped()) return;
        if (typeof result === 'object' && Object.hasOwn(result, 'retry')) {
          if(result.retry != null) enqueue(result.retry, false);
        } else if (typeof result === 'object' && Object.hasOwn(result, 'followUp')) {
          if (result.row != null) complete(result.row);
          if (!stopped() && result.followUp != null) enqueue(result.followUp, true);
        } else complete(result);
      }).catch(fail).finally(() => {
        active.delete(lane);
        pump();
      });
    }
    status();
  }
  function prioritize(match) {
    if (stopped()) return;
    predicate = typeof match === 'function' ? match : null;
    for (const [high, normal] of tiers) {
      const entries = [...high.drain(), ...normal.drain()].sort((a,b) => a.order-b.order);
      for (const entry of entries) (isPriority(entry.job) ? high : normal).push(entry);
    }
    pump();
  }
  // Match and replace queued jobs only. Both callbacks are synchronous; a
  // null replacement removes the job, undefined leaves it unchanged.
  function replaceQueued(match, replace) {
    if (stopped() || typeof match !== 'function' || typeof replace !== 'function') return [];
    const queues = tiers.flat();
    const snapshot = () => queues.flatMap(queue => queue.pending()).sort((a,b) => a.order - b.order);
    const planned = new Map();
    for (const original of snapshot()) {
      if (!match(original.job)) continue;
      const job = replace(original.job);
      if (job !== undefined) planned.set(original, job);
    }
    if (!planned.size || stopped()) return [];
    const originals = [], staged = [];
    // Plan before mutating, so thrown callback errors cannot lose other jobs.
    // Re-read the queue to exclude anything that already acquired a lane.
    for (const original of snapshot()) {
      if (!planned.has(original)) { staged.push(original); continue; }
      const job = planned.get(original);
      originals.push(original.job);
      if (job !== null) {
        const isOptional = typeof job?.optional === 'boolean' ? job.optional : original.isOptional;
        staged.push({ job, isOptional, order:original.order });
      }
    }
    if (!originals.length) return [];
    const destinations = staged.map(entry => [
      queueFor(entry.job,entry.isOptional)[isPriority(entry.job) ? 0 : 1], entry,
    ]);
    if (stopped()) return [];
    clear();
    for (const [queue, entry] of destinations) queue.push(entry);
    pump();
    return originals;
  }
  async function submit(job) {
    if (!accepting || stopped()) return;
    probeCount++;
    status();
    try {
      const result = await probe(job);
      if (stopped()) return;
      if (result?.row != null) complete(result.row);
      if (!stopped() && result?.next != null) enqueue(result.next, result.next.optional === true);
    } catch (error) {
      if (!signal?.aborted) {
        fail(error);
        throw error;
      }
    } finally {
      probeCount--;
      pump();
    }
  }
  async function finish() {
    accepting = false;
    try {
      pump();
      // After abort/fatal, ignore late probe/worker results even if an
      // underlying operation never returns. The caller owns worker cleanup.
      while (!stopped() && (probeCount || active.size || tiers.some(q=>size(q)))) {
        await new Promise(resolve => { waiters.add(resolve); });
      }
      if (hasFatal) throw fatal;
    } finally {
      signal?.removeEventListener('abort', pump);
    }
  }
  signal?.addEventListener('abort', pump, {once:true});
  return { submit, finish, prioritize, replaceQueued };
}

