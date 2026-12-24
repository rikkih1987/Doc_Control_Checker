export function parseManualOcrVerification(record) {
  const actor=typeof record?.actor==='string' ? record.actor.trim().slice(0,90) : '';
  const value=typeof record?.value==='string' ? record.value.trim().slice(0,4000) : null;
  const millis=typeof record?.at==='string' ? Date.parse(record.at) : NaN;
  if (!actor || value===null || !Number.isFinite(millis)) return null;
  return {actor,value,at:new Date(millis).toISOString()};
}

