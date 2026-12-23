import { parseManualOcrVerification } from './ocr-review.js';
import { validatePackageDiscoveries } from './drawing-packages.js';
import { combinePackageNames, manualPackageLimit } from './drawing-manager-model.js';
import { roleLabel } from './team-model.js';
import { drawingNumberKey } from './reference-comparison.js';
import { checkedAgreement, checkedReadingConflict, describeReadSource } from './ocr-evidence.js';
import { checkedPresence, presenceFields, presenceLabel } from './presence-fields.js';
import { parseReferenceMapping, referenceFieldKey } from './reference-mapping.js';
import { parseSheetSizeEvidence, pdfSizeLabel, sizeCheck } from './sheet-size.js';
import ExcelJS from 'exceljs';
import { canonical, fields, parseRules, reviewFields, ruleFieldKey, valueOf } from './checks.js';
import { download, parseTemplate, toCsv } from './templates.js';
import { expectedPdfNames } from './issue-pack.js';
import { isCustomField } from './layout-fields.js';

import { blockingIssues, decisionFor, openIssues } from './review-decisions.js';
import { parseRecognitionEvidence } from './layout-recognition.js';

const xlsxType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const metadata = ['Source PDF', 'Page', 'Template', 'Review outcome', 'Confirmed at', 'Issue comparison',
  'Previous revision', 'Previous title', 'Previous status', 'History revision', 'History date',
  'History description', 'History source', 'Exceptions', 'Check decisions', 'Relative PDF path', 'Sheet confirmed by'];
const coverageHeadings = ['Pack processing status', 'Pack processing notes'];
const sharedExportHeadings = ['Shared review export status', 'Shared pack', 'Last verified or synced (UTC)', 'Exported by (self-declared)'];
const matchingHeading = 'Matching text';
const groupingHeading = 'Drawing packages';
const sizeHeadings = ['Printed sheet size', 'Printed size source', 'PDF page size', 'Sheet-size check'];
const presenceHeadings = presenceFields.map(field => `${field.label} presence`);

export function validateExportHeadings(rules) {
  if (!rules.columnsConfigured) return;
  const reserved = new Set([...metadata, ...sizeHeadings, ...presenceHeadings, ...coverageHeadings, ...sharedExportHeadings, matchingHeading, groupingHeading,
    ...rules.columns.flatMap(({ label }) => [`Evidence · ${label}`, `Source · ${label}`])].map(canonical));
  const conflict = rules.columns.find(({ label }) => reserved.has(canonical(label)));
  if (conflict) throw new Error(`Choose a different export heading for “${conflict.label}”. The register already uses it.`);
}

const fieldAliases = {
  number: ['DRAWING NUMBER', 'SHEET NUMBER', 'DOCUMENT NUMBER', 'NUMBER'],
  title: ['DRAWING TITLE', 'SHEET TITLE', 'TITLE'],
  revision: ['REVISION', 'REV'],
  status: ['STATUS / SUITABILITY', 'SUITABILITY', 'STATUS'],
};

function readCsv(text) {
  const rows = [];
  let row = [], value = '', quoted = false;
  const input = text.replace(/^\uFEFF/, '');
  for (let index = 0; index < input.length; index++) {
    const char = input[index];
    if (char === '"') {
      if (quoted && input[index + 1] === '"') { value += '"'; index++; }
      else quoted = !quoted;
    } else if (!quoted && (char === ',' || char === '\n' || char === '\r')) {
      row.push(value);
      value = '';
      if (char === ',') continue;
      if (char === '\r' && input[index + 1] === '\n') index++;
      rows.push(row);
      row = [];
    } else {
      value += char;
    }
  }
  if (quoted) throw new Error('The CSV contains an unclosed quoted field.');
  if (value || row.length) rows.push([...row, value]);
  return rows;
}

export async function openReferenceRegister(file) {
  if (/\.xlsx$/i.test(file.name)) {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(await file.arrayBuffer());
    const sheets = workbook.worksheets.filter(sheet => sheet.state === 'visible' && sheet.name !== 'Column map')
      .map(sheet => ({
        name: sheet.name,
        headings: number => {
          const headers = [];
          sheet.getRow(number).eachCell((cell, index) => { if (cell.text.trim()) headers.push([index, cell.text.trim().slice(0, 300)]); });
          return headers;
        },
        rows: function* (first, last, limit = Infinity) {
          // ExcelJS keeps existing row numbers even when the worksheet has gaps.
          let emitted = 0;
          for (let number = first; number <= Math.min(last ?? sheet.rowCount, sheet.rowCount) && emitted < limit; number++) {
            const row = sheet.findRow(number);
            if (row?.hasValues) {
              yield { number, text: index => row.getCell(index).text };
              emitted++;
            }
          }
        },
      }));
    if (!sheets.length) throw new Error('This workbook has no visible reference worksheets.');
    const headings = [];
    workbook.getWorksheet('Column map')?.eachRow((row, index) => {
      if (index > 1) headings.push({ id: row.getCell(1).text, label: row.getCell(2).text });
    });
    return { sheets, headings };
  }
  if (!/\.csv$/i.test(file.name)) throw new Error('Choose an Excel workbook (.xlsx) or CSV register.');
  const values = readCsv(await file.text());
  return { sheets: [{
    name: 'CSV',
    headings: number => (values[number - 1] ?? []).flatMap((value, index) => value.trim() ? [[index + 1, value.trim().slice(0, 300)]] : []),
    rows: function* (first, last, limit = Infinity) {
      const stop = Math.min(last ?? values.length, values.length);
      let emitted = 0;
      for (let number = first; number <= stop && emitted < limit; number++) {
        const row = values[number - 1];
        if (!row.some(value => value.trim())) continue;
        yield { number, text: index => row[index - 1] ?? '' };
        emitted++;
      }
    },
  }], headings: [] };
}

export function suggestedReferenceColumns(sheet, header, labels = []) {
  const headings = sheet.headings(header);
  return Object.fromEntries(fields.flatMap(({ id }) => {
    const label = canonical(labels.find(column => column.id === id)?.label);
    const match = (label && headings.find(([, name]) => canonical(name) === label)) ||
      headings.find(([, name]) => fieldAliases[id].includes(canonical(name)));
    return match ? [[id, { index: match[0], heading: match[1] }]] : [];
  }));
}

export function readMappedReference(book, value) {
  const mapping = parseReferenceMapping(value);
  const sheet = book.sheets.find(item => item.name === mapping.sheet);
  if (!sheet) throw new Error(`The register does not contain the mapped worksheet “${mapping.sheet}”. Choose a worksheet and remap it.`);
  const headings = new Map(sheet.headings(mapping.header));
  if ([...Object.values(mapping.columns), ...(mapping.scope ? [mapping.scope] : [])].some(({ index, heading }) => canonical(headings.get(index)) !== canonical(heading))) {
    throw new Error('The mapped column headings have changed. Check the header row and remap the columns.');
  }
  const rows = [];
  const excluded = new Set();
  const allowed = new Set(mapping.scope?.values.map(canonical));
  const stats = { scanned: 0, blank: 0, excluded: 0 };
  for (const source of sheet.rows(mapping.first, mapping.last)) {
    stats.scanned++;
    const number = source.text(mapping.columns.number.index).trim();
    const key = drawingNumberKey(number);
    if (!key) stats.blank++;
    const inScope = !mapping.scope || allowed.has(canonical(source.text(mapping.scope.index)));
    if (!inScope) {
      stats.excluded++;
      if (key) excluded.add(key);
      continue;
    }
    if (!key) continue;
    const row = Object.fromEntries(Object.entries(mapping.columns).map(([id, { index }]) => [id, source.text(index).trim()]));
    rows.push({ sourceRow: source.number, ...row });
  }
  for (const row of rows) excluded.delete(drawingNumberKey(row.number));
  return { rows, stats, excluded: [...excluded] };
}

export function referenceMappingForBook(book, rules) {
  if (rules.referenceMapping) return rules.referenceMapping;
  const sheet = book.sheets.find(item => item.name === 'Register') ?? book.sheets[0];
  return parseReferenceMapping({ sheet: sheet.name, header: 1, first: 2, columns: suggestedReferenceColumns(sheet, 1,
    book.headings.length ? book.headings : rules.columns) });
}

function reviewOutcome(row) {
  return row.confirmed && blockingIssues(row).length ? 'Reviewed · blocking checks'
    : openIssues(row).length ? 'Needs review' : row.confirmed ? 'Reviewed' : 'No open checks';
}

function registerRows(rows, rules) {
  const custom = new Map();
  for (const row of rows) {
    for (const field of reviewFields(row.template)) {
      if (isCustomField(field.id) && !custom.has(canonical(field.label))) custom.set(canonical(field.label), field.label);
    }
  }
  const auditFields = rules.columnsConfigured ? rules.columns : fields;
  const automaticCustom = rules.columnsConfigured ? new Map() : custom;
  const presenceColumns = presenceFields.filter(({ id }) => rows.some(row => row.template?.boxes?.[id]));
  return [[...rules.columns.map(column => column.label), ...metadata,
    ...sizeHeadings, matchingHeading, groupingHeading,
    ...auditFields.flatMap(field => [`Evidence · ${field.label}`, `Source · ${field.label}`]),
    ...[...automaticCustom.values()].flatMap(label => [`Custom · ${label}`, `Evidence · Custom · ${label}`, `Source · Custom · ${label}`]),
    ...presenceColumns.map(({ label }) => `${label} presence`)],
  ...rows.map(row => {
    const customFields = new Map(reviewFields(row.template).filter(field => isCustomField(field.id))
      .map(field => [ruleFieldKey(field), field.id]));
    const rowField = id => customFields.get(id) ?? id;
    return [
      ...rules.columns.map(({ id }) => valueOf(row, rowField(id))), row.input.name, row.number, row.template?.name ?? '',
      reviewOutcome(row), row.confirmed?.at ?? '', row.comparison, row.previous?.revision ?? '',
      row.previous?.title ?? '', row.previous?.status ?? '', row.history?.revision ?? '', row.history?.date ?? '',
      row.history?.description ?? '', describeReadSource(row.history), openIssues(row).map(issue => issue.text).join('\n'),
      row.issues.flatMap(issue => {
        const decision = decisionFor(row, issue);
        return decision ? [`${issue.text} · ${decision.outcome} · ${decision.actor || 'Unattributed'} · ${decision.reason} · ${decision.at}`] : [];
      }).join('\n'), row.input.path ?? '', row.confirmed?.actor ?? '',
      row.sheetSize?.printed?.code ?? '', row.sheetSize?.printed?.source === 'OCR' ? describeReadSource({ ...row.sheetSize.printed, source: `OCR · ${row.sheetSize.printed.confidence}%` }) : row.sheetSize?.printed?.source ?? '', pdfSizeLabel(row.sheetSize?.pdf),
      rules.drawingChecks.some(check => check.kind === 'printedSize') ?
        sizeCheck(row.sheetSize) || (row.sheetSize?.printed && row.sheetSize?.pdf ? 'Matches' : 'Printed or measured PDF size is missing') : '',
      (row.matchingText ?? []).map(result => `${row.template?.criteria?.[result.index]?.text ?? ''} · ${result.status} · ${result.source}`).join('\n'),
      row.packages?.join('; ') ?? '',
      ...auditFields.flatMap(({ id }) => [row.values[rowField(id)]?.value ?? '', describeReadSource(row.values[rowField(id)])]),
      ...[...automaticCustom.keys()].flatMap(label => {
        const id = customFields.get(`custom:${label}`);
        return [valueOf(row, id), row.values[id]?.value ?? '', describeReadSource(row.values[id])];
      }),
      ...presenceColumns.map(({ id }) => row.template?.boxes?.[id] ?
        presenceLabel(row.presence?.[id] ?? { status: 'untested' }) : ''),
    ];
  })];
}

function addSheet(workbook, name, values, widths) {
  const sheet = workbook.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
  sheet.addRows(values);
  sheet.columns.forEach((column, index) => { column.width = widths[index] ?? 26; });
  sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF102A2B' } };
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: values[0].length } };
  return sheet;
}

const coverageLabel = coverage => coverage.unidentified ? 'Incomplete · unidentified drawings' : coverage.label;
const coverageDescription = item => [
  item.excluded ? 'Excluded' : 'Unresolved', item.stage, item.file,
  item.page ? `Page ${item.page}` : '', item.reason, item.note,
].filter(Boolean).join(' · ');

export function addCoverageColumns([headers, ...rows], coverage) {
  const notes = [
    `${coverage.pending} pages awaiting extraction · ${coverage.failed} unresolved skips` +
      (coverage.unidentified ? ` · ${coverage.unidentified} unidentified sheets` : ''),
    ...coverage.items.map(coverageDescription),
  ].join('\n');
  const info = coverage.sharedExport;
  return [[...headers, ...coverageHeadings, ...(info ? sharedExportHeadings : [])],
    ...(rows.length ? rows : [headers.map(() => '')]).map((row, index) =>
      [...row, coverageLabel(coverage), index === 0 ? notes : '',
        ...(info ? [info.status, info.pack, info.synced, info.actor] : [])])];
}

function addCoverageSheet(workbook, coverage) {
  const info = coverage.sharedExport;
  if (info) addSheet(workbook, 'Shared export status', [
    ['Export status', 'Shared pack', 'Last verified or synced (UTC)', 'Exported by', 'Identity', 'Notes'],
    [info.status, info.pack, info.synced, info.actor, 'Self-declared',
      info.final ? 'Verified as of this timestamp only. Later shared changes are not reflected. Follow your normal issue authorisation process.' :
        'Working copy only. Do not use for issue sign-off.'],
  ], [48, 52, 34, 26, 20, 78]);
  addSheet(workbook, 'Pack processing', [
    ['Status', 'Stage', 'PDF or folder', 'Page', 'Details', 'Exclusion reason'],
    [coverageLabel(coverage), '', '', '', `${coverage.pending} pages awaiting extraction · ${coverage.failed} unresolved skips` +
      (coverage.unidentified ? ` · ${coverage.unidentified} unidentified sheets` : ''), ''],
    ...coverage.items.map(item => [item.excluded ? 'Excluded' : 'Unresolved', item.stage, item.file,
      item.page ?? '', item.reason, item.note ?? '']),
  ], [45, 18, 60, 9, 74, 55]);
}

export async function exportRegister(format, rows, rules, missing, coverage, filename = 'drawing-register', reviewEvents = []) {
  const values = registerRows(rows, rules);
  if (format === 'csv') {
    download(`${filename}.csv`, toCsv(addCoverageColumns(values, coverage)), 'text/csv;charset=utf-8');
    return;
  }
  const workbook = new ExcelJS.Workbook();
  addSheet(workbook, 'Register', values, [...rules.columns.map(({ id }) => id === 'title' ? 42 : 26), 36, 8]);
  addSheet(workbook, 'Exceptions', [
    ['Source PDF', 'Page', 'Drawing number', 'Field', 'Check', 'Review outcome', 'Decision', 'Reason', 'Decision time', 'Check group', 'Reviewer', 'Identity'],
    ...rows.flatMap(row => row.issues.map(issue => [row.input.name, row.number, valueOf(row, 'number'),
      [...reviewFields(row.template), ...presenceFields].find(field => field.id === issue.field)?.label ??
        (issue.field === 'sheetSize' ? 'Printed sheet size' : issue.field), issue.text, reviewOutcome(row),
      decisionFor(row, issue)?.outcome ?? '', decisionFor(row, issue)?.reason ?? '', decisionFor(row, issue)?.at ?? '', issue.group ?? '',
      decisionFor(row, issue)?.actor ?? '', decisionFor(row, issue)?.identity ?? ''])),

    ...missing.map(row => ['', '', row.number, '', 'Missing from current register', 'Previous issue']),
  ], [36, 8, 28, 22, 82, 20]);
  addSheet(workbook, 'Column map', [['Field', 'Heading'], ...rules.columns.map(({ id, label }) => [id, label])], [20, 34]);
  if (reviewEvents.length) addSheet(workbook, 'Shared review history', [
    ['Time', 'Reviewer', 'Identity', 'Action', 'Package sheet key', 'Check or field', 'Decision or value', 'Reason'],
    ...reviewEvents.map(event => [event.at, event.actorName ?? event.actor, 'Self-declared', event.kind, event.sheetKey, event.issueKey ?? event.heldEventId ?? '',
      event.decision?.outcome ?? event.correction?.value ?? event.assigneeName ?? event.assignee ?? event.team?.map(member => `${member.name} (${member.role ? roleLabel(member.role) + ', ' : ''}${member.active ? 'active' : 'inactive'})`).join('; ') ?? (event.confirmed == null ? '' : String(event.confirmed)),
      event.decision?.reason ?? event.reason ?? '']),
  ], [25, 30, 18, 18, 58, 58, 26, 55]);
  addCoverageSheet(workbook, coverage);
  download(`${filename}.xlsx`, await workbook.xlsx.writeBuffer(), xlsxType);
}

export function saveSession({ inputs, rows, rules, templates, baseline, expected = [] }) {
  const snapshots = [];
  const indices = new Map();
  const indexTemplate = template => {
    if (!template) return null;
    if (!indices.has(template)) {
      indices.set(template, snapshots.length);
      snapshots.push(template);
    }
    return indices.get(template);
  };
  return {
    version: 1, type: 'hdr-doc-control-session', inputs, rules, templates, baseline, expected, snapshots,
    rows: rows.map(({ input, number, template, values, history, confirmed, error, templateWarning, presence, decisions, sheetSize, matchingText, packages, automaticPackages, packageDiscoveries, packageScanIssue, pendingOcr, ocrError, layoutRecognition }) => ({
      inputKey: input.key, number, templateIndex: indexTemplate(template), values, history, confirmed,
      error, templateWarning, presence, decisions, sheetSize, matchingText, packages, automaticPackages,
      ...(packageDiscoveries?.length ? { packageDiscoveries } : {}),
      ...(packageScanIssue ? {packageScanIssue} : {}),
      ...(layoutRecognition ? {layoutRecognition} : {}),
      ...(pendingOcr?.length ? {pendingOcr,ocrError} : {}),
    })),
  };
}

const short = (value, max = 4000) => typeof value === 'string' ? value.slice(0, max) : '';
const rowFields = values => Object.fromEntries(Object.entries(values ?? {})
  .filter(([id, value]) => referenceFieldKey(id) && typeof value === 'string').map(([id, value]) => [id, short(value)]));

export async function exportComparisonWorkbook(summary, exceptions, candidates, coverage, filename = 'drawing-register-comparison') {
  const workbook = new ExcelJS.Workbook();
  addSheet(workbook, 'Drawing summary', summary, [28, 24, 18, 18, 50, 8, 65, 45]);
  addSheet(workbook, 'Field exceptions', exceptions, [28, 24, 24, 42, 42, 50, 8, 65, 24, 18]);
  addSheet(workbook, 'Similar references', candidates, [28, 28, 18, 52, 55]);
  addCoverageSheet(workbook, coverage);
  download(`${filename}.xlsx`, await workbook.xlsx.writeBuffer(), xlsxType);
}

export function parseSession(data) {
  if (data?.type !== 'hdr-doc-control-session' || data.version !== 1 ||
      !Array.isArray(data.inputs) || !Array.isArray(data.rows) || !Array.isArray(data.templates)) {
    throw new Error('Choose a DC Wizard review backup JSON file.');
  }
  const inputs = new Map();
  for (const input of data.inputs) {
    if (typeof input?.name !== 'string' || !input.name.trim() || !/^[a-f0-9]{64}$/.test(input.hash) ||
        !Number.isSafeInteger(input.pages) || input.pages < 1 || typeof input.key !== 'string' ||
        !input.key || inputs.has(input.key)) throw new Error('The review backup contains an invalid PDF reference.');
    inputs.set(input.key, { key: input.key, name: input.name, path: short(input.path), hash: input.hash, pages: input.pages,
      manualPackages: combinePackageNames(Array.isArray(input.manualPackages) ? input.manualPackages.slice(0,manualPackageLimit) : []) });
  }
  const snapshots = Array.isArray(data.snapshots) ? data.snapshots.map(parseTemplate) : [];
  const rowKeys = new Set();
  const rows = data.rows.map(item => {
    const input = inputs.get(item?.inputKey);
    const number = item?.number;
    const key = JSON.stringify([item?.inputKey, number]);
    if (!input || !Number.isSafeInteger(number) || number < 1 || number > input.pages || rowKeys.has(key)) {
      throw new Error('The review backup contains an invalid sheet reference.');
    }
    rowKeys.add(key);
    const template = item.template ? parseTemplate(item.template) : snapshots[item.templateIndex] ?? null;
    if (item.templateIndex != null && !template) throw new Error('The review backup contains an invalid layout reference.');
    const values = Object.fromEntries(reviewFields(template).flatMap(({ id }) => {
      const value = item.values?.[id];
      return value && typeof value === 'object' ? [[id, {
        value: short(value.value), source: short(value.source, 120), review: value.review === true,
        ...(value.ocrFallback ? {ocrFallback:short(value.ocrFallback)} : {}),
        ...(parseManualOcrVerification(value.manualVerification) ? {manualVerification:parseManualOcrVerification(value.manualVerification)} : {}),
        ocrAgreement: checkedAgreement(value.ocrAgreement), readingConflict:checkedReadingConflict(value.readingConflict),
        override: typeof value.override === 'string' ? short(value.override) : undefined,
      }]] : [];
    }));
    const history = item.history && {
      ...Object.fromEntries(['revision', 'previousRevision', 'date', 'description', 'source'].map(key => [key, short(item.history[key])])),
      ocrAgreement: checkedAgreement(item.history.ocrAgreement), readingConflict:checkedReadingConflict(item.history.readingConflict),
      ...(parseManualOcrVerification(item.history.manualVerification) ? {manualVerification:parseManualOcrVerification(item.history.manualVerification)} : {}),
    };
    const mappedIds = new Set([...reviewFields(template).map(field=>field.id),'history','sheetSize',...presenceFields.map(field=>field.id)].filter(id=>template?.boxes?.[id]));
    const pendingOcr = [...new Set((Array.isArray(item.pendingOcr) ? item.pendingOcr : []).slice(0,150).filter(id=>mappedIds.has(id)))];
    const automaticPackages = combinePackageNames((Array.isArray(item.automaticPackages) ? item.automaticPackages :
      Array.isArray(item.packages) ? item.packages : []).slice(0,50));
    return {
      input, number, values, history, template, pendingOcr, ocrError:pendingOcr.length ? short(item.ocrError,300) : '', sheetSize: parseSheetSizeEvidence(item.sheetSize),
      decisions: Object.fromEntries(Object.entries(item.decisions ?? {}).slice(0, 300)
        .filter(([key, decision]) => key.startsWith('[') && key.length < 12_000 && ['approve', 'reject', 'ignore', 'return'].includes(decision?.outcome))
        .map(([key, decision]) => [key, { outcome: decision.outcome, reason: short(decision.reason, 1000), at: short(decision.at, 40), actor: short(decision.actor, 90), identity: short(decision.identity, 25) }])),
      presence: checkedPresence(item.presence),
      automaticPackages, packages: combinePackageNames(automaticPackages,input.manualPackages),
      packageScanIssue: ['timeout','read','pending'].includes(item.packageScanIssue) ? item.packageScanIssue : undefined,
      packageDiscoveries: validatePackageDiscoveries(item.packageDiscoveries)
        .filter(finding => automaticPackages.includes(finding.label)),
      matchingText: (Array.isArray(item.matchingText) ? item.matchingText : []).slice(0, 40)
        .filter(result => Number.isInteger(result?.index) && template?.criteria?.[result.index] &&
          ['found', 'missing', 'unread'].includes(result.status))
        .map(result => ({ index: result.index, field: short(result.field, 40), status: result.status, source: short(result.source, 120) })),
      confirmed: item.confirmed && !pendingOcr.length ? { at: short(item.confirmed.at), issueKey: short(item.confirmed.issueKey, 40_000), actor: short(item.confirmed.actor, 90) } : null,
      error: short(item.error), templateWarning: short(item.templateWarning),
      layoutRecognition: parseRecognitionEvidence(item.layoutRecognition),
    };
  });
  const baseline = Array.isArray(data.baseline) ? data.baseline.map(row => ({
    ...rowFields(row),
    sourceRow: Number.isSafeInteger(row?.sourceRow) && row.sourceRow > 0 ? row.sourceRow : undefined,
  })).filter(row => row.number) : null;
  const templates = data.templates.map(parseTemplate);
  return { inputs: [...inputs.values()], rows, rules: parseRules(data.rules, templates), templates, baseline,
    comparisonMapping: parseReferenceMapping(data.comparisonMapping),
    expected: expectedPdfNames(Array.isArray(data.expected) ? data.expected.join('\n') : '') };
}
