import { renderRegionPreview } from './extraction.js';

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

function hatchScore(sheet, outline, reference) {
  let intersection = 0, actual = 0, target = 0, outlinePixels = 0, aligned = 0;
  for (let index = 0; index < outline.length; index++) {
    if (outline[index]) {
      outlinePixels++;
      aligned += sheet[index];
      continue;
    }
    actual += sheet[index];
    target += reference[index];
    if (sheet[index] && reference[index]) intersection++;
  }
  if (target < 20 || actual < 12 || outlinePixels < 12) return 0;
  const outlineCoverage = aligned / outlinePixels;
  return outlineCoverage >= .6 ? 2 * intersection / (actual + target) : 0;
}

export async function recogniseKeyPlan(page, template) {
  const outline = template.keyOutline;
  if (!outline?.reference || !template.keyPlans?.some(plan => plan.reference)) return null;
  const canvas = document.createElement('canvas');
  const scores = [];
  const areas = new Map();
  try {
    const blank = await referenceMask(outline.reference);
    for (const plan of template.keyPlans) {
      if (!plan.reference) continue;
      const box = template.boxes[plan.id];
      const key = JSON.stringify(box);
      if (!areas.has(key)) {
        await renderRegionPreview(page, canvas, box, 250).promise;
        areas.set(key, imageMask(canvas));
      }
      const reference = await referenceMask(plan.reference);
      scores.push({ id: plan.id, score: hatchScore(areas.get(key), blank, reference) });
    }
  } catch {
    return { status: 'unavailable' };
  } finally {
    canvas.width = canvas.height = 0;
  }
  scores.sort((a, b) => b.score - a.score);
  const top = scores[0];
  if (!top || top.score < .78 || top.score - (scores[1]?.score ?? 0) < .12) return { status: 'uncertain' };
  return { status: 'suggested', typeId: top.id, score: Math.round(top.score * 100) };
}
