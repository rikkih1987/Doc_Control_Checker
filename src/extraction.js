import { createSheetRegionRenderer, ocrRegionScale } from './sheet-region-renderer.js';
import { createPdfParserPool } from './pdf-parser-pool.js';
import { whileDrawingActive } from './drawing-deadline.js';
import { deferDrawingOcr } from './drawing-pipeline.js';
import { competingEmbeddedReadings, selectOcrReading } from './ocr-evidence.js';
import { AnnotationMode, getDocument, GlobalWorkerOptions, PDFDataRangeTransport, PDFWorker, Util } from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { createWorker, OEM, PSM } from 'tesseract.js';
import { parsePaperSize } from './sheet-size.js';
import { classifyPackageReadings, discoveredPackageLabel, resolvePackageAreas } from './drawing-packages.js';
import { extractionFields, parseRevisionHistory } from './checks.js';

const standalone = document.getElementById('standalone-assets');
GlobalWorkerOptions.workerSrc = pdfWorker;
let embeddedWorkers;

const workerUrls = new Map();

function embeddedWorker(name) {
  if (!workerUrls.has(name)) {
    embeddedWorkers ??= JSON.parse(standalone.textContent);
    const url = URL.createObjectURL(new Blob([embeddedWorkers[name]], { type: 'text/javascript' }));
    workerUrls.set(name, url);
    delete embeddedWorkers[name];
  }
  return workerUrls.get(name);
}
const pdfParserPool=createPdfParserPool(()=>{
  const port=new Worker(standalone?embeddedWorker('pdfWorker'):pdfWorker,{type:standalone?'classic':'module'});
  try {
    const worker=new PDFWorker({port});
    return {worker,destroy(){try{worker.destroy();}finally{port.terminate();}}};
  } catch(error){port.terminate();throw error;}
});
export const setPdfParserCount=count=>pdfParserPool.setLimit(count);
export const resetPdfParsers=()=>pdfParserPool.reset();

const assets = new URL(`${import.meta.env.BASE_URL}engines/`, document.baseURI);
const ocrAssets = new URL('ocr/', assets);
const maxOcrPixels = 8_000_000;

const labels = {
  number: /^(?:(?:drawing|document|sheet)\s+(?:no\.?|number)|dwg\.?\s+no\.?)(?=\s|[:#]|$)\s*[:#]?\s*/i,
  title: /^(?:(?:drawing|document|sheet)\s+title|title)(?=[:#]|$|\s+[:#])\s*[:#]?\s*/i,
  revision: /^(?:revision|rev\.?)(?=\s|[:#]|$)\s*[:#]?\s*/i,
  status: /^(?:status\s*\/\s*suitability|suitability|status)(?=\s|[:#]|$)\s*[:#]?\s*/i,
};

function readPdfBytes(file, signal) {
  if (!signal) return file.arrayBuffer();
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    const cancel = () => {
      signal.removeEventListener('abort', cancel);
      reader.abort();
      reject(signal.reason);
    };
    signal.addEventListener('abort', cancel, { once: true });
    reader.onloadend = () => signal.removeEventListener('abort', cancel);
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(file);
  });
}

// After the intake hash verifies the file, a cached reopen can read just the
// ranges PDF.js needs instead of reading another complete network file.
class FileRangeTransport extends PDFDataRangeTransport {
  constructor(file, signal, failed, timings) {
    super(file.size,null,false);
    this.file = file;
    this.signal = signal;
    this.failed = failed;
    this.timings = timings;
    this.stopped = false;
  }
  requestDataRange(begin,end) {
    if (this.stopped) return;
    const read = () => readPdfBytes(this.file.slice(begin,end),this.signal);
    (this.timings ? this.timings.measure('pdfByteRange',read) : read()).then(data => {
      if (!this.stopped) this.onDataRange(begin,new Uint8Array(data));
    }).catch(error => { if (!this.stopped) this.failed(error); });
  }
  abort() { this.stopped = true; }
}

export async function openPdf(file, { signal, isolated = false, knownHash, ranged = false, timings, cached = false, expectedHash, retainVerifiedBytes } = {}) {
  // PDF.js uses this Map method in the worker’s range-stream path.
  const useRange = ranged && knownHash && file.size > 1024 * 1024 && typeof Map.prototype.getOrInsertComputed === 'function';
  const measure = (key, work) => timings ? timings.measure(key,work) : work();
  const data = useRange ? undefined : await measure(cached?'pdfCachedBytes':'pdfBytes', () => readPdfBytes(file, signal));
  signal?.throwIfAborted();
  const digest = knownHash ? null : await measure('pdfHash', () => crypto.subtle.digest('SHA-256', data));
  const hash = knownHash || Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  signal?.throwIfAborted();
  if(expectedHash && hash!==expectedHash)throw new Error('Staged PDF identity changed.');
  if(!knownHash && data && retainVerifiedBytes)retainVerifiedBytes(hash,file,data);
  const pdfAssets = standalone ? new URL('https://pdf-assets.invalid/') : new URL('pdf/', assets);
  const port = isolated ? new Worker(standalone ? embeddedWorker('pdfWorker') : pdfWorker, { type: standalone ? 'classic' : 'module' }) : null;
  const lease=isolated?null:pdfParserPool.acquire();
  let worker;
  try {worker=isolated?new PDFWorker({port}):lease.worker;}
  catch(error){port?.terminate();lease?.release();throw error;}
  const range = useRange ? new FileRangeTransport(file,signal,() => { void close().catch(() => {}); },timings) : undefined;
  let task;
  try {task = getDocument({
    ...(range ? {range,length:file.size,rangeChunkSize:256 * 1024,disableAutoFetch:true,disableStream:true} : {data}), worker,
    cMapUrl: new URL('cmaps/', pdfAssets).href,
    cMapPacked: true,
    standardFontDataUrl: new URL('standard_fonts/', pdfAssets).href,
    iccUrl: new URL('iccs/', pdfAssets).href,
    wasmUrl: new URL('wasm/', pdfAssets).href,
    useWorkerFetch: standalone ? true : undefined,
    useSystemFonts: standalone ? false : undefined,
    enableXfa: false,
  });}catch(error){lease?.release();if(port){try{worker.destroy();}finally{port.terminate();}}throw error;}
  let closing;
  let stopped = false;
  let cancelClose;
  const abortedClose=new Promise(resolve=>{cancelClose=resolve;});
  const stopWorker = () => {
    if(stopped)return;
    stopped=true;
    lease?.release();
    if(port){try{worker.destroy();}finally{port.terminate();}}
  };
  const close=()=>{
    range?.abort();
    return closing ??= Promise.race([Promise.resolve().then(()=>task.destroy()),abortedClose]).finally(stopWorker);
  };
  const abort=()=>{
    // A timed-out document must not terminate another document using the same parser.
    lease?.retire();
    void close().catch(()=>{});
    cancelClose();
    stopWorker();
  };
  signal?.addEventListener('abort', abort, { once: true });
  try {
    const pdf = await measure('pdfOpen', () => task.promise);
    signal?.throwIfAborted();
    return { pdf, hash, close, abort };
  } catch (error) {
    if (!signal?.aborted) void close().catch(() => {});
    throw error;
  } finally {
    signal?.removeEventListener('abort', abort);
  }
}

export async function waitForRender(task, signal) {
  const cancel = () => task.cancel();
  signal?.addEventListener('abort', cancel, { once: true });
  try {
    if (signal?.aborted) cancel();
    await task.promise;
    signal?.throwIfAborted();
  } finally {
    signal?.removeEventListener('abort', cancel);
  }
}

// Bind the renderer to this read job, not to a PDF.js page shared by previews.
export function createSheetRenderScope(page, options={}) {
  return createSheetRegionRenderer(page,{...options,waitForRender,annotationMode:AnnotationMode.DISABLE});
}

export function previewViewport(page, displayWidth, pixelRatio) {
  const view = page.getViewport({ scale: 1 });
  const longestEdge = Math.max(view.width, view.height);
  const desiredScale = Math.max(2400 / longestEdge, displayWidth * Math.max(1.5, pixelRatio) / view.width);
  const maxPreviewPixels = 16_000_000;
  const scale = Math.min(desiredScale, 8192 / longestEdge,
    Math.sqrt(maxPreviewPixels / (view.width * view.height)));
  return page.getViewport({ scale });
}

export function renderPreview(page, canvas, viewport) {
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  return page.render({ canvas, viewport, annotationMode: AnnotationMode.DISABLE });
}

export function renderRegionPreview(page, canvas, box, pixels = 1200) {
  const base = page.getViewport({ scale: 1 });
  const width = base.width * box.width;
  const height = base.height * box.height;
  const viewport = page.getViewport({ scale: pixels / Math.max(width, height) });
  canvas.width = Math.max(1, Math.ceil(viewport.width * box.width));
  canvas.height = Math.max(1, Math.ceil(viewport.height * box.height));
  return page.render({ canvas, viewport, annotationMode: AnnotationMode.DISABLE,
    transform: [1, 0, 0, 1, -viewport.width * box.x, -viewport.height * box.y] });
}

export function createOcr() {
  if (standalone) {
    return createWorker('eng', OEM.LSTM_ONLY, {
      workerPath: embeddedWorker('ocrWorker'),
      langPath: 'https://ocr-assets.invalid/',
      cacheMethod: 'none',
      workerBlobURL: false,
    });
  }
  return createWorker('eng', OEM.LSTM_ONLY, {
    workerPath: new URL('worker.min.js', ocrAssets).href,
    corePath: new URL('core/', ocrAssets).href,
    langPath: new URL('lang/', ocrAssets).href,
    workerBlobURL: false,
  });
}

export async function readPageEvidence(page) {
  const viewport = page.getViewport({ scale: 1 });
  const [content, annotations] = await Promise.all([
    page.getTextContent(),
    page.getAnnotations({ intent: 'display' }).catch(() => []),
  ]);
  const items = content.items.flatMap(item => {
    if (!item.str?.trim()) return [];
    const [a, b, c, d, x, y] = Util.transform(viewport.transform, item.transform);
    const direction = Math.hypot(a, b) || 1;
    return [{
      text: item.str,
      x: (x + a / direction * item.width / 2 + c / 3) / viewport.width,
      y: (y + b / direction * item.width / 2 + d / 3) / viewport.height,
      height: Math.hypot(c, d) / viewport.height,
    }];
  });
  const shxItems = annotations.flatMap(annotation => {
    const title = annotation.titleObj?.str ?? annotation.title;
    const text = annotation.contentsObj?.str ?? annotation.contents;
    if (typeof title !== 'string' || !/AutoCAD SHX Text/i.test(title) ||
        typeof text !== 'string' || !text.trim() || !annotation.rect) return [];
    const [left, bottom, right, top] = annotation.rect;
    const [x1, y1] = viewport.convertToViewportPoint(left, bottom);
    const [x2, y2] = viewport.convertToViewportPoint(right, top);
    return [{ text, x: (x1 + x2) / 2 / viewport.width, y: (y1 + y2) / 2 / viewport.height,
      height: Math.abs(y2 - y1) / viewport.height }];
  });

  let pageText;
  return {
    size: { width: viewport.width, height: viewport.height },
    get text() { return pageText ??= [...items, ...shxItems].map(item => item.text).join(' '); },
    textIn: box => [readRegion(items, box), readRegion(shxItems, box)].join(' ').replace(/\s+/g, ' '),
    coverage: template => extractionFields(template).filter(({ id }) => template.boxes[id] && cleanValue(
      readRegion(items, template.boxes[id]) || readRegion(shxItems, template.boxes[id]), id)).length,
    items, shxItems,
  };
}

export async function readPrintedSize(page, evidence, box, getOcr, mode = 'auto', signal, renderScope) {
  const native=mode==='ocr'?'':parsePaperSize(readRegion(evidence.items,box));
  const shx=['ocr','text'].includes(mode)?'':parsePaperSize(readRegion(evidence.shxItems,box));
  const readingConflict=competingEmbeddedReadings(native,shx);
  if(native||shx)return {code:native||shx,source:native?'PDF text':'SHX comment',confidence:100,readingConflict};
  if (mode === 'text') return undefined;
  try {
    const ocr = await readCrop(page, box, 'sheetSize', await whileDrawingActive(signal,getOcr), parsePaperSize, text => parsePaperSize(text) || text, signal, renderScope);
    const code = parsePaperSize(ocr.text);
    if (code) return { code, source: 'OCR', confidence: Math.round(ocr.confidence), ocrAgreement: ocr.ocrAgreement, readingConflict: ocr.readingConflict };
  } catch (error) {
    if (error === deferDrawingOcr) throw error;
    /* The missing size is reported with the other drawing checks. */
  }
  return undefined;
}

// Classify using the same embedded PDF/SHX text as field extraction. Optional
// OCR uses one sparse-text read per requested region and cannot itself create a
// drawing issue. A separate batch OCR worker is recommended for these calls.
export async function classifyDrawingPackages(page, evidence, template, drawingPackages, getOcr, signal, { resetOcr, timeoutMs = 8_000, problem, timings } = {}) {
  const { resolved, boxes } = resolvePackageAreas(drawingPackages, template);
  if (!resolved.length) return { names: [], discoveries: [] };
  const readText = area => area === 'page' ? evidence.text : evidence.textIn(boxes.get(area));
  const readDiscoveryText = area => {
    const box = boxes.get(area);
    if (!box) return '';
    const pdf = readRegion(evidence.items, box);
    if (discoveredPackageLabel(pdf)) return { text:pdf, source:'PDF text' };
    const shx = readRegion(evidence.shxItems, box);
    return { text:shx, source:'SHX comment' };
  };
  if (!getOcr || resolved.every(pkg => pkg.source === 'text')) {
    return classifyPackageReadings(resolved, { readText, readDiscoveryText });
  }

  const controller = new AbortController();
  let started = false;
  const abort = () => {
    if (controller.signal.aborted) return;
    controller.abort();
    if (started && resetOcr) {
      try { resetOcr(); } catch { /* The classification is optional. */ }
    }
  };
  if (signal?.aborted) abort();
  else signal?.addEventListener('abort', abort, { once: true });
  const timer = setTimeout(() => { problem?.('timeout'); abort(); }, timeoutMs);
  async function readOcr(area) {
    const box = boxes.get(area);
    if (!box || controller.signal.aborted) return '';
    // A PDF render can be cancelled. Tesseract does not cancel an individual
    // recognition, so the caller can reset its dedicated worker on timeout.
    return new Promise((resolve, reject) => {
      const done = text => {
        controller.signal.removeEventListener('abort', cancelled);
        resolve(text);
      };
      const cancelled = () => done('');
      controller.signal.addEventListener('abort', cancelled, { once: true });
      started = true;
      readPackageText(page, box, getOcr, controller.signal, timings).then(done, error => {
        if (error === deferDrawingOcr) {
          controller.signal.removeEventListener('abort', cancelled);
          reject(error);
          return;
        }
        if (!controller.signal.aborted) problem?.('read');
        done('');
      });
    });
  }
  try {
    return await classifyPackageReadings(resolved, { readText, readDiscoveryText, readOcr });
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}

export function readLayoutLabelText(evidence,box) {
  const pdf=readRegion(evidence.items,box);
  const shx=readRegion(evidence.shxItems,box);
  const stable=value=>value.normalize('NFKC').trim().replace(/\s+/g,' ').toUpperCase();
  return pdf && shx && stable(pdf)!==stable(shx) ? '' : pdf || shx;
}
export function readLayoutLabelOcr(page,box,getOcr,signal,timings) {
  return readPackageText(page,box,getOcr,signal,timings);
}

async function readPackageText(page, box, getOcr, signal, timings) {
  const worker = await whileDrawingActive(signal,getOcr);
  signal.throwIfAborted();
  const view = page.getViewport({ scale: 1 });
  const width = view.width * box.width;
  const height = view.height * box.height;
  const scale = Math.min(360 / 72, Math.sqrt(maxOcrPixels / (width * height)), 4_800 / Math.max(width, height));
  const canvas = document.createElement('canvas');
  try {
    const render=()=>waitForRender(renderRegionPreview(page, canvas, box, scale * Math.max(width, height)), signal);
    await (timings?timings.measure('pdfRegionRender',render):render());
    await whileDrawingActive(signal, () => worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT, user_defined_dpi: String(Math.max(72, Math.round(scale * 72))) }));
    signal.throwIfAborted();
    const { data } = await whileDrawingActive(signal, () => worker.recognize(canvas));
    signal.throwIfAborted();
    return { text:data.text ?? '', confidence:Number(data.confidence) };
  } finally {
    canvas.width = canvas.height = 0;
  }
}

export async function extractPage(page, evidence, template, rules, getOcr, signal, {textFirst = false, seed, priority = [], renderScope} = {}) {
  const { boxes, historyOrder } = template;
  const { items, shxItems } = evidence;
  const values = seed ? {...seed.values} : {};
  const pendingOcr = [];
  const waiting = seed ? new Set(seed.pendingOcr) : null;
  const order = new Map(priority.map((id,index)=>[id,index]));
  const mapped = extractionFields(template).filter(({id})=>!waiting || waiting.has(id));
  if (waiting) mapped.sort((a,b)=>(order.get(a.id) ?? Infinity)-(order.get(b.id) ?? Infinity));
  for (const { id, format, readMode } of mapped) {
    signal?.throwIfAborted();
    if (!boxes[id] || (seed && !seed.pendingOcr.includes(id))) continue;
    const native = seed ? '' : readMode === 'ocr' ? '' : cleanValue(readRegion(items, boxes[id]), id);
    const shx = seed ? '' : ['ocr', 'text'].includes(readMode) ? '' : cleanValue(readRegion(shxItems, boxes[id]), id);
    const backup = seed?.values[id]?.ocrFallback || native || shx;
    // Embedded PDF text remains the preferred evidence. Never select an SHX
    // annotation because it happens to satisfy the drawing checks.
    const readingConflict=competingEmbeddedReadings(native,shx);
    if(readingConflict) {
      values[id]={value:native,source:'PDF text',review:true,readingConflict};
      continue;
    }
    const readable=value=>/[\p{L}\p{N}]/u.test(value)&&!value.includes('\ufffd');
    if (readable(native) || readable(shx)) {
      const preferNative=readable(native),value=preferNative?native:shx;
      values[id]={value,source:preferNative?'PDF text':'SHX comment',...(validValue(value,id)?{}:{review:true})};
      continue;
    }
    const accepts = value => validValue(value,id);
    if (readMode === 'text') {
      values[id] = { value: native, source: native ? 'Unverified PDF text' : 'PDF text missing', review: Boolean(native) };
      continue;
    }
    if (textFirst) {
      values[id] = {value:'',source:'Waiting for OCR',...(backup ? {ocrFallback:backup} : {})};
      pendingOcr.push(id);
      continue;
    }
    try {
      const ocr = await readCrop(page, boxes[id], format === 'text' && !labels[id] ? 'title' : id, await whileDrawingActive(signal,getOcr), text => accepts(cleanValue(text, id)), text => cleanValue(text, id), signal, renderScope);
      const value = cleanValue(ocr.text, id);
      values[id] = {
        value: value || backup,
        source: value ? `OCR · ${Math.round(ocr.confidence)}%` : (backup ? 'Unverified text' : 'Missing'),
        review: true, ocrAgreement: ocr.ocrAgreement, readingConflict: ocr.readingConflict,
      };
    } catch (error) {
      if (error === deferDrawingOcr) throw error;
      values[id] = { value: backup, source: 'OCR unavailable', review: true };
    }
  }
  let history = seed?.history ?? null;
  if (boxes.history && (!waiting || (waiting.has('history') && seed.pendingOcr.includes('history')))) {
    const mode = template.fields?.find(field => field.id === 'history')?.readMode;
    const native = mode === 'ocr' ? null : parseRevisionHistory(readRegion(items, boxes.history), historyOrder, true);
    const shx = ['ocr', 'text'].includes(mode) ? null : parseRevisionHistory(readRegion(shxItems, boxes.history), historyOrder, true);
    const historyValue=result=>result?[result.revision,result.previousRevision?('previous '+result.previousRevision):''].filter(Boolean).join(' · '):'';
    if (native || shx) {
      history = { ...(native ?? shx), source: native ? 'PDF text' : 'SHX comment',
        readingConflict:competingEmbeddedReadings(historyValue(native),historyValue(shx)) };
    } else if (mode === 'text') {
      history = { source: 'PDF text missing' };
    } else if (textFirst) {
      pendingOcr.push('history');
      history = {source:'Waiting for OCR'};
    } else {
      try {
        const ocr = await readCrop(page, boxes.history, 'history', await whileDrawingActive(signal,getOcr),
          text => Boolean(parseRevisionHistory(text, historyOrder, true)), text=>historyValue(parseRevisionHistory(text,historyOrder,true)), signal, renderScope);
        const parsed = parseRevisionHistory(ocr.text, historyOrder, true);
        history = parsed ? { ...parsed, source: `OCR · ${Math.round(ocr.confidence)}%`, ocrAgreement: ocr.ocrAgreement, readingConflict:ocr.readingConflict } :
          { source: 'OCR could not read a revision row', readingConflict:ocr.readingConflict };
      } catch (error) {
        if (error === deferDrawingOcr) throw error;
        history = { source: 'OCR unavailable' };
      }
    }
  }
  return { values, history, pendingOcr };
}

const regionReadCache = new WeakMap();
function readRegion(items, box) {
  if(!box)return '';
  let cache=regionReadCache.get(items);
  if(!cache){cache=new Map();regionReadCache.set(items,cache);}
  const key=[box.x,box.y,box.width,box.height].join(',');
  if(cache.has(key))return cache.get(key);
  const matches = items.filter(item => item.x >= box.x && item.x <= box.x + box.width &&
    item.y >= box.y && item.y <= box.y + box.height).sort((first, second) => first.y - second.y);
  const lines = [];
  for (const item of matches) {
    const last = lines.at(-1);
    if (last && Math.abs(last[0].y - item.y) <= Math.max(item.height, last[0].height) * 0.45) {
      last.push(item);
    } else {
      lines.push([item]);
    }
  }
  const value=lines.map(line => line.sort((first, second) => first.x - second.x)
    .map(item => item.text.trim()).join(' ')).join('\n');
  if(cache.size<256)cache.set(key,value);
  return value;
}

function cleanValue(text, field) {
  return text.replace(/\s+/g, ' ').trim().replace(labels[field] ?? /^$/, '').replace(/^[:#]\s*/, '').trim();
}

function validValue(value, field) {
  if (!value || value.includes('\ufffd')) return false;
  if (field === 'title' || field === 'status' || !labels[field]) return /[\p{L}\p{N}]/u.test(value);
  return /^[a-z0-9][a-z0-9._/–-]*(?:\s*[-–/]\s*[a-z0-9._/–-]+)*$/i.test(value);
}

async function readCrop(page, box, field, worker, accepts, normalise = text => text, signal, renderScope) {
  signal?.throwIfAborted();
  const scale = ocrRegionScale(page,box);
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(viewport.width * box.width);
  canvas.height = Math.ceil(viewport.height * box.height);
  const image = document.createElement('canvas');
  try {
    if(renderScope)await renderScope.render(canvas,box,scale,signal);
    else await waitForRender(page.render({
      canvas,
      viewport,
      annotationMode: AnnotationMode.DISABLE,
      transform: [1, 0, 0, 1, -box.x * viewport.width, -box.y * viewport.height],
    }), signal);
    const block = ['title', 'history'].includes(field);
    const primaryMode = block ? PSM.SINGLE_BLOCK : PSM.SINGLE_LINE;
    const alternateMode = block ? PSM.SPARSE_TEXT : ['sheetSize', 'revision'].includes(field) ? PSM.SINGLE_WORD : PSM.RAW_LINE;
    const dpi = String(Math.max(72, Math.round(scale * 72)));
    const margin = 16;
    async function recognise(angle, contrast, mode) {
      signal?.throwIfAborted();
      await whileDrawingActive(signal, () => worker.setParameters({ tessedit_pageseg_mode: mode, user_defined_dpi: dpi }));
      signal?.throwIfAborted();
      const prepare=()=>{
      const rotated = Math.abs(angle) === 90;
      image.width = (rotated ? canvas.height : canvas.width) + margin * 2;
      image.height = (rotated ? canvas.width : canvas.height) + margin * 2;
      const context = image.getContext('2d', { alpha: false });
      context.fillStyle = 'white';
      context.fillRect(0, 0, image.width, image.height);
      context.translate(image.width / 2, image.height / 2);
      context.rotate(angle * Math.PI / 180);
      if (contrast) context.filter = 'grayscale(1) contrast(1.8)';
      context.drawImage(canvas, -canvas.width / 2, -canvas.height / 2);
      };
      if(renderScope)await renderScope.measure('ocrImagePreparation',prepare);else prepare();
      const { data } = await whileDrawingActive(signal, () => worker.recognize(image));
      return { text: data.text ?? '', confidence: Math.max(0, Math.min(100, Number(data.confidence) || 0)) };
    }
    const initial = await recognise(0, false, primaryMode);
    if (initial.confidence >= 90 && accepts(initial.text)) return initial;
    const attempts = [initial, await recognise(0, true, alternateMode)];
    const firstTwo = selectOcrReading(attempts, normalise);
    if (firstTwo.ocrAgreement?.matching === 2 && firstTwo.confidence >= 80 && accepts(firstTwo.text)) return firstTwo;
    if (canvas.height > canvas.width * 1.35) {
      for (const angle of [90, -90]) attempts.push(await recognise(angle, true, primaryMode));
    } else {
      attempts.push(await recognise(0, true, primaryMode));
      const best = selectOcrReading(attempts, normalise);
      if (!accepts(best.text)) attempts.push(await recognise(180, true, primaryMode));
    }
    return selectOcrReading(attempts, normalise);
  } finally {
    canvas.width = canvas.height = image.width = image.height = 0;
  }
}
