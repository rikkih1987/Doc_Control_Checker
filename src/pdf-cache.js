/** Keep file references for the whole pack, but only a small number of decoded PDFs. */
export function createPdfCache(open, { limit = 6, byteLimit = 96 * 1024 * 1024, pinned = () => false } = {}) {
  const live = new Map();
  const forget = (entry,record) => {
    if (live.get(entry) !== record) return Promise.resolve();
    live.delete(entry);
    return record.source ? Promise.resolve().then(() => record.source.close()).catch(() => {}) : Promise.resolve();
  };
  async function trim() {
    let bytes = [...live.keys()].reduce((sum,entry) => sum + (entry.file.size ?? 0),0);
    const closing = [];
    while (live.size > limit || bytes > byteLimit) {
      const old = [...live].find(([entry,record]) => record.source && !record.users && !pinned(entry));
      if (!old) break;
      bytes -= old[0].file.size ?? 0;
      closing.push(forget(...old));
    }
    await Promise.all(closing);
  }
  function register(input,file,source) {
    const entry = {
      input,file,
      async acquire(signal) {
        signal?.throwIfAborted();
        let record = live.get(entry);
        if (record) { live.delete(entry); live.set(entry,record); }
        else {
          record = {users:0};
          live.set(entry,record);
          record.opening = Promise.resolve().then(() => open(file,{signal,knownHash:input.hash, ranged:true})).then(async next => {
            if (live.get(entry) !== record || next.pdf.numPages !== input.pages) {
              await next.close().catch(() => {});
              throw new Error('The PDF changed or was disconnected. Reconnect the original drawing.');
            }
            record.source = next;
            return next;
          });
        }
        record.users++;
        const release = () => {
          if (record.users > 0) record.users--;
          void trim();
        };
        try {
          const loaded = record.source ?? await record.opening;
          signal?.throwIfAborted();
          void trim();
          let released = false;
          return {pdf:loaded.pdf,release() {if (!released) {released = true; release();}}};
        } catch (error) {
          release();
          if (!record.source) await forget(entry,record);
          throw error;
        }
      },
      async close() {
        const record = live.get(entry);
        if (record) await forget(entry,record);
      },
    };
    if (source) live.set(entry,{source,users:0});
    return entry;
  }
  return {register,trim};
}
