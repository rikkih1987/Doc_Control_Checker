import { canonical, fields, parseRules, ruleFieldKey } from './checks.js';

import { checkDependencies } from './ocr-review.js';

export function mappedFieldPurpose(field, rules) {
  const key=ruleFieldKey(field);
  return rules.drawingChecks.some(check=>checkDependencies(check).includes(key) ||
    (key==='history' && check.kind==='revisionSequence'))?'QA check':'Metadata';
}

export const standardsType = 'hdr-doc-control-standards';
export const projectType = 'hdr-doc-control-project';
export function standardsRules(value = {}) {
  const { drawingChecks, columns, columnsConfigured, referenceComparisonMode } = parseRules(value);
  return { drawingChecks, columns, columnsConfigured, referenceComparisonMode };
}
export function standardsFields(value = {}, declared = []) {
  const names = new Map(fields.map(({id,label}) => [id,label]));
  for (const label of declared) {
    if (typeof label !== 'string' || !label.trim() || label.trim().length > 80) throw new Error('Enter a field name of 1–80 characters.');
    const key = 'custom:'+canonical(label);
    names.set(key,label.trim());
  }
  for (const check of value.drawingChecks ?? []) {
    for (const id of [check.field, ...(check.filenameParts ?? []).map(p=>p.field),check.revisionFormat?.source]) {
      if (typeof id==='string' && id.startsWith('custom:') && !names.has(id)) names.set(id,id.slice(7));
    }
  }
  for (const {id,label} of value.columns ?? []) if (id.startsWith('custom:') && !names.has(id)) names.set(id,id.slice(7)||label);
  return names;
}
export function parseStandardsProfile(data) {
  if (data?.type!==standardsType || data.version!==1 || typeof data.name!=='string' ||
      !data.name.trim() || data.name.trim().length>80 || !/^[a-f0-9-]{36}$/i.test(data.id??'') ||
      !Number.isSafeInteger(data.revision) || data.revision<1 || !data.rules || !Array.isArray(data.rules.drawingChecks) ||
      data.rules.drawingChecks.length>100 || (data.fields!==undefined && (!Array.isArray(data.fields) || data.fields.length>100)))
    throw new Error('Choose a valid DC Wizard standards profile.');
  const rules=standardsRules(data.rules);
  const custom=[...standardsFields(rules,data.fields).entries()].filter(([key])=>key.startsWith('custom:')).map(([,label])=>label);
  return {type:standardsType,version:1,id:data.id.toLowerCase(),revision:data.revision,name:data.name.trim(),fields:custom,rules};
}
export function makeStandardsProfile(name, rules, labels=[], previous=null) {
  return parseStandardsProfile({type:standardsType,version:1,id:previous?.id??crypto.randomUUID(),
    revision:previous?previous.revision+1:1,name,fields:labels,rules:standardsRules(rules)});
}
export function addStandardsVersion(existing, data) {
  const entry=parseStandardsProfile(data);
  const same=existing.find(p=>p.id===entry.id && p.revision===entry.revision);
  if (same && JSON.stringify(same)!==JSON.stringify(entry)) throw new Error('Conflicting contents for this profile version. Save it as a new profile instead.');
  return same?existing:[...existing,entry];
}
export function latestStandards(entries) {
  const latest=new Map();
  for (const item of entries) if (!latest.has(item.id)||latest.get(item.id).revision<item.revision) latest.set(item.id,item);
  return [...latest.values()].sort((a,b)=>a.name.localeCompare(b.name));
}
export function adoptStandards(projectRules, profile, {newProject=false}={}) {
  const source=parseStandardsProfile(profile);
  return parseRules({...projectRules,...source.rules,
    referenceComparisonMode:newProject?source.rules.referenceComparisonMode:projectRules.referenceComparisonMode});
}
export function hasProjectOverrides(rules, pin) {
  return Boolean(pin && JSON.stringify(standardsRules(rules))!==JSON.stringify(pin.rules));
}

// Report the effective project state, never the currently browsed library row.
export function standardsUsage(projectName, rules, pin, entries = []) {
  const newer = pin && latestStandards(entries).find(p => p.id === pin.id && p.revision > pin.revision);
  const overrides = hasProjectOverrides(rules, pin);
  const count = rules?.drawingChecks?.length ?? 0;
  const checks = count + (count === 1 ? ' active drawing check' : ' active drawing checks');
  return {
    title: !projectName ? 'No project open' : pin ? pin.name + ' · v' + pin.revision + ' (pinned)' : 'Project-only rules',
    detail: !projectName ? 'Open or create a project to use a standards profile.' : pin ?
      checks + (overrides ? ' · project overrides' : ' · matches standards') :
      checks + ' · No reusable standards profile attached.',
    tone: !projectName || !pin ? 'neutral' : overrides ? 'warning' : 'active',
    newer: newer ? 'v' + newer.revision + ' available — current project still uses v' + pin.revision + '.' : '',
    overrides,
  };
}
export function browsedStandardsUsage(projectName, pin, selected) {
  if (!selected) return '';
  if (!projectName) return 'Library profile only — open a project before applying.';
  if (pin?.id === selected.id && pin.revision === selected.revision) return 'Active profile on ' + projectName + '.';
  return 'Not applied to ' + projectName + '. Selecting a profile does not change the project.';
}
