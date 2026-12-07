export const packageKey = name => name.normalize('NFC').trim().replace(/\s+/g, ' ').toUpperCase();
export const manualPackageLimit = 50;

export function combinePackageNames(...lists) {
  const names = new Map();
  for (const list of lists) for (const raw of Array.isArray(list) ? list : []) {
    if (typeof raw !== 'string') continue;
    const label = raw.trim().replace(/\s+/g, ' ');
    if (!label || label.length > 80) continue;
    const key = packageKey(label);
    if (!names.has(key)) names.set(key,label);
  }
  return [...names.values()];
}

export function setAutomaticPackages(row, automatic, discoveries = row.packageDiscoveries) {
  row.packageDiscoveries = discoveries;
  row.automaticPackages = combinePackageNames(automatic);
  row.packages = combinePackageNames(row.automaticPackages, row.input.manualPackages);
}

export function drawingManagerRows(inputs, connected, rows, problems, filenameIssue) {
  const byInput = new Map();
  for (const row of rows) {
    const info = byInput.get(row.input.key) ?? { count:0, failed:0, names:new Set(), numbers:new Set() };
    if (row.error) { info.failed++; info.reason ??= row.error; }
    else info.count++;
    for (const name of row.automaticPackages ?? row.packages ?? []) info.names.add(name);
    const number = row.values?.number?.override ?? row.values?.number?.value;
    if (number) info.numbers.add(number);
    byInput.set(row.input.key,info);
  }
  return inputs.map(input => {
    const info = byInput.get(input.key);
    const count = info?.count ?? 0;
    const failed = info?.failed ?? 0;
    const filename = filenameIssue(input.name);
    const state = !connected.has(input.key) ? 'Reconnect PDF' : failed ? 'Extraction skipped' :
      count === input.pages ? 'Extracted' : 'Awaiting extraction';
    return { input, id:input.key, label:input.name, path:input.path, state, filename, note:info?.reason,
      manual:input.manualPackages ?? [], auto:[...(info?.names ?? [])], numbers:[...(info?.numbers ?? [])] };
  }).concat(problems.filter(problem => problem.stage !== 'Extraction').map(problem => ({
    id:JSON.stringify([problem.stage,problem.file]), label:problem.file,
    state:problem.excluded ? 'Excluded' : 'Skipped at intake', note:`${problem.stage} · ${problem.reason}${problem.excluded ? ' · ' + problem.note : ''}`,
    manual:[], auto:[], numbers:[],
  })));
}

export function filterDrawingManagerRows(rows, search, status, packageFilter) {
  const tokens = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return rows.filter(row => {
    if (status && (status === 'Filename issue' ? !row.filename : status !== row.state)) return false;
    if (packageFilter) {
      if (!row.input) return false;
      const packages = row.manual.concat(row.auto);
      if (packageFilter === ':none' ? packages.length : !packages.some(name => packageKey(name) === packageFilter.slice(1))) return false;
    }
    const haystack = [row.label,row.path,row.state,row.filename,row.note,...row.numbers,...row.manual,...row.auto].join(' ').toLowerCase();
    return tokens.every(token => haystack.includes(token));
  });
}
