export function checkedAgreement(value) {
  const { matching, total } = value ?? {};
  if (!Number.isInteger(matching) || !Number.isInteger(total) || matching < 1 || total < 2 || matching > total || total > 4) return undefined;
  return { matching, total };
}

export function describeReadSource(reading) {
  if (!reading?.source) return '';
  const agreement = checkedAgreement(reading.ocrAgreement);
  return agreement ? `${reading.source} · ${agreement.matching}/${agreement.total} passes agree` : reading.source;
}

export function ocrConfidence(reading) {
  if (reading?.source === 'OCR') return Number.isFinite(reading.confidence) ? reading.confidence : null;
  const score = reading?.source?.match(/^OCR · (\d+)%$/)?.[1];
  return score == null ? null : Number(score);
}

export function selectOcrReading(attempts, accepts, normalise) {
  const groups = new Map();
  for (const attempt of attempts) {
    const key = normalise(attempt.text).trim().toUpperCase().replace(/\s+/g, ' ');
    if (!key || !/[\p{L}\p{N}]/u.test(key)) continue;
    const group = groups.get(key) ?? { matching: 0, best: attempt };
    if (attempt.confidence > group.best.confidence) group.best = attempt;
    group.matching++;
    groups.set(key, group);
  }
  if (!groups.size) return { text: '', confidence: 0 };
  // Agreement and format affect candidate selection only. The displayed score is the engine score.
  const rank = group => group.best.confidence + Math.min(16, (group.matching - 1) * 8) +
    (accepts(group.best.text) ? 5 : 0);
  const best = [...groups.values()].sort((a, b) => rank(b) - rank(a))[0];
  return { ...best.best, ocrAgreement: checkedAgreement({ matching: best.matching, total: attempts.length }) };
}
