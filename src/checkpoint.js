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
// Saved layout work is independent of submission backups. The key identifies
// the exact local project version or published shared version, not merely its name.
export const readLayoutDraft = key => operation('readonly', store => store.get('layout-draft:'+key));
export const writeLayoutDraft = (key,draft) => operation('readwrite', store => store.put(draft,'layout-draft:'+key));
export const clearLayoutDraft = key => operation('readwrite', store => store.delete('layout-draft:'+key));


export const readTeamDirectory = () => operation('readonly', store => store.get('team-directory'));
export async function updateTeamDirectory(update) {
  let directory, failure;
  try {
    await operation('readwrite', store => {
      const request = store.get('team-directory');
      request.onsuccess = () => {
        try {
          const previous = Array.isArray(request.result) ? request.result : [];
          directory = update(previous);
          if (JSON.stringify(directory) !== JSON.stringify(previous)) store.put(directory, 'team-directory');
        } catch (error) {
          failure = error;
          store.transaction.abort();
        }
      };
      return request;
    });
  } catch (error) {
    throw failure ?? error ?? new Error('The saved team list could not be updated.');
  }
  return directory;
}

export const readStandardsProfiles = () => operation('readonly', store => store.get('standards-profiles'));
export async function updateStandardsProfiles(update) {
  let next, error;
  try {
    await operation('readwrite', store => {
      const request=store.get('standards-profiles');
      request.onsuccess=()=>{
        try {
          next=update(Array.isArray(request.result)?request.result:[]);
          store.put(next,'standards-profiles');
        } catch(e) { error=e; store.transaction.abort(); }
      };
      return request;
    });
  } catch(e) { throw error??e; }
  return next;
}

// Keep handles local, not in portable JSON or the shared submission snapshot.
export const readPdfFolderSources = () => operation('readonly', store => store.get('pdf-folder-sources'));
export async function updatePdfFolderSources(update) {
  let next, failure;
  try {
    await operation('readwrite', store => {
      const request=store.get('pdf-folder-sources');
      request.onsuccess=()=>{
        try {next=update(request.result);store.put(next,'pdf-folder-sources');}
        catch(error){failure=error;store.transaction.abort();}
      };
      return request;
    });
  } catch(error){throw failure??error;}
  return next;
}

// A recent shared workspace is an access shortcut, not a copy of its data.
// Read/update transaction preserves unrelated recents from another browser tab.
export const readRecentSharedWorkspaces = () => operation('readonly', store => store.get('recent-shared-workspaces'));
export async function updateRecentSharedWorkspaces(update) {
  let next, failure;
  try {
    await operation('readwrite', store => {
      const request=store.get('recent-shared-workspaces');
      request.onsuccess=()=>{
        try {next=update(Array.isArray(request.result)?request.result:[]);store.put(next,'recent-shared-workspaces');}
        catch(error){failure=error;store.transaction.abort();}
      };
      return request;
    });
  }catch(error){throw failure??error;}
  return next;
}
