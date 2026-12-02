export const colours = [
  ['Blue', '#1d64bd'], ['Green', '#007c59'], ['Purple', '#763aa6'], ['Orange', '#a74700'],
  ['Pink', '#b32668'], ['Teal', '#00737c'], ['Red', '#b02b31'], ['Olive', '#627419'],
];

export const titleBlockField = { id: 'titleBlock', label: 'Title block area', colour: '#465166' };
export const isCustomField = id => typeof id === 'string' && /^field-[0-9a-f-]{36}$/.test(id);
export const isKeyPlan = id => typeof id === 'string' && /^keyplan-[0-9a-f-]{36}$/.test(id);

export const keyPlanOutcomes = {
  match: 'Matches expected type',
  mismatch: 'Hatch mismatch',
  missing: 'Key plan missing',
  'not-applicable': 'Not applicable',
};

export function fieldColour(index) {
  return colours[index % colours.length][1];
}

export const readModes = { auto: 'Auto', text: 'PDF text only', ocr: 'OCR only' };
export const normaliseReadMode = mode => Object.hasOwn(readModes, mode) ? mode : 'auto';
