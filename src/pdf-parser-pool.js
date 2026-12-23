// Reuse independent parser workers. A retired worker is never handed new jobs,
// and is terminated only after its other document leases have been released.
export function createPdfParserPool(create, initial=3) {
  let limit=initial, slots=[];
  function dispose(slot) {
    if(slot.retired && !slot.users && !slot.disposed) {
      slot.disposed=true;
      try {slot.instance.destroy();} catch {}
      slots=slots.filter(x=>x!==slot);
    }
  }
  function retire(slot) {slot.retired=true;dispose(slot);}
  return {
    setLimit(next) {
      if(![1,2,3].includes(next))return;
      limit=next;
      const active=slots.filter(x=>!x.retired);
      active.slice(limit).forEach(retire);
    },
    acquire() {
      const active=slots.filter(x=>!x.retired);
      let slot=active.reduce((best,x)=>!best||x.users<best.users?x:best,null);
      if(!slot || (slot.users && active.length<limit)) {
        slot={instance:create(),users:0,retired:false,disposed:false};slots.push(slot);
      }
      ++slot.users;
      let released=false;
      return {
        worker:slot.instance.worker,
        retire(){retire(slot);},
        release(){if(!released){released=true;--slot.users;dispose(slot);}},
      };
    },
    reset(){slots.slice().forEach(retire);},
  };
}
