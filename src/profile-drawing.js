export function readProfileDrawing(value) {
  if (value == null) return null;
  if (typeof value?.name !== 'string' || !/\.pdf$/i.test(value.name) ||
      typeof value.data !== 'string' || !Number.isSafeInteger(value.page) || value.page < 1) {
    throw new Error('The profile contains an invalid setup PDF attachment.');
  }
  try {
    const bytes = Uint8Array.fromBase64 ? Uint8Array.fromBase64(value.data) : Uint8Array.from(atob(value.data), char => char.charCodeAt(0));
    const file = new File([bytes], value.name, { type: 'application/pdf' });
    return { file, data: value.data, page: value.page };
  } catch {
    throw new Error('The profile contains an invalid setup PDF attachment.');
  }
}

export function serialiseProfileDrawing(document, page) {
  return document ? { name: document.file.name, data: document.data, page } : undefined;
}

export function encodeSetupDrawing(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',', 2)[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
