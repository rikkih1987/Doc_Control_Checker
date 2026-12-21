const storageKey = 'hdr.doc-control.ocr-workers.v1';

export function sanitiseOcrWorkerCount(value) {
  return value === 2 || value === '2' ? 2 : 1;
}

function browserStorage() {
  try { return globalThis.localStorage; }
  catch { return undefined; }
}

/** Browser preference only. Call the returned getter once when starting a run. */
export function installOcrWorkerPreference(select, {storage = browserStorage(), isBusy = () => false} = {}) {
  let selected = 1;
  try { selected = sanitiseOcrWorkerCount(storage?.getItem(storageKey)); }
  catch { /* Blocked storage, use the default. */ }
  select.value = String(selected);
  select.addEventListener('change', () => {
    // Existing setup busy-state disabling covers normal UI; also reject late or synthetic changes.
    if (isBusy()) {
      select.value = String(selected);
      return;
    }
    selected = sanitiseOcrWorkerCount(select.value);
    select.value = String(selected);
    try { storage?.setItem(storageKey, String(selected)); }
    catch { /* Keep the choice for this browser session even without persistent storage. */ }
  });
  return () => selected;
}
