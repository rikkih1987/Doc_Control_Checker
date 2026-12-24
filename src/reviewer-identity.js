import {validatePerson} from './team-model.js';

// Session-only self-declared identity. Never transfer an actor in a saved
// review or profile to whoever opens it next.
export function createReviewerIdentity() {
  let selected='', solo='';
  const active=roster=>(roster?.members??[]).filter(member=>member.active!==false);
  return {
    reset(){selected='';solo='';},
    select(id,roster){
      if (!active(roster).some(member=>member.id===id)) { selected=''; return false; }
      selected=id;solo='';return true;
    },
    declare(name,roster){
      if(active(roster).length) return false;
      const value=String(name??'').trim();
      if(validatePerson(value))return false;
      selected='';solo=value;return true;
    },
    name(roster){
      const members=active(roster);
      if(members.length){solo='';return members.find(member=>member.id===selected)?.name??'';}
      selected='';return solo;
    },
    selected(roster){return active(roster).some(member=>member.id===selected)?selected:'';},
  };
}
