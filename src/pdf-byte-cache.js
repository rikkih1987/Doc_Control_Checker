// Session-only, memory-bounded cache of exact bytes verified at intake.
// No files, PDF content or paths are written to persistent browser storage.
export function createPdfByteCache(limit = 256 * 1024 * 1024) {
  const entries = new Map();
  let bytes = 0;
  let budget = Math.max(0,limit);
  function remove(hash) {
    const old=entries.get(hash);
    if(!old)return;
    bytes-=old.size;entries.delete(hash);
  }
  function trim(extra=0) {
    while(entries.size && bytes+extra>budget)remove(entries.keys().next().value);
  }
  return {
    get(hash,size) {
      const entry=entries.get(hash);
      if(!entry || entry.size!==size)return;
      entries.delete(hash);entries.set(hash,entry);
      return entry;
    },
    put(hash,file,data) {
      // A File/Blob owns a copy before PDF.js transfers the ArrayBuffer.
      if(!hash || !data || data.byteLength!==file.size || !budget || file.size>Math.min(budget,32*1024*1024))return false;
      if(entries.has(hash))return true;
      trim(file.size);
      const entry=new File([data],file.name??'verified.pdf',{type:'application/pdf',lastModified:file.lastModified});
      entries.set(hash,entry);bytes+=entry.size;return true;
    },
    setLimit(value){budget=Math.max(0,value);trim();},
    delete:remove,
    clear(){entries.clear();bytes=0;},
    get bytes(){return bytes;},
  };
}
