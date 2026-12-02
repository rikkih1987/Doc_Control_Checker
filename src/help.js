const guidance = {
  'step-template': 'Pick a saved project profile or configure its templates, checks and key plans.',
  'step-files': 'Load individual PDFs or pick a folder. Subfolders are included.',
  'step-review': 'See extracted fields, source locations and the reasons checks were flagged.',
  'saved-profiles': 'Apply a locally saved set of templates and project rules.',
  'save-profile': 'Save this profile in the current browser. Export a JSON copy to share it.',
  'new-profile': 'Start with a blank profile and the standard checks.',
  'pdf-folder': 'Select a folder to load its PDFs, including PDFs in subfolders.',
  'template-name': 'Give this drawing layout a recognisable name.',
  'set-title-block': 'Draw around the whole title block. This area is used for fitting and title-block text searches.',
  'add-match': 'Add a phrase that identifies this layout. Required phrases must match on the same page when text is available.',
  'map-key-outline': 'Draw around a key plan with the building outline and no hatch.',
  'capture-key-outline': 'Save the current crop as the unhatched baseline. Use consistent framing for each variant.',
  'add-key-plan': 'Create a named hatch pattern. Treat a combined hatch, such as East + West, as its own type.',
  'quick-review': 'Cycle through outstanding checks. Each check opens its sheet and zooms to mapped evidence.',
  'fit-title-block': 'Fit the mapped title block inside the viewer.',
  'save-session': 'Save the drawing register, review decisions and templates as a local JSON file.',
  'previous-register': 'Compare the current values with a previously issued CSV or Excel register.',
  'previous-pdfs': 'Load PDFs from the previous issue to compare the two title blocks.',
  'zoom-in': 'Magnify the sheet. Scroll over the PDF to zoom around the pointer.',
  'zoom-out': 'Reduce magnification. Scroll over the PDF to zoom around the pointer.',
  'pan-mode': 'Drag to move the sheet. You can also hold the mouse wheel down and drag.',
  'matching-text': 'Identify the template per page. Search the whole page, title block or a drawn area.',
  'key-plan-types': 'Capture an empty outline and a separate reference for each hatch pattern.',

  filenameMasks: 'Check the whole filename stem. Use # for digits, @ for letters and ? for either. A trailing * accepts any suffix.',
  filename: 'Cross-check drawing numbers and revisions against the filename on single-sheet PDFs.',
  masks: 'Check the extracted drawing number using masks such as RX-HDR-@@-##-DR-S-####.',
  statuses: 'Enter the allowed suitability codes, separated by commas.',
  revisions: 'Enter the allowed revision codes, separated by commas.',
};

function describe(control, label) {
  const explicit = control.dataset.help ?? guidance[control.id] ?? guidance[control.name];
  if (explicit) return explicit;
  if (control.matches('.check-link')) return 'Open this check, jump to its evidence and record a decision.';
  if (control.matches('.capture-select')) return 'Select this capture field and draw or replace its area on the PDF.';
  if (/^Approve$/.test(label)) return 'Record approval. A blocking exception needs a reason.';
  if (/^Reject$/.test(label)) return 'Record rejection and keep this check blocking until resolved.';
  if (control.type === 'file') return `Choose a local file for ${label.toLowerCase()}. The tool runs in the browser.`;
  if (control.type === 'checkbox') return `Toggle ${label.toLowerCase()} in this view.`;
  if (control.matches('select')) return `Choose an option for ${label.toLowerCase()}.`;
  if (control.matches('input, textarea')) return `Enter ${label.toLowerCase()} for the current setting.`;
  return `Use this control to ${label.toLowerCase()}.`;
}

export function installHelp() {
  const tip = document.getElementById('help-tip');
  const handled = new WeakSet();
  let active, timer;
  function hide() {
    if (tip.matches(':popover-open')) tip.hidePopover();
    tip.hidden = true;
    active?.removeAttribute('aria-describedby');
    active = undefined;
  }
  function attach() {
    for (const control of document.querySelectorAll('main button, main select, main input, main textarea, main summary[id]')) {
      if (handled.has(control) || control.matches('.help-icon')) continue;
      handled.add(control);
      const wrapper = control.closest('label');
      const label = (control.getAttribute('aria-label') || wrapper?.textContent.trim() ||
        (control.matches('button, summary') ? control.textContent : control.name || control.id || 'this setting')).trim();
      if (!label) continue;
      const icon = document.createElement('button');
      icon.type = 'button';
      icon.textContent = '?';
      icon.className = 'help-icon';
      icon.setAttribute('aria-label', `Help for ${label}`);
      const show = () => {
        hide();
        active = icon;
        tip.textContent = describe(control, label);
        tip.hidden = false;
        tip.showPopover();
        icon.setAttribute('aria-describedby', 'help-tip');
        const bounds = icon.getBoundingClientRect();
        tip.style.left = Math.max(8, Math.min(bounds.left, window.innerWidth - tip.offsetWidth - 8)) + 'px';
        const bottom = bounds.bottom + 5;
        tip.style.top = (bottom + tip.offsetHeight < window.innerHeight ? bottom : bounds.top - tip.offsetHeight - 5) + 'px';
      };
      icon.addEventListener('mouseenter', show);
      icon.addEventListener('mouseleave', () => { if (document.activeElement !== icon) hide(); });
      icon.addEventListener('focus', show);
      icon.addEventListener('blur', hide);
      icon.addEventListener('click', event => { event.preventDefault(); event.stopPropagation(); show(); });
      if (control.matches('summary')) control.append(icon);
      else (wrapper || control).after(icon);
    }
  }
  new MutationObserver(() => {
    if (!timer) timer = requestAnimationFrame(() => { timer = 0; if (active && !active.isConnected) hide(); attach(); });
  }).observe(document.querySelector('main'), { childList: true, subtree: true });
  window.addEventListener('scroll', hide, true);
  window.addEventListener('resize', hide);
  document.addEventListener('keydown', event => { if (event.key === 'Escape') hide(); });
  attach();
}
