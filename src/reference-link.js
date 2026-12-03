export function referenceAddress(value) {
  const raw = value.trim();
  if (/^(?:[A-Za-z]:[\\/]|\\\\|file:\/\/)/i.test(raw)) return { kind: 'file', value: raw };
  try {
    const url = new URL(raw);
    if (url.protocol === 'https:' && !url.username && !url.password) return { kind: 'web', value: url.href };
  } catch { /* The form reports invalid addresses. */ }
  throw new Error('Enter an HTTPS link or a network or local file path.');
}

export async function fetchReferenceFile(address, format) {
  let response;
  try {
    response = await fetch(address, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(30000) });
  } catch {
    throw new Error('The direct download was blocked or timed out. Open the link to sign in or download it, then choose the saved file.');
  }
  if (!response.ok) throw new Error(`The link returned HTTP ${response.status}. Open it in a browser or choose the downloaded file.`);
  const blob = await response.blob();
  const sample = new Uint8Array(await blob.slice(0, 4096).arrayBuffer());
  const zip = sample[0] === 80 && sample[1] === 75 && sample[2] === 3 && sample[3] === 4;
  const text = new TextDecoder().decode(sample).trimStart();
  const url = new URL(response.url || address);
  const name = url.pathname.split('/').at(-1) || 'Linked reference';
  const ext = format || (zip ? 'xlsx' : /\.csv$/i.test(name) || /text\/csv/i.test(blob.type) || text.split(/\r?\n/, 1)[0].includes(',') ? 'csv' : '');
  if (!ext || (ext === 'xlsx' && !zip) || (ext === 'csv' && (zip || !text || /^[<{\[]/.test(text) || text.includes('\0')))) {
    throw new Error('The link did not return a workbook or CSV. Open it to download the file, then choose the saved copy.');
  }
  let filename = name;
  try { filename = decodeURIComponent(name); } catch { /* Keep the readable URL segment. */ }
  if (!filename.toLowerCase().endsWith('.' + ext)) filename += '.' + ext;
  return new File([blob], filename);
}
