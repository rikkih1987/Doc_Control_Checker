export const drawingTimeoutMs = 60_000;

export async function withDrawingDeadline(work, timeoutMs = drawingTimeoutMs) {
  const control = new AbortController();
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const error = new DOMException('Timed out after 60 seconds.', 'TimeoutError');
      reject(error);
      control.abort(error);
    }, timeoutMs);
  });
  try {
    return await Promise.race([Promise.resolve().then(() => work(control.signal)), timeout]);
  } finally {
    clearTimeout(timer);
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
