export function checkedAgreement(value) {
  const { matching, total } = value ?? {};
  if (!Number.isInteger(matching) || !Number.isInteger(total) || matching < 1 || total < 2 || matching > total || total > 4) return undefined;
  return { matching, total };
}

const stable = value => String(value ?? '').normalize('NFKC').trim().toUpperCase().replace(/\s*([-–/])\s*/g, '$1').replace(/\s+/g, ' ');
const plausible=value=>/[\p{L}\p{N}]/u.test(value);
const score=value=>Math.max(0,Math.min(100,Number(value)||0));

export function checkedReadingConflict(value) {
  if(!Array.isArray(value)||value.length<2)return undefined;
  const readings=[];
  const seen=new Set();
  for(const reading of value.slice(0,4)) {
    const text=typeof reading?.value==='string'?reading.value.trim().slice(0,4000):'';
    const key=stable(text);
    if(!plausible(key)||seen.has(key)||!['PDF text','SHX comment','OCR'].includes(reading?.source))continue;
    seen.add(key);readings.push({value:text,source:reading.source,
      ...(reading.source==='OCR'?{confidence:Math.round(score(reading.confidence)),matching:Math.max(1,Math.min(4,Number(reading.matching)||1))}:{})});
  }
  return readings.length>1?readings:undefined;
}

export function competingEmbeddedReadings(native,shx) {
  return checkedReadingConflict([{value:native,source:'PDF text'},{value:shx,source:'SHX comment'}]);
}
export function readingConflictText(reading) {
  return checkedReadingConflict(reading?.readingConflict)?.map(item=>
    item.source+' '+(item.source==='OCR'?'('+item.confidence+'%, '+item.matching+' pass'+(item.matching===1?'':'es')+') ':'')+'“'+(item.value.length>400?item.value.slice(0,400)+'…':item.value)+'”').join(' vs ') || '';
}

export function describeReadSource(reading) {
  if (!reading?.source) return '';
  const agreement = checkedAgreement(reading.ocrAgreement);
  const conflict=readingConflictText(reading);
  return [reading.source,agreement?`${agreement.matching}/${agreement.total} passes agree`:'',conflict?'Competing readings: '+conflict:''].filter(Boolean).join(' · ');
}

export function ocrConfidence(reading) {
  if (reading?.source === 'OCR') return Number.isFinite(reading.confidence) ? reading.confidence : null;
  const score = reading?.source?.match(/^OCR · (\d+)%$/)?.[1];
  return score == null ? null : Number(score);
}

export function selectOcrReading(attempts, normalise = text=>text) {
  const groups = new Map();
  for (const attempt of attempts) {
    const value=String(normalise(attempt.text)??'').trim(), key=stable(value);
    if (!key || !plausible(key)) continue;
    const group = groups.get(key) ?? { matching: 0, best: attempt, value };
    if (score(attempt.confidence) > score(group.best.confidence)) {group.best = attempt;group.value=value;}
    group.matching++;
    groups.set(key, group);
  }
  if (!groups.size) return { text: '', confidence: 0 };
  // Confidence and independent-pass agreement determine selection. Drawing
  // check rules are never consulted to rank or retry OCR.
  const rank = group => score(group.best.confidence) + Math.min(16, (group.matching - 1) * 8);
  const ordered=[...groups.values()].sort((a,b)=>Number(score(b.best.confidence)>=65)-Number(score(a.best.confidence)>=65)||rank(b)-rank(a));
  const best=ordered[0];
  // Flag materially different plausible reads, even when a majority agrees.
  // Do not flag a separate very low-confidence artifact as a second reading.
  const credible=ordered.filter(group=>score(group.best.confidence)>=65);
  const conflict=credible.length>1?checkedReadingConflict(credible.map(group=>({value:group.value,source:'OCR',
    confidence:group.best.confidence,matching:group.matching}))):undefined;
  return { ...best.best, ocrAgreement: checkedAgreement({ matching: best.matching, total: attempts.length }),
    ...(conflict?{readingConflict:conflict}:{}) };
}
