const database = new Promise((resolve, reject) => {
  try {
    const request = indexedDB.open('hdr-doc-control', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('workspace');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  } catch (error) {
    reject(error);
  }
});

async function operation(mode, change) {
  const db = await database;
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('workspace', mode);
    const request = change(transaction.objectStore('workspace'));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = () => reject(transaction.error ?? request.error);
  });
}

export const readCheckpoint = () => operation('readonly', store => store.get('checkpoint'));
export const writeCheckpoint = session => operation('readwrite', store => store.put(session, 'checkpoint'));
export const clearCheckpoint = () => operation('readwrite', store => store.delete('checkpoint'));

export const readProfiles = () => operation('readonly', store => store.get('profiles'));
export const writeProfiles = profiles => operation('readwrite', store => store.put(profiles, 'profiles'));

export const readTeamDirectory = () => operation('readonly', store => store.get('team-directory'));
export const writeTeamDirectory = directory => operation('readwrite', store => store.put(directory, 'team-directory'));
