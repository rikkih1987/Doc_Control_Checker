import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { basename, extname, join, resolve } from 'node:path';
import { build } from 'vite';

const root = resolve(import.meta.dirname, '..');
const dist = join(root, 'dist');
const engines = join(dist, 'engines');
const output = join(root, 'release', 'DC_Wizard.html');
const pdfDirectories = ['cmaps', 'iccs', 'standard_fonts', 'wasm'];
const mimeTypes = { '.wasm': 'application/wasm' };

async function toDataUrl(path) {
  const mime = mimeTypes[extname(path)] ?? 'application/octet-stream';
  return `data:${mime};base64,${(await readFile(path)).toString('base64')}`;
}

// PDF.js uses synchronous XHR for its ICC colour profiles and fetch for its other binary assets.
function workerAssetLoader(assets, synchronous = false) {
  return `
    (() => {
      const assets = new Map(${JSON.stringify(Object.entries(assets))});
      const find = url => assets.get(String(url)) ?? url;
      const fetch = self.fetch.bind(self);
      self.fetch = (url, options) => fetch(find(url), options);
      ${synchronous ? `
      const open = XMLHttpRequest.prototype.open;
      XMLHttpRequest.prototype.open = function(method, url, ...args) {
        return open.call(this, method, find(url), ...args);
      };
      ` : ''}
    })();
  `;
}

const html = await readFile(join(dist, 'index.html'), 'utf8');
const script = html.match(/<script type="module"[^>]* src="([^"]+)"[^>]*><\/script>/);
const style = html.match(/<link rel="stylesheet"[^>]* href="([^"]+)"[^>]*>/);
const policy = html.match(/<meta http-equiv="Content-Security-Policy"[^>]*>/);
const pdfWorkerFiles = (await readdir(join(dist, 'assets'))).filter(name => /^pdf\.worker\.min-.*\.mjs$/.test(name));
if (!script || !style || !policy || pdfWorkerFiles.length !== 1) {
  throw new Error('Expected a Vite build with one app script, one stylesheet and one PDF worker.');
}

const pdfAssets = {};
const notices = [];
for (const directory of pdfDirectories) {
  const folder = join(engines, 'pdf', directory);
  for (const name of await readdir(folder)) {
    const path = join(folder, name);
    if (name.startsWith('LICENSE')) {
      notices.push([directory + '/' + name, await readFile(path, 'utf8')]);
    } else if (extname(name) !== '.js') {
      pdfAssets[`https://pdf-assets.invalid/${directory}/${name}`] = await toDataUrl(path);
    }
  }
}
for (const name of await readdir(join(engines, 'notices'))) {
  notices.push([name, await readFile(join(engines, 'notices', name), 'utf8')]);
}

// Chromium blocks module workers opened from file URLs. Bundle PDF.js as a classic worker.
const workerBuild = await build({
  configFile: false,
  define: { "import.meta.url": "self.location.href" },
  publicDir: false,
  build: {
    write: false,
    lib: {
      entry: join(dist, 'assets', pdfWorkerFiles[0]),
      formats: ['iife'],
      name: 'OfflinePdfWorker',
    },
  },
});
const pdfWorker = workerAssetLoader(pdfAssets, true) + workerBuild[0].output[0].code;
const ocrModel = await toDataUrl(join(engines, 'ocr/lang/eng.traineddata.gz'));
const ocrCore = await readFile(join(engines, 'ocr/core/tesseract-core-lstm.wasm.js'), 'utf8');
const ocrWorker = workerAssetLoader({ 'https://ocr-assets.invalid/eng.traineddata.gz': ocrModel }) +
  '\n' + ocrCore + '\n' + await readFile(join(engines, 'ocr/worker.min.js'), 'utf8');

const assets = JSON.stringify({ pdfWorker, ocrWorker }).replaceAll('<', '\\u003c');
const app = (await readFile(join(dist, script[1]), 'utf8')).replace(/<\/script/gi, '<\\/script');
const css = await readFile(join(dist, style[1]), 'utf8');
const hash = createHash('sha256').update(app.replace(/\r\n?/g, '\n')).digest('base64');
const standalonePolicy = [
  "default-src 'none'",
  `script-src 'sha256-${hash}' blob: 'wasm-unsafe-eval'`,
  "style-src 'unsafe-inline'",
  'connect-src data: blob: https:',
  'worker-src blob:',
  'img-src data: blob:',
  'font-src data: blob:',
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

const escapeHtml = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const licences = '<details><summary>Third-party licences</summary>' + notices.map(([name, licence]) =>
  `<details><summary>${escapeHtml(name)}</summary><pre>${escapeHtml(licence)}</pre></details>`).join('') + '</details>';
const licencesSlot = /<div id="about-licences">[\s\S]*?<\/div>/;
if (!licencesSlot.test(html)) throw new Error('The About dialog is missing its licence section.');
const standalone = html
  .replace(policy[0], () => `<meta http-equiv="Content-Security-Policy" content="${standalonePolicy}">`)
  .replace(script[0], () => `<script type="application/json" id="standalone-assets">${assets}</script>\n    <script type="module">${app}</script>`)
  .replace(style[0], () => `<style>${css}</style>`)
  .replace(licencesSlot, () => `<div id="about-licences">${licences}</div>`);

await mkdir(join(root, 'release'), { recursive: true });
await writeFile(output, standalone);
console.log(`Standalone HTML: release/${basename(output)} (${(Buffer.byteLength(standalone) / 1024 / 1024).toFixed(1)} MiB)`);
