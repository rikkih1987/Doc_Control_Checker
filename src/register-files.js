import { parseSheetSizeEvidence, pdfSizeLabel, sizeCheck } from './sheet-size.js';
import ExcelJS from 'exceljs';
import { canonical, fields, parseRules, reviewFields, ruleFieldKey, valueOf } from './checks.js';
import { download, parseTemplate, toCsv } from './templates.js';
import { expectedPdfNames } from './issue-pack.js';
import { isCustomField, keyPlanOutcomes } from './layout-fields.js';

import { blockingIssues, decisionFor, openIssues } from './review-decisions.js';

const xlsxType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const metadata = ['Source PDF', 'Page', 'Template', 'Review outcome', 'Confirmed at', 'Issue comparison',
  'Previous revision', 'Previous title', 'Previous status', 'History revision', 'History date',
  'History description', 'History source', 'Exceptions', 'Check decisions', 'Relative PDF path'];
const sizeHeadings = ['Printed sheet size', 'Printed size source', 'PDF page size', 'Sheet-size check'];
const keyPlanHeadings = ['Key plan type', 'Key plan review', 'Key plan note'];

export function validateExportHeadings(rules) {
  if (!rules.columnsConfigured) return;
  const reserved = new Set([...metadata, ...sizeHeadings, ...keyPlanHeadings,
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

export async function importBaseline(file, rules) {
  const workbook = /\.xlsx$/i.test(file.name) ? new ExcelJS.Workbook() : null;
  let values;
  let headings = rules.columns;
  if (workbook) {
    await workbook.xlsx.load(await file.arrayBuffer());
    const sheet = workbook.getWorksheet('Register') ?? workbook.worksheets[0];
    if (!sheet) throw new Error('The workbook has no worksheet.');
    const mapping = workbook.getWorksheet('Column map');
    if (mapping) {
      headings = [];
      mapping.eachRow((row, index) => {
        if (index > 1) headings.push({ id: row.getCell(1).text, label: row.getCell(2).text });
      });
    }
    values = [];
    sheet.eachRow(row => values.push(Array.from({ length: row.cellCount }, (_, index) =>
      row.getCell(index + 1).text)));
  } else {
    values = readCsv(await file.text());
  }
  const header = (values.shift() ?? []).map(canonical);
  const indices = Object.fromEntries(fields.map(({ id }) => {
    const label = canonical(headings.find(column => column.id === id)?.label);
    return [id, header.findIndex(value => (label && value === label) || fieldAliases[id].includes(value))];
  }));
  if (indices.number < 0) throw new Error('The previous register needs a drawing number column.');
  const rows = values.map(row => Object.fromEntries(fields.filter(({ id }) => indices[id] >= 0)
    .map(({ id }) => [id, String(row[indices[id]] ?? '').trim()])))
    .filter(row => row.number);
  if (!rows.length) throw new Error('The previous register contains no drawings.');
  const keys = rows.map(row => canonical(row.number));
  if (new Set(keys).size !== keys.length) throw new Error('The previous register has duplicate drawing numbers.');
  return rows;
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
  const keyPlans = rows.some(row => row.template?.keyPlans?.length);
  return [[...rules.columns.map(column => column.label), ...metadata,
    ...sizeHeadings,
    ...auditFields.flatMap(field => [`Evidence · ${field.label}`, `Source · ${field.label}`]),
    ...[...automaticCustom.values()].flatMap(label => [`Custom · ${label}`, `Evidence · Custom · ${label}`, `Source · Custom · ${label}`]),
    ...(keyPlans ? keyPlanHeadings : [])],
  ...rows.map(row => {
    const customFields = new Map(reviewFields(row.template).filter(field => isCustomField(field.id))
      .map(field => [ruleFieldKey(field), field.id]));
    const rowField = id => customFields.get(id) ?? id;
    const review = row.keyPlanReview;
    return [
      ...rules.columns.map(({ id }) => valueOf(row, rowField(id))), row.input.name, row.number, row.template?.name ?? '',
      reviewOutcome(row), row.confirmed?.at ?? '', row.comparison, row.previous?.revision ?? '',
      row.previous?.title ?? '', row.previous?.status ?? '', row.history?.revision ?? '', row.history?.date ?? '',
      row.history?.description ?? '', row.history?.source ?? '', openIssues(row).map(issue => issue.text).join('\n'),
      row.issues.flatMap(issue => {
        const decision = decisionFor(row, issue);
        return decision ? [`${issue.text} · ${decision.outcome} · ${decision.reason} · ${decision.at}`] : [];
      }).join('\n'), row.input.path ?? '',
      row.sheetSize?.printed?.code ?? '', row.sheetSize?.printed?.source ?? '', pdfSizeLabel(row.sheetSize?.pdf),
      sizeCheck(row.sheetSize) || (row.sheetSize?.printed ? 'Matches' : ''),
      ...auditFields.flatMap(({ id }) => [row.values[rowField(id)]?.value ?? '', row.values[rowField(id)]?.source ?? '']),
      ...[...automaticCustom.keys()].flatMap(label => {
        const id = customFields.get(`custom:${label}`);
        return [valueOf(row, id), row.values[id]?.value ?? '', row.values[id]?.source ?? ''];
      }),
      ...(keyPlans ? [row.template?.keyPlans?.find(plan => plan.id === review?.typeId)?.label ?? '',
        keyPlanOutcomes[review?.outcome] ?? '', review?.note ?? ''] : []),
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

export async function exportRegister(format, rows, rules, missing) {
  const values = registerRows(rows, rules);
  if (format === 'csv') {
    download('drawing-register.csv', toCsv(values), 'text/csv;charset=utf-8');
    return;
  }
  const workbook = new ExcelJS.Workbook();
  addSheet(workbook, 'Register', values, [...rules.columns.map(({ id }) => id === 'title' ? 42 : 26), 36, 8]);
  addSheet(workbook, 'Exceptions', [
    ['Source PDF', 'Page', 'Drawing number', 'Field', 'Check', 'Review outcome', 'Decision', 'Reason', 'Decision time'],
    ...rows.flatMap(row => row.issues.map(issue => [row.input.name, row.number, valueOf(row, 'number'),
      [...reviewFields(row.template), ...(row.template?.keyPlans ?? [])].find(field => field.id === issue.field)?.label ??
        (issue.field === 'keyPlan' ? 'Key plan' : issue.field === 'sheetSize' ? 'Printed sheet size' : issue.field), issue.text, reviewOutcome(row),
      decisionFor(row, issue)?.outcome ?? '', decisionFor(row, issue)?.reason ?? '', decisionFor(row, issue)?.at ?? ''])),

    ...missing.map(row => ['', '', row.number, '', 'Missing from current register', 'Previous issue']),
  ], [36, 8, 28, 22, 82, 20]);
  addSheet(workbook, 'Column map', [['Field', 'Heading'], ...rules.columns.map(({ id, label }) => [id, label])], [20, 34]);
  download('drawing-register.xlsx', await workbook.xlsx.writeBuffer(), xlsxType);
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
    rows: rows.map(({ input, number, template, values, history, confirmed, error, templateWarning, keyPlanReview, keyPlanSuggestion, decisions, sheetSize }) => ({
      inputKey: input.key, number, templateIndex: indexTemplate(template), values, history, confirmed,
      error, templateWarning, keyPlanReview, keyPlanSuggestion, decisions, sheetSize,
    })),
  };
}

const short = (value, max = 4000) => typeof value === 'string' ? value.slice(0, max) : '';
const rowFields = values => Object.fromEntries(fields.filter(({ id }) => typeof values?.[id] === 'string')
  .map(({ id }) => [id, short(values[id])]));

export function parseSession(data) {
  if (data?.type !== 'hdr-doc-control-session' || data.version !== 1 ||
      !Array.isArray(data.inputs) || !Array.isArray(data.rows) || !Array.isArray(data.templates)) {
    throw new Error('Choose a Doc Control Checker session JSON file.');
  }
  const inputs = new Map();
  for (const input of data.inputs) {
    if (typeof input?.name !== 'string' || !input.name.trim() || !/^[a-f0-9]{64}$/.test(input.hash) ||
        !Number.isSafeInteger(input.pages) || input.pages < 1 || typeof input.key !== 'string' ||
        !input.key || inputs.has(input.key)) throw new Error('The session contains an invalid PDF reference.');
    inputs.set(input.key, { key: input.key, name: input.name, path: short(input.path), hash: input.hash, pages: input.pages });
  }
  const snapshots = Array.isArray(data.snapshots) ? data.snapshots.map(parseTemplate) : [];
  const rowKeys = new Set();
  const rows = data.rows.map(item => {
    const input = inputs.get(item?.inputKey);
    const number = item?.number;
    const key = JSON.stringify([item?.inputKey, number]);
    if (!input || !Number.isSafeInteger(number) || number < 1 || number > input.pages || rowKeys.has(key)) {
      throw new Error('The session contains an invalid sheet reference.');
    }
    rowKeys.add(key);
    const template = item.template ? parseTemplate(item.template) : snapshots[item.templateIndex] ?? null;
    if (item.templateIndex != null && !template) throw new Error('The session contains an invalid layout reference.');
    const values = Object.fromEntries(reviewFields(template).flatMap(({ id }) => {
      const value = item.values?.[id];
      return value && typeof value === 'object' ? [[id, {
        value: short(value.value), source: short(value.source, 120), review: value.review === true,
        override: typeof value.override === 'string' ? short(value.override) : undefined,
      }]] : [];
    }));
    const history = item.history && Object.fromEntries(['revision', 'date', 'description', 'source']
      .map(key => [key, short(item.history[key])]));
    return {
      input, number, values, history, template, sheetSize: parseSheetSizeEvidence(item.sheetSize),
      decisions: Object.fromEntries(Object.entries(item.decisions ?? {}).slice(0, 300)
        .filter(([key, decision]) => key.startsWith('[') && key.length < 12_000 && ['approve', 'reject'].includes(decision?.outcome))
        .map(([key, decision]) => [key, { outcome: decision.outcome, reason: short(decision.reason, 1000), at: short(decision.at, 40) }])),
      keyPlanSuggestion: ['uncertain', 'unavailable', 'suggested'].includes(item.keyPlanSuggestion?.status) ? {
        status: item.keyPlanSuggestion.status, typeId: short(item.keyPlanSuggestion.typeId, 80),
        score: Math.max(0, Math.min(100, Number(item.keyPlanSuggestion.score) || 0)),
      } : null,
      keyPlanReview: Object.hasOwn(keyPlanOutcomes, item.keyPlanReview?.outcome) ? {
        typeId: template?.keyPlans?.some(plan => plan.id === item.keyPlanReview.typeId) ? item.keyPlanReview.typeId : '',
        outcome: item.keyPlanReview.outcome, note: short(item.keyPlanReview.note, 1000),
      } : null,
      confirmed: item.confirmed ? { at: short(item.confirmed.at), issueKey: short(item.confirmed.issueKey, 40_000) } : null,
      error: short(item.error), templateWarning: short(item.templateWarning),
    };
  });
  const baseline = Array.isArray(data.baseline) ? data.baseline.map(rowFields).filter(row => row.number) : null;
  return { inputs: [...inputs.values()], rows, rules: parseRules(data.rules), templates: data.templates.map(parseTemplate), baseline,
    expected: expectedPdfNames(Array.isArray(data.expected) ? data.expected.join('\n') : '') };
}
