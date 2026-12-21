import { validPackageBox } from './drawing-packages.js';

function node(tag, text) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  return element;
}

export function openPackageAreaDialog({ layout, packageName, initial, loadPreview, save, purpose = 'package' }) {
  const recognition=purpose==='recognition';
  const dlg = node('dialog');
  dlg.className = 'package-area-dialog';
  dlg.setAttribute('aria-labelledby', 'package-area-title');
  const title = node('h2', recognition ? 'Map layout recognition area' : 'Map package area');
  title.id = 'package-area-title';
  const intro = node('p', recognition ? `${layout}. Draw tightly around the distinctive label, excluding headings and adjoining fields. This area is read before choosing the layout.` : `${packageName || 'Drawing package'} · ${layout}. Draw around the text to match. This area is only used to group drawings on this layout.`);
  const tools = node('div'); tools.className = 'actions';
  const zoom = node('select'); zoom.setAttribute('aria-label', recognition ? 'Recognition preview zoom' : 'Package preview zoom');
  for (const level of [100, 150, 200, 300, 400]) zoom.add(new Option(`${level}%`, level));
  const pan = node('input'); pan.type = 'checkbox';
  const panLabel = node('label', 'Pan / scroll '); panLabel.append(pan);
  const frame = node('div'); frame.className = 'package-area-frame';
  const sheet = node('div'); sheet.className = 'package-area-sheet';
  const canvas = node('canvas'); canvas.setAttribute('aria-label', 'Setup PDF preview');
  const rect = node('div'); rect.className = 'package-area-rect'; rect.hidden = true;
  sheet.append(canvas, rect); frame.append(sheet);
  const coordinates = node('div'); coordinates.className = 'package-area-coordinates';
  const inputs = new Map();
  for (const [key, label] of [['x','Left'],['y','Top'],['width','Width'],['height','Height']]) {
    const input = node('input'); input.type = 'number'; input.min = '0'; input.max = '100'; input.step = '0.01';
    const wrapper = node('label', `${label} (%)`); wrapper.append(input); coordinates.append(wrapper);
    inputs.set(key, input);
  }
  const status = node('p', 'Rendering the setup PDF…');
  status.className = 'hint'; status.setAttribute('role', 'status');
  const footer = node('div'); footer.className = 'actions';
  const cancel = node('button', 'Cancel'); cancel.type = 'button';
  const commit = node('button', recognition ? 'Save recognition area' : 'Save package area'); commit.type = 'button'; commit.disabled = true; commit.className = 'primary';
  footer.append(cancel, commit);
  tools.append(node('span', 'Zoom'), zoom, panLabel);
  dlg.append(title, intro, tools, frame, coordinates, status, footer);
  document.body.append(dlg);
  let box = initial, drag, ready = false, alive = true;
  const controller = new AbortController();
  let paint;
  function showBox(updateInputs = true) {
    rect.hidden = !ready || !validPackageBox(box);
    if (!rect.hidden) for (const [property, value] of Object.entries({ left:box.x, top:box.y, width:box.width, height:box.height })) rect.style[property] = `${value * 100}%`;
    if (updateInputs) for (const [key, input] of inputs) input.value = box ? (box[key] * 100).toFixed(2) : '';
    commit.disabled = !ready || !validPackageBox(box);
  }
  for (const input of inputs.values()) input.addEventListener('input', () => {
    box = Object.fromEntries([...inputs].map(([key, field]) => [key, field.value === '' ? NaN : field.valueAsNumber / 100]));
    showBox(false);
  });
  zoom.addEventListener('change', () => { sheet.style.width = `${zoom.value}%`; });
  pan.addEventListener('change', () => sheet.classList.toggle('mapping', !pan.checked && ready));
  function position(event) {
    const bounds = sheet.getBoundingClientRect();
    const clamp = value => Math.max(0, Math.min(1, value));
    return { x: clamp((event.clientX - bounds.left) / bounds.width), y: clamp((event.clientY - bounds.top) / bounds.height) };
  }
  sheet.addEventListener('pointerdown', event => {
    if (!ready || pan.checked || event.button !== 0 || !event.isPrimary) return;
    drag = { start:position(event), pointerId:event.pointerId, previous:box };
    sheet.setPointerCapture(event.pointerId);
    event.preventDefault();
  });
  function move(event) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const end = position(event), start = drag.start;
    box = { x:Math.min(start.x,end.x), y:Math.min(start.y,end.y), width:Math.abs(end.x-start.x), height:Math.abs(end.y-start.y) };
    showBox();
  }
  sheet.addEventListener('pointermove', move);
  sheet.addEventListener('pointerup', event => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    move(event);
    if (!validPackageBox(box)) box = drag.previous;
    drag = undefined;
    showBox();
  });
  sheet.addEventListener('pointercancel', () => { if (drag) box = drag.previous; drag = undefined; showBox(); });
  cancel.addEventListener('click', () => dlg.close());
  commit.addEventListener('click', () => {
    try { if (validPackageBox(box) && save(box) !== false) dlg.close(); }
    catch (error) { status.textContent = error.message; }
  });
  dlg.addEventListener('close', () => {
    alive = false;
    controller.abort();
    paint?.cancel();
    dlg.remove();
  }, { once:true });
  dlg.showModal();
  showBox();
  void (async () => {
    try {
      paint = await loadPreview(canvas, controller.signal);
      if (!alive) { paint?.cancel(); return; }
      await paint.promise;
      if (alive) {
        ready = true;
        sheet.classList.toggle('mapping', !pan.checked);
        showBox();
        status.textContent = 'Drag a box, or enter its four percentages. Use Zoom and Pan / scroll to find small text.';
      }
    } catch { if (alive) status.textContent = 'The setup PDF could not be previewed. Close and check the setup drawing.'; }
  })();
}
