import { AnnotationMode, getDocument, GlobalWorkerOptions, PDFWorker, Util } from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { createWorker, OEM, PSM } from 'tesseract.js';

const standalone = document.getElementById('standalone-assets');
GlobalWorkerOptions.workerSrc = pdfWorker;
let embeddedWorkers;
let standalonePdfWorker;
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
const assets = new URL(`${import.meta.env.BASE_URL}engines/`, document.baseURI);
const ocrAssets = new URL('ocr/', assets);
const maxOcrPixels = 8_000_000;

export const fields = [
  { id: 'number', label: 'Drawing number' },
  { id: 'title', label: 'Drawing title' },
  { id: 'revision', label: 'Revision' },
  { id: 'status', label: 'Status / suitability' },
];

const labels = {
  number: /^(?:(?:drawing|document|sheet)\s+(?:no\.?|number)|dwg\.?\s+no\.?)(?=\s|[:#]|$)\s*[:#]?\s*/i,
  title: /^(?:(?:drawing|document|sheet)\s+title|title)(?=[:#]|$|\s+[:#])\s*[:#]?\s*/i,
  revision: /^(?:revision|rev\.?)(?=\s|[:#]|$)\s*[:#]?\s*/i,
  status: /^(?:status\s*\/\s*suitability|suitability|status)(?=\s|[:#]|$)\s*[:#]?\s*/i,
};

export async function openPdf(file) {
  const data = await file.arrayBuffer();
  const pdfAssets = standalone ? new URL('https://pdf-assets.invalid/') : new URL('pdf/', assets);
  if (standalone && !standalonePdfWorker) {
    const port = new Worker(embeddedWorker('pdfWorker'));
    standalonePdfWorker = new PDFWorker({ port });
  }
  const task = getDocument({
    data,
    worker: standalonePdfWorker,
    cMapUrl: new URL('cmaps/', pdfAssets).href,
    cMapPacked: true,
    standardFontDataUrl: new URL('standard_fonts/', pdfAssets).href,
    iccUrl: new URL('iccs/', pdfAssets).href,
    wasmUrl: new URL('wasm/', pdfAssets).href,
    useWorkerFetch: standalone ? true : undefined,
    useSystemFonts: standalone ? false : undefined,
    enableXfa: false,
  });
  try {
    return await task.promise;
  } catch (error) {
    await task.destroy();
    throw error;
  }
}

export function renderPreview(page, canvas, pixels) {
  const view = page.getViewport({ scale: 1 });
  const scale = pixels / Math.max(view.width, view.height);
  const viewport = page.getViewport({ scale });
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  return page.render({ canvas, viewport, annotationMode: AnnotationMode.DISABLE });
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

export async function extractPage(page, boxes, getOcr) {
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

  const results = {};
  for (const { id } of fields) {
    const box = boxes[id];
    if (!box) {
      results[id] = { value: '', source: 'Not mapped', review: false };
      continue;
    }
    const native = cleanValue(readRegion(items, box), id);
    if (validValue(native, id)) {
      results[id] = { value: native, source: 'PDF text', review: false };
      continue;
    }
    const shx = cleanValue(readRegion(shxItems, box), id);
    if (validValue(shx, id)) {
      results[id] = { value: shx, source: 'SHX comment', review: false };
      continue;
    }
    try {
      const ocr = await readCrop(page, box, id, await getOcr());
      const value = cleanValue(ocr.text, id);
      results[id] = {
        value: value || native || shx,
        source: value ? `OCR · ${Math.round(ocr.confidence)}%` : (native || shx ? 'Unverified text' : 'Missing'),
        review: true,
      };
    } catch {
      results[id] = { value: native || shx, source: 'OCR unavailable', review: true };
    }
  }
  return results;
}

function readRegion(items, box) {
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
  return lines.map(line => line.sort((first, second) => first.x - second.x)
    .map(item => item.text.trim()).join(' ')).join(' ');
}

function cleanValue(text, field) {
  return text.replace(/\s+/g, ' ').trim().replace(labels[field], '').replace(/^[:#]\s*/, '').trim();
}

function validValue(value, field) {
  if (!value || value.includes('\ufffd')) return false;
  if (field === 'title' || field === 'status') return /[\p{L}\p{N}]/u.test(value);
  return /^[a-z0-9][a-z0-9._/–-]*(?:\s*[-–/]\s*[a-z0-9._/–-]+)*$/i.test(value);
}

async function readCrop(page, box, field, worker) {
  const base = page.getViewport({ scale: 1 });
  const regionWidth = base.width * box.width;
  const regionHeight = base.height * box.height;
  const scale = Math.min(360 / 72, Math.sqrt(maxOcrPixels / (regionWidth * regionHeight)),
    12_000 / Math.max(regionWidth, regionHeight));
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(viewport.width * box.width);
  canvas.height = Math.ceil(viewport.height * box.height);
  const image = document.createElement('canvas');
  try {
    await page.render({
      canvas,
      viewport,
      annotationMode: AnnotationMode.DISABLE,
      transform: [1, 0, 0, 1, -box.x * viewport.width, -box.y * viewport.height],
    }).promise;
    await worker.setParameters({
      tessedit_pageseg_mode: field === 'title' ? PSM.SINGLE_BLOCK : PSM.SINGLE_LINE,
      user_defined_dpi: String(Math.max(72, Math.round(scale * 72))),
    });
    const margin = 12;
    image.width = canvas.width + margin * 2;
    image.height = canvas.height + margin * 2;
    const context = image.getContext('2d', { alpha: false });
    context.fillStyle = 'white';
    context.fillRect(0, 0, image.width, image.height);
    context.drawImage(canvas, margin, margin);
    const { data } = await worker.recognize(image);
    return data;
  } finally {
    canvas.width = canvas.height = image.width = image.height = 0;
  }
}
