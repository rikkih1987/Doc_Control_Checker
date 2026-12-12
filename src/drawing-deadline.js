export const drawingTimeoutMs = 60_000;

export async function withDrawingDeadline(work, timeoutMs = drawingTimeoutMs, {signal} = {}) {
  signal?.throwIfAborted();
  const control = new AbortController();
  let timer;
  let cancel;
  const timeout = new Promise((_, reject) => {
    const abort = error => {
      reject(error);
      control.abort(error);
    };
    cancel = () => abort(signal.reason);
    signal?.addEventListener('abort',cancel,{once:true});
    timer = setTimeout(() => abort(new DOMException(`Timed out after ${timeoutMs / 1000} seconds.`,'TimeoutError')), timeoutMs);
  });
  try {
    return await Promise.race([Promise.resolve().then(() => {
      control.signal.throwIfAborted();
      return work(control.signal);
    }), timeout]);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort',cancel);
  }
}

export function createBatchOcr(create) {
  let worker;
  return {
    get(signal) {
      signal?.throwIfAborted();
      if (!worker) {
        const pending = Promise.resolve().then(create);
        worker = pending;
        void pending.catch(() => { if (worker === pending) worker = undefined; });
      }
      return worker;
    },
    reset() {
      const previous = worker;
      worker = undefined;
      if (previous) void previous.then(instance => instance.terminate()).catch(() => {});
    },
  };
}


// A terminated OCR worker need not settle its outstanding job promise. The
// caller still has to free its render canvas and PDF lease on cancellation.
export function whileDrawingActive(signal, work) {
  if (!signal) return Promise.resolve().then(work);
  signal.throwIfAborted();
  return new Promise((resolve,reject) => {
    const stop = () => { signal.removeEventListener('abort',stop); reject(signal.reason); };
    signal.addEventListener('abort',stop,{once:true});
    Promise.resolve().then(() => {
      signal.throwIfAborted();
      return work();
    }).then(resolve,reject).finally(() => signal.removeEventListener('abort',stop));
  });
}
