// Browser directory handles are local to a browser/device. Persist only the
// authorised folder and exact identities of files that were actually connected.
// Never turn a saved folder into a source for new drawings automatically.
export function mergePdfFolderSources(existing, folder, matches) {
  const entries = matches.filter(item => typeof item.key === 'string' &&
    Array.isArray(item.parts) && item.parts.length && item.parts.every(s =>
      typeof s === 'string' && s && s !== '.' && s !== '..' && !/[/\\]/.test(s)));
  if (!entries.length) return Array.isArray(existing) ? existing : [];
  const byKey = new Map(entries.map(item => [item.key,item.parts]));
  const remaining = (Array.isArray(existing) ? existing : []).map(record => ({
    ...record, entries:record.entries.filter(item=>!byKey.has(item.key)),
  })).filter(record=>record.entries.length);
  return [...remaining,{folder,name:folder.name,entries:[...byKey.entries()].map(([key,parts])=>({key,parts}))}].slice(-60);
}

export function matchingPdfFolders(sources, inputs, connected) {
  const missing = new Set(inputs.filter(input=>!connected.has(input.key)).map(input=>input.key));
  return (sources??[]).map(record=>({...record,entries:record.entries.filter(item=>missing.has(item.key))}))
    .filter(record=>record.entries.length);
}

// Resolve nested paths lazily inside the existing bounded PDF load workflow.
// Preserve the original input path/identity; addFiles still hashes and checks
// the actual file bytes and page count before linking any evidence.
export function savedPdfFiles(record, inputs) {
  const byKey = new Map(inputs.map(input=>[input.key,input]));
  const dirs = new Map([['',Promise.resolve(record.folder)]]);
  const directory = parts => {
    const key=parts.join('/');
    if (!dirs.has(key)) dirs.set(key,directory(parts.slice(0,-1)).then(parent=>parent.getDirectoryHandle(parts.at(-1))));
    return dirs.get(key);
  };
  return record.entries.flatMap(({key,parts})=>{
    const input=byKey.get(key);
    if (!input||!parts.length) return [];
    return [{name:parts.at(-1),path:input.path||'',sourceInputKey:key,
      async getFile(){const parent=await directory(parts.slice(0,-1));return (await parent.getFileHandle(parts.at(-1))).getFile();}}];
  });
}
