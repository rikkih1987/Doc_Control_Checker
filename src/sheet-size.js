import { checkedAgreement, checkedReadingConflict } from './ocr-evidence.js';
import { parseManualOcrVerification } from './ocr-review.js';
export const paperSizes = {
  A0: [1189, 841], A1: [841, 594], A2: [594, 420], A3: [420, 297],
  A4: [297, 210], A5: [210, 148], A6: [148, 105],
};
export const sheetSizeField = { id: 'sheetSize', label: 'Printed sheet size', colour: '#916118' };
const mmPerPoint = 25.4 / 72;

export function parsePaperSize(text) {
  const match = String(text).trim().toUpperCase().match(
    /^(?:SHEET\s*SIZE\s*[:\-]?\s*)?A\s*([0-6O])(?:\s+(?:LANDSCAPE|PORTRAIT))?$/,
  );
  return match ? 'A' + (match[1] === 'O' ? '0' : match[1]) : '';
}

export function pdfPaperSize(size) {
  if (!size) return '';
  const [long, short] = [size.width * mmPerPoint, size.height * mmPerPoint].sort((a, b) => b - a);
  return Object.entries(paperSizes).find(([, [width, height]]) =>
    Math.abs(width - long) <= 3 && Math.abs(height - short) <= 3)?.[0] ?? '';
}

export function pdfSizeLabel(size) {
  if (!size) return '';
  const dimensions = `${Math.round(size.width * mmPerPoint)} × ${Math.round(size.height * mmPerPoint)} mm`;
  const format = pdfPaperSize(size);
  return format ? `${format} · ${dimensions}` : dimensions;
}

export function sizeCheck({ pdf, printed, box } = {}) {
  if (!pdf) return '';
  if (!printed && box) return 'Printed sheet size could not be read in the mapped area.';
  if (printed && printed.code !== pdfPaperSize(pdf)) {
    return `Printed sheet size ${printed.code} differs from the PDF page size (${pdfSizeLabel(pdf)}).`;
  }
  return '';
}

export function parseSheetSizeEvidence(value) {
  const { pdf, printed, box } = value ?? {};
  if (![pdf?.width, pdf?.height].every(axis => Number.isFinite(axis) && axis > 0)) return undefined;
  const region = box && [box.x, box.y, box.width, box.height].every(axis => Number.isFinite(axis) && axis >= 0) &&
    box.width > 0 && box.height > 0 && box.x + box.width <= 1.000001 && box.y + box.height <= 1.000001;
  return {
    pdf: { width: pdf.width, height: pdf.height },
    ...(region ? { box: { x: box.x, y: box.y, width: box.width, height: box.height } } : {}),
    ...(Object.hasOwn(paperSizes, printed?.code) && ['PDF text', 'SHX comment', 'OCR', 'Manually verified'].includes(printed?.source) ? {
      printed: { code: printed.code, source: printed.source, confidence: Math.max(0, Math.min(100, Number(printed.confidence) || 0)),
        ocrAgreement: checkedAgreement(printed.ocrAgreement),
        ...(checkedReadingConflict(printed.readingConflict)?{readingConflict:checkedReadingConflict(printed.readingConflict)}:{}),
        ...(parseManualOcrVerification(printed.manualVerification)?{manualVerification:parseManualOcrVerification(printed.manualVerification)}:{}) },
    } : {}),
  };
}
