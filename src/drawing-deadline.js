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
      return worker ??= create();
    },
    reset() {
      const previous = worker;
      worker = undefined;
      if (previous) void previous.then(instance => instance.terminate()).catch(() => {});
    },
  };
}
