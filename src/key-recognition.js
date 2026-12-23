import { graphicRegionScale } from './sheet-region-renderer.js';
import { renderRegionPreview, waitForRender } from './extraction.js';

const edge = 96;
const imageCache = new Map();

function imageMask(image) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = edge;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.fillStyle = 'white';
  context.fillRect(0, 0, edge, edge);
  context.drawImage(image, 0, 0, edge, edge);
  const data = context.getImageData(0, 0, edge, edge).data;
  return Uint8Array.from({ length: edge * edge }, (_, index) =>
    data[index * 4] + data[index * 4 + 1] + data[index * 4 + 2] < 450 ? 1 : 0);
}

async function referenceMask(url) {
  if (!imageCache.has(url)) {
    if (imageCache.size >= 100) imageCache.delete(imageCache.keys().next().value);
    const image = new Image();
    image.src = url;
    imageCache.set(url, image.decode().then(() => imageMask(image)));
  }
  return imageCache.get(url);
}

function coverage(sheet, reference, quarterTurn) {
  let target = 0, aligned = 0, exact = 0, actual = 0;
  for (let y = 0; y < edge; y++) {
    for (let x = 0; x < edge; x++) {
      actual += sheet[y * edge + x];
      const rotated = quarterTurn === 1 ? (edge - 1 - x) * edge + y :
        quarterTurn === 2 ? (edge - 1 - y) * edge + edge - 1 - x :
        quarterTurn === 3 ? x * edge + edge - 1 - y : y * edge + x;
      if (!reference[rotated]) continue;
      target++;
      exact += sheet[y * edge + x];
      const nearby = (dx, dy) => x + dx >= 0 && x + dx < edge && y + dy >= 0 && y + dy < edge &&
        sheet[(y + dy) * edge + x + dx];
      if (nearby(0, 0) || nearby(-1, 0) || nearby(1, 0) || nearby(0, -1) || nearby(0, 1)) aligned++;
    }
  }
  if (target < 12) return 0;
  const plausibleInk = Math.min(1, Math.max(300, target * 12) / Math.max(1, actual));
  return (.86 * aligned / target + .14 * exact / Math.max(1, actual)) * plausibleInk;
}

export async function recognisePresence(page, box, reference, allowRotation = false, signal, renderScope) {
  const canvas = document.createElement('canvas');
  try {
    if(renderScope)await renderScope.render(canvas,box,graphicRegionScale(page,box),signal,'graphic');
    else await waitForRender(renderRegionPreview(page, canvas, box, 320), signal);
    const measure=(label,work)=>renderScope?renderScope.measure(label,work):work();
    const image=await measure('graphicMask',()=>imageMask(canvas));
    if (image.reduce((sum, pixel) => sum + pixel, 0) < 12) return { status: 'missing' };
    if (!reference) return { status: 'uncertain' };
    const target = await referenceMask(reference);
    const score = await measure('graphicMatch',()=>Math.round(100 * Math.max(...(allowRotation ? [0, 1, 2, 3] : [0])
      .map(turn => coverage(image, target, turn)))));
    return { status: score >= 75 ? 'present' : 'uncertain', score };
  } catch {
    return { status: 'uncertain' };
  } finally {
    canvas.width = canvas.height = 0;
  }
}
