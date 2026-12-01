import { copyFile, cp, mkdir, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const installed = resolve(root, 'node_modules');
const destination = resolve(root, 'public/engines');

await rm(destination, { recursive: true, force: true });
for (const directory of ['pdf', 'ocr/core', 'ocr/lang', 'notices']) {
  await mkdir(resolve(destination, directory), { recursive: true });
}

for (const directory of ['cmaps', 'iccs', 'standard_fonts', 'wasm']) {
  await cp(resolve(installed, 'pdfjs-dist', directory), resolve(destination, 'pdf', directory), { recursive: true });
}

await copyFile(resolve(installed, 'tesseract.js/dist/worker.min.js'), resolve(destination, 'ocr/worker.min.js'));
await copyFile(
  resolve(installed, '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz'),
  resolve(destination, 'ocr/lang/eng.traineddata.gz'),
);

for (const variant of ['lstm', 'simd-lstm', 'relaxedsimd-lstm']) {
  for (const extension of ['wasm.js', 'wasm']) {
    const file = `tesseract-core-${variant}.${extension}`;
    await copyFile(resolve(installed, 'tesseract.js-core', file), resolve(destination, 'ocr/core', file));
  }
}

const notices = {
  'pdfjs-dist': 'LICENSE',
  'exceljs': 'LICENSE',
  'tesseract.js': 'LICENSE.md',
  'tesseract.js-core': 'LICENSE',
};
for (const [name, license] of Object.entries(notices)) {
  await copyFile(resolve(installed, name, license), resolve(destination, 'notices', `${name}.txt`));
}
await writeFile(resolve(destination, 'notices/english-model.txt'),
  'English traineddata from @tesseract.js-data/eng (tessdata_best integer model), Apache-2.0.\n' +
  'Source: https://github.com/naptha/tessdata and https://github.com/tesseract-ocr/tessdata_best\n' +
  'See tesseract.js.txt for the Apache 2.0 licence text.\n');
