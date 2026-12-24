import { checkDependencies, mappedReading, ocrDependencyState, uncertainReading } from './ocr-review.js';
import { readingConflictText } from './ocr-evidence.js';
import { parseDrawingPackages } from './drawing-packages.js';
import { canonical, drawingNumberKey } from './drawing-identity.js';
import { numberSegmentIssue, parseNumberSegments } from './number-format.js';
import { presenceFields } from './presence-fields.js';
import { parseReferenceMapping } from './reference-mapping.js';
import { pdfPaperSize, pdfSizeLabel, sizeCheck } from './sheet-size.js';
import { parseRevisionFormat, revisionFormatResult, revisionSequenceResult } from './revision-rules.js';
import { fieldColour, isCustomField } from './layout-fields.js';
import { advancedFieldKinds, isAdvancedFieldKind, parseAdvancedFieldCheck, buildAdvancedFieldContext, evaluateAdvancedFieldCheck } from './advanced-field-checks.js';
import { advancedSetKinds, advancedSetOptions, parseAdvancedSetCheck, evaluateAdvancedSetCheck } from './advanced-set-checks.js';
export const isAdvancedSetKind = kind => Object.hasOwn(advancedSetKinds,kind);
export const isAdvancedCheck = check => isAdvancedFieldKind(check?.kind)||isAdvancedSetKind(check?.kind);
const activeAdvancedStates=new WeakMap();
const advancedKey=check=>JSON.stringify(check);
export const advancedCheckState=(row,check,states=activeAdvancedStates)=>states.get(row)?.get(advancedKey(check));
function rememberAdvanced(states,row,check,result){
  if(!states)return;
  if(!states.has(row))states.set(row,new Map());
  states.get(row).set(advancedKey(check),result??{});
}


export const fields = [
  { id: 'number', label: 'Drawing number' },
  { id: 'title', label: 'Drawing title' },
  { id: 'revision', label: 'Revision' },
  { id: 'status', label: 'Status / suitability' },
];

export const captureFields = [...fields, { id: 'history', label: 'Revision history' }]
  .map((field, index) => ({ ...field, colour: fieldColour(index) }));

export const extractionFields = template => (template?.fields ?? captureFields).filter(field => field.id !== 'history');

export function reviewFields(template) {
  const configured = extractionFields(template);
  const ids = new Set(configured.map(field => field.id));
  return [...configured, ...fields.filter(field => !ids.has(field.id))];
}
export { canonical } from './drawing-identity.js';
export const ruleFieldKey = field => isCustomField(field.id) ? `custom:${canonical(field.label)}` : field.id;
export const isRuleField = id => typeof id === 'string' && (fields.some(field => field.id === id) ||
  /^custom:.{1,80}$/u.test(id));
export const metadataFields = [
  { id: 'filename', label: 'PDF filename' },
  { id: 'pdfSize', label: 'Measured PDF size' },
  { id: 'pdfPages', label: 'PDF page count' },
  { id: 'pdfFolder', label: 'PDF source folder (relative)' },
  { id: 'sheetSize', label: 'Printed sheet size' },
  { id: 'history', label: 'Revision history' },
  ...presenceFields,
];
export const checkKinds = {
  ...advancedFieldKinds, ...advancedSetKinds,
  revisionFormat: 'Revision format', revisionSequence: 'Warn if a revision was skipped',
  exists: 'Exists', required: 'Has a value', allowed: 'Equals an allowed value', mask: 'Matches a format mask',
  segments: 'Matches a segmented format', titlePattern: 'Matches a title pattern', unique: 'Is unique in the drawing set',
  filenameNumber: 'Matches the drawing number in the title block',
  filenameComposition: 'Matches a combination of drawing fields',
  filenameRevision: 'Matches drawing number and revision',
  singlePage: 'Is a single-sheet PDF', printedSize: 'Matches the measured PDF size', historyRevision: 'Matches the title-block revision',
};
const maskPattern = /^[A-Z0-9#@?_. /-]{1,100}\*?$/;
export const relativePdfFolder=input=>{const path=String(input?.path??'').replace(/\\/g,'/');return /^(?:\/|[A-Za-z]:)/.test(path)?'':path.split('/').slice(0,-1).join('/');};
export const valueOf = (row, id) => row.values[id]?.override ?? row.values[id]?.value ?? '';
export const defaultRules = { drawingChecks: [], drawingPackages: [], columns: fields.map(field => ({ id: field.id, label: field.label })) };
const list = value => [...new Set((Array.isArray(value) ? value : []).map(canonical).filter(Boolean))].slice(0, 200);
const fileStem = value => canonical(value).replace(/\.PDF$/, '');

export function checkOptions(field) {
  if(field==='pdfFolder')return ['required','allowed','mask'].map(kind=>[kind,checkKinds[kind]]);
  if (field === 'pdfPages') return [['singlePage', checkKinds.singlePage],...advancedSetOptions(field)];
  return [...Object.entries(checkKinds).filter(([kind]) =>
    !isAdvancedFieldKind(kind) && !isAdvancedSetKind(kind) && (
    !['revisionFormat','revisionSequence','singlePage','exists', 'unique', 'titlePattern', 'filenameNumber', 'filenameRevision', 'filenameComposition', 'printedSize', 'historyRevision'].includes(kind) ||
    ['revisionFormat','revisionSequence'].includes(kind) && field === 'revision' ||
    kind === 'exists' && presenceFields.some(item => item.id === field) ||
    kind === 'unique' && field === 'number' || kind === 'titlePattern' && field === 'title' ||
    ['filenameNumber', 'filenameRevision', 'filenameComposition'].includes(kind) && field === 'filename' ||
    kind === 'printedSize' && field === 'sheetSize' || kind === 'historyRevision' && field === 'history')),
    ...(isRuleField(field) ? Object.entries(advancedFieldKinds) : []), ...advancedSetOptions(field)];
}

export function parseDrawingCheck(check) {
  const { field, kind } = check ?? {};
  if ((!isRuleField(field) && !metadataFields.some(item => item.id === field)) ||
      !checkOptions(field).some(([option]) => option === kind)) throw new Error('Choose a field and rule for each drawing check.');
  if(isAdvancedSetKind(kind))return parseAdvancedSetCheck(check,isRuleField);
  if(isAdvancedFieldKind(kind))return {field,kind,values:[],segments:[],...parseAdvancedFieldCheck(check,isRuleField)};
  let values = ['allowed', 'mask'].includes(kind) ? list(check.values).map(value => field === 'filename' ? fileStem(value) : value) : [];
  if (['allowed', 'mask'].includes(kind) && !values.length) throw new Error('Enter at least one allowed value or format mask.');
  if (kind === 'mask' && values.some(value => !maskPattern.test(value))) {
    throw new Error('Use letters, digits, separators, #, @, ? and an optional trailing * in masks.');
  }
  if (kind === 'titlePattern') {
    const [rawPrefix, ...endings] = Array.isArray(check.values) ? check.values : [];
    const prefix = canonical(rawPrefix);
    if (!/^[\p{L}\p{N} #_.()/'&–-]{1,119}[-:]$/u.test(prefix) || !/[\p{L}\p{N}#]/u.test(prefix)) {
      throw new Error('Enter a title prefix ending with a dash or colon, e.g. Level ## –.');
    }
    values = [prefix, ...list(endings)];
    if (check.titleEndingRequired && values.length === 1) throw new Error('Enter at least one approved title description, or choose Any non-empty description.');
  }
  const segments = kind === 'segments' ? parseNumberSegments(check.segments) : [];
  if (kind === 'segments' && !segments.length) throw new Error('Add at least one segment to build the format.');
  if (kind === 'revisionFormat' || kind === 'revisionSequence' && check.revisionFormat) return { field, kind, values, segments, revisionFormat:parseRevisionFormat(check.revisionFormat, isRuleField) };
  if (kind === 'filenameComposition') {
    if (!Array.isArray(check.filenameParts) || check.filenameParts.length < 2 || check.filenameParts.length > 12) {
      throw new Error('Choose between 2 and 12 drawing fields for the filename.');
    }
    const filenameParts = check.filenameParts.map((part, index) => {
      if (!isRuleField(part?.field)) throw new Error('Choose a drawing field for every filename component.');
      const separator = index ? part.separator ?? '' : '';
      if (typeof separator !== 'string' || separator.length > 20 || /[<>:"/\\|?*\u0000-\u001F]/u.test(separator)) {
        throw new Error('Use up to 20 filename-safe characters for each separator.');
      }
      return { field: part.field, separator };
    });
    return { field, kind, values, segments, filenameParts };
  }
  return { field, kind, values, segments };
}

function migrateDrawingChecks(value, layouts) {
  const checks = [...(Array.isArray(value.extraChecks) ? value.extraChecks : [])];
  const add = (field, kind, options = {}) => checks.push({ field, kind, ...options });
  for (const field of list(value.required).map(id => id.toLowerCase()).filter(id => fields.some(field => field.id === id))) add(field, 'required');
  if (value.numberSegments?.length) add('number', 'segments', { segments: value.numberSegments });
  else if (list(value.masks).length) add('number', 'mask', { values: value.masks });
  for (const [field, values] of [['revision', value.revisions], ['status', value.statuses], ['filename', value.filenameMasks]]) {
    if (list(values).length) add(field, field === 'filename' ? 'mask' : 'allowed', { values });
  }
  if (value.filename === 'number' || value.filename === 'both') add('filename', value.filename === 'both' ? 'filenameRevision' : 'filenameNumber');
  for (const layout of layouts) {
    for (const field of reviewFields(layout).filter(field => field.required && isCustomField(field.id))) add(ruleFieldKey(field), 'required');
  }
  return checks;
}

export function parseRules(value = {}, layouts = []) {
  const columnsConfigured = value.columnsConfigured === true;
  const columns = (Array.isArray(value.columns) ? value.columns : defaultRules.columns)
    .filter(column => isRuleField(column?.id))
    .filter((column, index, all) => all.findIndex(item => item.id === column.id) === index)
    .map(column => ({ id: column.id, label: String(column.label ?? '').trim().slice(0, 80) ||
      fields.find(field => field.id === column.id)?.label || column.id.slice(7) }));
  if (!columnsConfigured) {
    for (const field of fields) if (!columns.some(column => column.id === field.id)) columns.push({ ...field });
  }
  if (new Set(columns.map(column => canonical(column.label))).size !== columns.length) {
    throw new Error('Use a different export heading for each field.');
  }
  const configured = Array.isArray(value.drawingChecks) ? value.drawingChecks : migrateDrawingChecks(value, layouts);
  const drawingChecks = [...new Map(configured.slice(0, 100).map(parseDrawingCheck)
    .map(check => [JSON.stringify(check), check])).values()];
  return { drawingChecks, drawingPackages: parseDrawingPackages(value.drawingPackages), columns, columnsConfigured,
    referenceMapping: parseReferenceMapping(value.referenceMapping),
    referenceComparisonMode: value.referenceComparisonMode === 'required' ? 'required' : 'optional' };
}

function matchesMask(value, mask) {
  for (let index = 0; index < mask.length; index++) {
    const token = mask[index];
    if (token === '*') return true;
    const character = value[index] ?? '';
    if (token === '#' ? !/[0-9]/.test(character) : token === '@' ? !/[A-Z]/.test(character)
      : token === '?' ? !/[A-Z0-9]/.test(character) : token !== character) return false;
  }
  return value.length === mask.length;
}

const formatRules = ['allowed', 'mask', 'segments', 'titlePattern'];

export const requiresSinglePage = rules => (rules?.drawingChecks ?? []).some(({field,kind}) => field === 'pdfPages' && kind === 'singlePage');

export function singlePageIssue(pageCount) {
  return pageCount === 1 ? '' : Number.isSafeInteger(pageCount) && pageCount > 1 ?
    `This PDF contains ${pageCount} pages. Split into single-sheet PDFs.` : 'The PDF page count is unavailable.';
}

export function testDrawingCheck(check, value) {
  if (isAdvancedCheck(check))return 'Test this rule on extracted drawings.';
  if (check.kind === 'singlePage') return singlePageIssue(Number(value));
  if (check.kind === 'revisionFormat' || check.kind === 'revisionSequence') return 'Use the revision-specific sample controls or test extracted drawings.';
  const text = check.field === 'filename' ? fileStem(value) : canonical(value);
  if (['exists', 'unique', 'filenameNumber', 'filenameRevision', 'filenameComposition', 'printedSize', 'historyRevision'].includes(check.kind)) {
    return 'Run this check on a PDF or drawing set to test it against the other drawing values.';
  }
  if (!text) return 'A value is required.';
  if (check.kind === 'allowed' && !check.values.includes(text)) return `Must equal one of ${check.values.join(', ')}.`;
  if (check.kind === 'mask' && !check.values.some(mask => matchesMask(text, mask))) return `Must match ${check.values.join(' or ')}.`;
  if (check.kind === 'titlePattern') {
    const [prefix, ...endings] = check.values;
    if (!matchesMask(text.slice(0, prefix.length), prefix)) return 'Title prefix must match “' + prefix + '” (# = digit).';
    const remainder = text.slice(prefix.length);
    if (!remainder.startsWith(' ') || !remainder.trim()) return 'Add a space and a description after “' + prefix + '”.';
    if (endings.length && !endings.includes(remainder.trim())) return 'Title description must equal one of: ' + endings.join(', ') + '.';
    return '';
  }
  if (check.kind === 'segments') return numberSegmentIssue(text, check.segments);
  return '';
}

export function validFormat(value, id, rules) {
  return (rules.drawingChecks ?? []).filter(check => check.field === id && formatRules.includes(check.kind))
    .every(check => !testDrawingCheck(check, value));
}

const confusable = { O: '0', '0': 'O', I: '1', L: '1', '1': 'IL', B: '8', '8': 'B', S: '5', '5': 'S', Z: '2', '2': 'Z' };

export function ocrSuggestion(text, id, rules) {
  const value = canonical(text);
  if (!value || value.length > 100 || validFormat(value, id, rules)) return '';
  const candidates = new Set();
  for (let index = 0; index < value.length; index++) {
    for (const replacement of confusable[value[index]] ?? '') {
      const candidate = value.slice(0, index) + replacement + value.slice(index + 1);
      if (validFormat(candidate, id, rules)) candidates.add(candidate);
    }
  }
  return candidates.size === 1 ? [...candidates][0] : '';
}

export function parseRevisionHistory(text, order, includePrevious = false) {
  const rows = String(text ?? '').split(/\r?\n/).flatMap(line => {
    const match = line.trim().match(/^([A-Z0-9][A-Z0-9.-]{0,11})(?:\s+|$)(.*)$/i);
    if (!match || /^(REV|REVISION|DATE|DESCRIPTION|ISSUED|FOR)$/i.test(match[1])) return [];
    // Require a digit in a code or a single-letter code to avoid treating table headings as revisions.
    if (!/\d/.test(match[1]) && match[1].length !== 1 && !/^RL$/i.test(match[1])) return [];
    const date = match[2].match(/\b(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4})\b/)?.[0] ?? '';
    return [{ revision: match[1], date, description: match[2].replace(date || /^$/, '').trim() }];
  });
  const latest = order === 'bottom' ? rows.at(-1) : rows[0];
  const earlier = order === 'bottom' ? rows.at(-2) : rows[1];
  return includePrevious && latest && earlier ? { ...latest, previousRevision:earlier.revision } : latest;
}

export function filenameCheck(name, rules) {
  return (rules.drawingChecks ?? []).filter(check => check.field === 'filename' && !check.kind.startsWith('filename'))
    .map(check => testDrawingCheck(check, name)).filter(Boolean).join(' ');
}

function filenameIssues(row, rules, requireRevision) {
  const drawing = canonical(valueOf(row, 'number'));
  if (row.input.pages !== 1) return [];
  if (!drawing) return [{ field: 'number', group: 'Filename drawing number', text: 'Read a drawing number before checking it against the filename.' }];
  const stem = canonical(row.input.name).replace(/\.PDF$/, '');
  if (stem !== drawing && !['_', '-', ' '].some(separator => stem.startsWith(drawing + separator))) {
    return [{ field: 'number', group: 'Filename drawing number', text: `Filename “${row.input.name}” differs from drawing number “${valueOf(row, 'number')}”.` }];
  }
  if (!requireRevision) return [];
  const suffix = stem.slice(drawing.length).replace(/^[-_ ]+/, '');
  const revision = canonical(valueOf(row, 'revision'));
  if (!revision) return [{ field: 'revision', group: 'Filename revision', text: 'Read a revision before checking it against the filename.' }];
  const known = new Set([revision, ...(rules.drawingChecks ?? []).filter(check => check.field === 'revision' && check.kind === 'allowed').flatMap(check => check.values)]);
  const leading = suffix.split(/\s+[-–]\s+|_/)[0].trim();
  const candidate = known.has(leading) || /^[A-Z]{0,3}\d{1,3}(?:[.\-]\d+)?$/.test(leading) ? leading : '';
  if (candidate !== revision) {
    return [{ field: 'revision', group: 'Filename revision',
      text: `Filename revision ${candidate ? '“' + candidate + '”' : 'missing'}; title block “${valueOf(row, 'revision')}”.` }];
  }
  return [];
}

export function filenameComposition(row, check) {
  const byField = new Map(reviewFields(row.template).map(field => [ruleFieldKey(field), field]));
  const missing = [];
  const composed = check.filenameParts.map(({field, separator}) => {
    const source = byField.get(field);
    const value = source ? String(valueOf(row, source.id)).trim() : '';
    if (!value) missing.push(source?.label ?? field.slice(7));
    return separator + value;
  }).join('');
  return {
    missing: [...new Set(missing)],
    expected: missing.length ? '' : composed + '.pdf',
    observed: row.input.name,
    matches: !missing.length && canonical(composed) === fileStem(row.input.name),
  };
}

export function drawingRevisionSequence(row, previous = row.previous, check) {
  const current = valueOf(row, 'revision'), history = row.history;
  const previousRevision = previous?.revision || (canonical(history?.revision) === canonical(current) ? history?.previousRevision : '');
  const config=check?.revisionFormat;
  const stage=config?.mode==='field'?reviewFields(row.template).find(field=>ruleFieldKey(field)===config.source):null;
  return revisionSequenceResult(current, previousRevision, config, stage?valueOf(row,stage.id):undefined);
}

const drawingCheckSources = ['filenameNumber', 'filenameRevision', 'filenameComposition'];
export function drawingCheckReadState(check, row, sources) {
  if(isAdvancedCheck(check))return null; // advanced checks evaluate conditions before reading their target
  if (!row.pendingOcr?.length && !row.template) return null;
  const fields = sources ? null : reviewFields(row.template);
  const ids = checkDependencies(check).map(key => sources?.get(key)?.id ?? fields?.find(field=>ruleFieldKey(field) === key)?.id ?? key);
  return ocrDependencyState(row,ids);
}

export function checkConfiguredDrawings(rows, rules, { only, annotate = false, previousByNumber, hasPreviousBaseline=false, inputs, fullScope=true, states } = {}) {
  const checks = only ? [only] : rules.drawingChecks ?? [];
  const counts = new Map();
  if (checks.some(check => check.kind === 'unique')) {
    for (const row of rows) {
      if (row.error || uncertainReading(row,'number')) continue;
      const key = drawingNumberKey(valueOf(row, 'number'));
      if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  // Resolve mapped keys independently of layout-specific IDs and never use an
  // unresolved reading to manufacture a successful cross-field comparison.
  const sourceCache=new WeakMap();
  function resolveKey(row,key){
    let map=sourceCache.get(row);
    if(!map){map=new Map(reviewFields(row.template).map(field=>[ruleFieldKey(field),field.id]));sourceCache.set(row,map);}
    return map.get(key);
  }
  function read(row,key){
    if(row.error||row.templateWarning)return {value:'',reason:row.error||row.templateWarning};
    const id=resolveKey(row,key);
    if(!id)return {value:'',reason:'Field is not mapped on this layout.'};
    const state=ocrDependencyState(row,[id]);
    if(state)return {id,value:'',pending:state.pending,uncertain:!state.pending,reason:state.reason};
    if(!row.template?.boxes?.[id]&&row.values?.[id]==null)return {value:'',reason:'Field is not mapped on this layout.'};
    return {value:valueOf(row,id),id};
  }
  const advancedScope=fullScope&&!rows.some(row=>row.error||row.ocrError||row.pendingOcr?.length);
  const contexts=new Map(checks.filter(check=>isAdvancedFieldKind(check.kind)).map(check=>[check,buildAdvancedFieldContext(check,rows,read,{fullScope:advancedScope})]));
  const setResults=new Map(checks.filter(check=>isAdvancedSetKind(check.kind)).map(check=>[check,evaluateAdvancedSetCheck(check,rows,{inputs,previousByNumber,hasPreviousBaseline,fullScope:advancedScope,resolveField:(row,key)=>{const result=read(row,key);const reading=row.values?.[result.id];return {...result,uncertain:Boolean(result.reason||reading?.review&&!reading?.manualVerification&&reading?.override===undefined)};}})]));
  return rows.map((row,rowIndex) => {
    const history = row.history;
    const sources = new Map(reviewFields(row.template).map(field =>
      [ruleFieldKey(field), { ...field, value: valueOf(row, field.id) }]));
    const values = {
      pdfPages: String(row.input.pages ?? ''), filename: row.input.name, pdfFolder:relativePdfFolder(row.input), pdfSize: pdfPaperSize(row.sheetSize?.pdf) || pdfSizeLabel(row.sheetSize?.pdf),
      sheetSize: row.sheetSize?.printed?.code, history: [history?.revision, history?.date, history?.description].filter(Boolean).join(' '),
    };
    for (const field of metadataFields) {
      sources.set(field.id, { ...field, value: values[field.id] ?? row.presence?.[field.id]?.status ?? '' });
    }
    return checks.flatMap((check,qaCheck) => {
      const stamp = issue => annotate ? {...issue,qaCheck} : issue;
      if (row.error && check.field !== 'pdfPages' && (check.field !== 'filename' || drawingCheckSources.includes(check.kind))) return [];
      const { id, label, value } = sources.get(check.field) ??
        { id: check.field, label: check.field.slice(7), value: '' };
      const group = `${label} · ${checkKinds[check.kind]}`;
      if(check.field==='pdfFolder'&&!value)return [stamp({field:id,group,text:'Not checked. Choose the PDF from a folder to capture its relative source path.',blocking:true})];
      if(isAdvancedCheck(check)){
        const result=isAdvancedFieldKind(check.kind)?evaluateAdvancedFieldCheck(check,row,read,contexts.get(check)):setResults.get(check)?.[rowIndex];
        rememberAdvanced(states,row,check,result);
        if(!result||result.notApplicable||result.pending)return [];
        if(!result.issue&&!result.reason)return [];
        return [stamp({field:result.field??id,group,text:result.issue??('Not checked. '+result.reason),blocking:result.blocking!==false,observed:result.observed,expected:result.expected})];
      }
      const readState = drawingCheckReadState(check,row,sources);
      if (readState) return readState.pending ? [] : [stamp({field:readState.id,group,text:'Not checked. '+readState.reason,blocking:Boolean(readState.blocking)})];
      if (check.kind === 'filenameComposition') {
        if (row.input.pages !== 1) return [];
        const result = filenameComposition(row, check);
        const text = result.missing.length ? 'Cannot check the filename. Missing drawing value(s): ' + result.missing.join(', ') + '.' :
          'Filename “' + result.observed + '” should be “' + result.expected + '”.';
        return result.matches ? [] : [stamp({ field: id, text, group, blocking: true, observed: result.observed, expected: result.expected })];
      }
      if (drawingCheckSources.includes(check.kind)) return filenameIssues(row, rules, check.kind === 'filenameRevision').map(stamp);
      if (check.kind === 'revisionFormat' || check.kind === 'revisionSequence') {
        const format = check.kind === 'revisionFormat';
        const previous = previousByNumber ? previousByNumber.get(canonical(valueOf(row, 'number'))) ?? null : row.previous;
        const result = format ? revisionFormatResult(check.revisionFormat, value, sources.get(check.revisionFormat.source)?.value) :
          drawingRevisionSequence(row, previous, check);
        return result.issue ? [stamp({ field:id, group, text:result.issue, blocking:format, observed:value, expected:result.expected })] : [];
      }
      let failure = '';
      let blocking = true;
      if (check.kind === 'exists') {
        if (value === 'missing') failure = 'Missing from the mapped area.';
        else if (value === 'uncertain') {
          failure = 'Presence could not be confirmed. Inspect the mapped area.';
          blocking = false;
        } else if (value !== 'present') failure = 'Presence was not checked. Map the area and re-extract the drawing.';
      } else if (check.kind === 'unique') {
        if (!drawingNumberKey(value)) failure = 'A drawing number is required to check for duplicates.';
        else if (counts.get(drawingNumberKey(value)) > 1) failure = `Duplicate drawing number “${value}”.`;
      } else if (check.kind === 'printedSize') {
        failure = row.sheetSize?.printed && row.sheetSize?.pdf ? sizeCheck(row.sheetSize) : 'Both printed size and measured PDF size are required.';
      } else if (check.kind === 'historyRevision') {
        const revision = valueOf(row, 'revision');
        if (!history?.revision || !revision) failure = 'Both revision history and the title-block revision are required.';
        else if (canonical(history.revision) !== canonical(revision)) failure = `History shows “${history.revision}” and title block shows “${revision}”.`;
      } else {
        failure = testDrawingCheck(check, value);
      }
      return failure ? [stamp({ field: id, text: `${label}${value && check.kind !== 'exists' ? ` “${value}”` : ''}. ${failure}`, group, blocking, observed: value, expected: check.kind === 'exists' ? 'Present' :
        ['allowed', 'mask'].includes(check.kind) ? check.values.join(', ') : check.kind === 'unique' ? 'A unique drawing number' :
          check.kind === 'historyRevision' ? valueOf(row, 'revision') : check.kind === 'singlePage' ? 'One page per PDF' : check.kind === 'required' ? 'A value' : undefined })] : [];
    });
  });
}

export function checkRegister(rows, rules, baseline, previousPack, {fullScope=true,inputs}={}) {
  const prior = new Map((baseline ?? []).map(row => [canonical(row.number), row]));
  for(const row of rows)activeAdvancedStates.delete(row);
  const configured = checkConfiguredDrawings(rows, rules, {annotate:true, previousByNumber:prior,hasPreviousBaseline:Boolean(previousPack&&!previousPack.unread&&!previousPack.ambiguous?.size),inputs,fullScope,states:activeAdvancedStates});
  const seen = new Set();
  const requiredReads=new Set(['number','revision',...(rules.drawingChecks??[]).flatMap(checkDependencies)]);
  for (const [index, row] of rows.entries()) {
    const issues = [...configured[index]];
    const flag = (field, text, group, blocking = true) => issues.push({ field, text, group, blocking });
    if (row.error) flag('', row.error, 'PDF extraction');
    if (row.templateWarning) flag('', row.templateWarning, 'Title block layout');
    for (const field of reviewFields(row.template)) {
      const source = row.values[field.id];
      if (uncertainReading(row,field.id)) flag(field.id,`Conflicting extracted readings: ${readingConflictText(source)}. Verify the PDF value before accepting it.`,`${field.label} reading conflict`,requiredReads.has(ruleFieldKey(field)));
      else if (source?.review && source.override === undefined) flag(field.id, `Check ${field.label.toLowerCase()} from ${source.source}.`, `${field.label} extraction review`, false);
    }
    const history = row.history;
    // Historical phrase metadata may remain in a saved session; package classification never creates issues.
    const number = uncertainReading(row,'number')?'':canonical(valueOf(row, 'number'));
    if (uncertainReading(row,'history')) flag('history','Conflicting revision history readings: '+readingConflictText(history)+'. Verify the printed revision.','Revision history reading conflict',requiredReads.has('history'));
    else if (history?.source?.startsWith('OCR ·')) flag('history', 'Check the revision history read by OCR.', 'Revision history extraction review', false);
    if(uncertainReading(row,'sheetSize'))flag('sheetSize','Conflicting printed size readings: '+readingConflictText(mappedReading(row,'sheetSize'))+'. Verify the printed size.','Printed sheet size reading conflict',requiredReads.has('sheetSize'));
    const previous = prior.get(number);
    const changes = previous ? ['revision', 'title', 'status'].filter(id => !uncertainReading(row,id) && previous[id] !== undefined &&
      canonical(previous[id]) !== canonical(valueOf(row, id))) : [];
    row.comparison = !baseline || !number || row.pendingOcr?.length || ['revision','title','status'].some(id=>uncertainReading(row,id)) ? '' : !previous ? (previousPack?.ambiguous.has(number) || previousPack?.unread ? 'Prior match uncertain' : 'New') : changes.includes('revision') ? 'Revised'
      : changes.length ? (previous.revision === undefined ? 'Changed' : 'Changed without revision') : 'Unchanged';
    if (number) seen.add(number);
    if (row.comparison === 'Changed without revision') {
      for (const id of changes) flag(id, `${fields.find(field => field.id === id).label} changed without a revision change.`, `${fields.find(field => field.id === id).label} register discrepancy`);
    }
    row.previous = previous;
    row.issues = issues;
    // A confirmation covers the checks visible at the time, including any duplicates or baseline findings.
    row.issueKey = JSON.stringify(issues.map(({ field, text }) => ({ field, text })));
    if (row.confirmed && row.confirmed.issueKey !== row.issueKey) row.confirmed = null;
  }
  return [...prior].filter(([number]) => !seen.has(number)).map(([, row]) => row);
}

