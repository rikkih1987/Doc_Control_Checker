import {parseManualOcrVerification} from './manual-verification-record.js';
export const presenceFields = [
  { id: 'keyPlanPresence', label: 'Key plan', colour: '#67468b' },
  { id: 'northArrow', label: 'North arrow', colour: '#116d75' },
];

export const presenceOutcomes = {
  present: 'Detected', missing: 'Missing', uncertain: 'Needs review', untested: 'Re-extract to check',
};

export function presenceLabel(result) {
  if (!result) return '';
  return [presenceOutcomes[result.status], result.manualVerification?.value===result.status?'Manually verified by '+result.manualVerification.actor:'', Number.isFinite(result.score) ? `${result.score}% reference match` : '']
    .filter(Boolean).join(' · ');
}

export function checkedPresence(value) {
  return Object.fromEntries(presenceFields.flatMap(({ id }) => {
    const result = value?.[id];
    if (!Object.hasOwn(presenceOutcomes, result?.status)) return [];
    return [[id, { status: result.status, ...(Number.isFinite(result.score) ? {
      score: Math.max(0, Math.min(100, Math.round(result.score))),
    } : {}), ...(parseManualOcrVerification(result.manualVerification)?{manualVerification:parseManualOcrVerification(result.manualVerification)}:{}) }]];
  }));
}
