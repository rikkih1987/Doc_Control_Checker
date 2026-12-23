// Optional local scratch copy. No path, handle or PDF is persisted by the app.
// Only connected and verified PDFs are written; shared review records still
// reference the original hash and name. Never write to the source drawing.
export function createPdfDiskStage({limit=4*1024**3,onChange=()=>{}}={}) {
  let current, cleanupFailures=[];
  function notify(){onChange();}
  async function remove(root,name){
    try{await root.removeEntry(name,{recursive:true});return true;}
    catch(error){if(error?.name==='NotFoundError')return true;return false;}
  }
  return {
    get active(){return !!current;},
    get bytes(){return current?.bytes??0;},
    get name(){return current?.name??'';},
    get failures(){return current?.failures??0;},
    get cleanupFailures(){return cleanupFailures.map(x=>x.name);},
    async start(root){
      if(current)throw new Error('Clear the current staging folder first.');
      const name='DCWizard-staging-'+crypto.randomUUID();
      const dir=await root.getDirectoryHandle(name,{create:true});
      current={root,name,dir,entries:new Map(),bytes:0,failures:0};
      notify();
    },
    async put(hash,verified,signal){
      const session=current;
      if(!session||!verified||!/^[a-f0-9]{64}$/.test(hash)||signal?.aborted||session.entries.has(hash)||session.bytes+verified.size>limit)return;
      const record={size:verified.size,ready:false};
      session.entries.set(hash,record);session.bytes+=record.size;
      const name=hash+'.pdf';
      let writable;
      try{
        const handle=await session.dir.getFileHandle(name,{create:true});
        signal?.throwIfAborted();
        writable=await handle.createWritable();
        await writable.write(verified);
        signal?.throwIfAborted();
        await writable.close();
        signal?.throwIfAborted();
        if(current!==session)throw new Error("Staging stopped.");
        record.ready=true;
      }catch{
        try{await writable?.abort();}catch{}
        try{await session.dir.removeEntry(name);}catch{}
        session.entries.delete(hash);session.bytes-=record.size;
        if(!signal?.aborted)session.failures++;
      }finally{notify();}
    },
    async get(hash,size){
      const session=current,record=session?.entries.get(hash);
      if(!record?.ready||record.size!==size)return;
      try{
        const file=await (await session.dir.getFileHandle(hash+'.pdf')).getFile();
        if(current===session&&file.size===size)return file;
      }catch{}
      if(current===session)await this.delete(hash);
    },
    async delete(hash){
      const session=current,record=session?.entries.get(hash);
      if(!record)return;
      session.entries.delete(hash);session.bytes-=record.size;
      try{await session.dir.removeEntry(hash+'.pdf');}catch{session.failures++;}
      notify();
    },
    async clear(){
      const previous=current;
      current=undefined;
      const pending=[...cleanupFailures,...(previous?[previous]:[])];cleanupFailures=[];
      for(const session of pending)if(!await remove(session.root,session.name))cleanupFailures.push(session);
      notify();
      return !cleanupFailures.length;
    },
  };
}
