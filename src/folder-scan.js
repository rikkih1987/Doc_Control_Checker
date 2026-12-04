export const folderIdleLimitMs = 15_000;
export const folderScanConcurrency = 4;

function nextEntry(iterator, signal, idleMs) {
  if (signal?.aborted) return Promise.reject(signal.reason);
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', stop);
    };
    const fail = error => { cleanup(); reject(error); };
    const stop = () => fail(signal.reason);
    const timer = setTimeout(() => fail(new DOMException('The folder stopped responding.', 'TimeoutError')), idleMs);
    signal?.addEventListener('abort', stop, { once:true });
    Promise.resolve().then(() => iterator.next()).then(entry => { cleanup(); resolve(entry); }, fail);
  });
}

/** Enumerate names only. Read PDF bytes later, after discovery. */
export async function scanPdfFolders(folder, {
  includeSubfolders = true, concurrency = folderScanConcurrency, idleMs = folderIdleLimitMs, signal, progress = () => {},
} = {}) {
  const files = [], failed = new Map(), completed = new Set();
  const jobs = [{ handle:folder, path:folder.name }];
  let head = 0, active = 0, started = 0, items = 0, childFolders = 0, lastUpdate = 0;
  const activePaths = new Set();
  const status = () => progress({files:files.length, active, queued:jobs.length-head, folders:completed.size,
    failed:failed.size, items, childFolders, path:activePaths.values().next().value ?? folder.name});
  const tick = setInterval(status, 1000);
  try {
    await new Promise(resolve => {
      const pump = () => {
        if (signal?.aborted || head === jobs.length) {
          if (!active) resolve();
          return;
        }
        while (head < jobs.length && active < Math.max(1,concurrency)) {
          const job = jobs[head++];
          active++;
          activePaths.add(job.path);
          if (!started++) status();
          walk(job).finally(() => {
            activePaths.delete(job.path);
            active--;
            pump();
          });
        }
      };
      async function walk({handle,path}) {
        let iterator;
        try {
          iterator = handle.values();
          for (;;) {
            const {value,done} = await nextEntry(iterator,signal,idleMs);
            if (done) break;
            signal?.throwIfAborted();
            const child = `${path}/${value.name}`;
            if (value.kind === 'directory') {
              childFolders++;
              if (includeSubfolders) { jobs.push({handle:value,path:child}); pump(); }
            } else if (value.kind === 'file' && /\.pdf$/i.test(value.name)) {
              files.push({name:value.name,path:child,getFile:() => value.getFile()});
            }
            items++;
            if (Date.now() - lastUpdate >= 160) {
              lastUpdate = Date.now();
              status();
              // Keep Stop scan usable during fast, cached bulk enumeration.
              await new Promise(done => setTimeout(done,0));
            }
          }
          completed.add(path);
        } catch (error) {
          if (!signal?.aborted) failed.set(path,error?.name === 'TimeoutError' ?
            `Folder scan timed out after ${Math.round(idleMs/1000)} seconds with no response.` :
            'Folder scan could not list this folder.');
          // Some file providers cannot cancel a pending iteration; do not await it.
          if (typeof iterator?.return === 'function') void Promise.resolve().then(() => iterator.return()).catch(() => {});
        }
      }
      pump();
    });
  } finally { clearInterval(tick); }
  const stopped = Boolean(signal?.aborted);
  if (stopped) failed.set(folder.name,'Folder scan stopped early. Rescan this folder to include any remaining drawings.');
  files.sort((a,b) => a.path.localeCompare(b.path,undefined,{numeric:true}));
  return {files,failed,completed,stopped,childFolders};
}
