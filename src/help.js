const guidance = new Map(Object.entries({
  'launch-shared': 'Open the dedicated project folder and load the newest published project setup.',
  'launch-standards': 'Create or edit reusable standards profiles independently of projects.',
  'manage-standards': 'Copy, import or edit standards, or explicitly apply a version to an empty project drawing set.',
  'publish-project-profile': 'Publish a version of these rules and layouts to the shared project folder. Reference workbooks stay in their original location.',
  'link-review-project': 'Connect this shared review to a published project setup, or publish its current setup in a new folder. Existing drawing evidence, decisions and assignments remain unchanged.',
  'start-new-submission': 'Enter the required milestone / submission ref and optional package and purpose, then load the newest published setup for a fresh drawing set.',
  'check-project-version': 'Check the shared folder without silently changing this drawing set’s pinned profile.',
  'complete-submission': 'Verify the reviewed drawing set and record QA completion in the Issue Register. This does not issue the drawings.',
  'open-issue-register': 'Find the latest completed revision by drawing, or browse completed submission history and final reports.',
  'step-compare': 'Compare with the mapped reference register or a completed previous submission. Only the configured Required reference comparison can block completion.',
  'step-verification': 'Configure drawing checks, drawing packages and reference-register mappings.',
  'step-template': 'Choose a saved project or configure its layout mappings, team and standards.',
  'step-files': 'Open Manage drawings to load individual PDFs or pick a folder.',
  'step-review': 'Check drawings against project rules. Tick status filters to show any of them, expand a drawing for evidence and use the footer to check submission readiness.',
  'save-profile': 'Update the active project file, including the pinned standards, layout mappings and each layout’s setup PDF. If file access is unavailable, choose the save location again.',
  'setup-pdf': 'Choose a representative drawing for mapping. It stays outside the drawing set.',
  'import-profile': 'Open a project JSON (including earlier project profile exports).',
  'saved-templates': 'More layout options: choose a blank or size example, or reopen a saved layout. Select a layout card for normal editing.',
  'set-default-layout': 'Set one default per compatible PDF size. Specialist identifiers are tested first. An unreadable, ambiguous, or unidentified specialist means manual assignment, not fallback.',
  'save-template': 'Save these capture areas to the current profile draft.',
  'export-template': 'Save this layout as a JSON file that others can import.',
  'use-sheet-size': 'Match this layout only to sheets of the previewed size.',
  'map-sheet-size': 'Draw a box around the printed size, such as A0 or A1.',
  'test-template': 'Read this setup page using the current layout and show the values and sources.',
  'set-title-block': 'Draw around the entire title block. This area is used for fitting and scoped text searches.',
  'add-capture-field': 'Choose a standard field or add a custom one, then map where it appears on the sheet.',
  'matching-text': 'Use phrases to select a layout, verify a sheet, or do both.',
  'add-check': 'Build a rule for a standard field or a custom field from the profile’s layouts.',
  'add-match': 'Add a phrase that identifies the layout. Required phrases must match when the page has readable text.',
  'next-files': 'Continue to Add PDFs with these settings.',
  'apply-project-rules': 'Apply draft checks and package changes. The button greys out once applied. Save the project separately to keep the changes. To share rules across projects use Manage profiles.',
  'open-drawing-manager': 'Add more PDFs, search and filter the drawing set, or organise PDFs into optional packages.',
  files: 'Choose or drop PDFs here. Each page becomes a separate register row.',
  'pdf-folder': 'Use the standard folder picker. Choose the folder that directly contains the drawing PDFs.',
  'pick-folder': 'Use the standard folder picker. On a network drive, choose a folder that directly contains the drawing PDFs.',
  'scan-folder-in-app': 'Choose the original folder and remember access on this device. Use Pick folder instead if access is unavailable.',
  scan: 'Read mapped fields from your PDFs, with OCR when needed, and apply the profile rules.',
  'quick-review': 'Go through outstanding checks one at a time, with the source sheet open.',
  'previous-register': 'Compare drawing values with a previous CSV or Excel register.',
  'previous-pdfs': 'Load a previous PDF issue to compare the title blocks side by side.',
  'bulk-extract': 'Apply the chosen title block layout to the selected sheets and read their fields again.',
  'bulk-confirm': 'Mark selected drawings reviewed if their PDFs are connected and no issues are open.',
  'export-excel': 'Export the register, exceptions and review decisions to an Excel workbook.',
  'export-csv': 'Export the register as a CSV file.',
  'fit-sheet': 'Fit the entire sheet in the viewer.',
  'fit-title-block': 'Zoom to the mapped title block.',
  'zoom-in': 'Magnify the sheet. You can also scroll over the PDF to zoom at the pointer.',
  'zoom-out': 'Reduce magnification. You can also scroll over the PDF to zoom at the pointer.',
  'pan-mode': 'Drag to move around the sheet. Holding the mouse wheel and dragging also works.',
  'open-review-recovery': 'Optional local backup and restore. Shared review and submission completion do not require a backup.',
  'save-session': 'Download a local backup of the register, layouts and decisions. This is not the live shared review. Keep the original PDFs to reconnect the evidence.',
  'open-session': 'Open a saved review backup as a local copy.',
}));

function helpFor(target) {
  const control = target.matches('.file-button, .drop-zone') ? target.querySelector('input') : target;
  const text = control?.dataset.help || guidance.get(control?.id);
  if (text) return text;
  if (target.matches('.check-link')) return 'Open this check and inspect its evidence before recording a decision.';
  if (target.matches('.capture-select')) return 'Select this field and draw or replace its capture area on the PDF.';
  return '';
}

const triggerSelector = 'button, summary, .file-button, .drop-zone';
const showDelay = 350;
const leaveDelay = 160;

export function installHelp() {
  const about = document.getElementById('about-dialog');
  document.getElementById('open-about').addEventListener('click', () => {
    document.getElementById('about-build').textContent = document.getElementById('build-info').textContent;
    if (!about.open) about.showModal();
  });
  document.getElementById('close-about').addEventListener('click', () => about.close());

  const main = document.querySelector('main');
  const tip = document.getElementById('help-tip');
  let active, showTimer, leaveTimer;

  function dismiss() {
    clearTimeout(showTimer);
    clearTimeout(leaveTimer);
    if (!active) return;
    const references = (active.description.getAttribute('aria-describedby') ?? '').split(/\s+/)
      .filter(id => id && id !== tip.id);
    if (references.length) active.description.setAttribute('aria-describedby', references.join(' '));
    else active.description.removeAttribute('aria-describedby');
    active = undefined;
    if (!tip.hidden) tip.hidePopover?.();
    tip.hidden = true;
  }

  function show(target, immediate) {
    clearTimeout(leaveTimer);
    if (active?.target === target && (!immediate || !tip.hidden)) return;
    dismiss();
    const text = target && helpFor(target);
    if (!text) return;
    const description = target.querySelector('input[type=file]') ?? target;
    active = { target, description };
    tip.textContent = text;
    const ids = new Set((description.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean));
    ids.add(tip.id);
    description.setAttribute('aria-describedby', [...ids].join(' '));
    function reveal() {
      if (!target.getClientRects().length) { dismiss(); return; }
      tip.hidden = false;
      tip.showPopover?.();
      const rect = target.getBoundingClientRect();
      const left = Math.max(8, Math.min(rect.left, document.documentElement.clientWidth - tip.offsetWidth - 8));
      const below = rect.bottom + 6;
      const top = below + tip.offsetHeight + 8 <= window.innerHeight ? below : Math.max(8, rect.top - tip.offsetHeight - 6);
      tip.style.left = left + 'px';
      tip.style.top = top + 'px';
    }
    if (immediate) reveal();
    else showTimer = setTimeout(reveal, showDelay);
  }

  main.addEventListener('pointerover', event => {
    if (event.pointerType === 'touch') return;
    const target = event.target.closest(triggerSelector);
    if (target && !target.contains(event.relatedTarget)) show(target, false);
  });
  main.addEventListener('pointerout', event => {
    const target = active?.target;
    if (!target?.contains(event.target) || target.contains(event.relatedTarget) ||
        target.querySelector(':focus-visible') || target.matches(':focus-visible')) return;
    clearTimeout(showTimer);
    leaveTimer = setTimeout(dismiss, leaveDelay);
  });
  tip.addEventListener('pointerenter', () => clearTimeout(leaveTimer));
  tip.addEventListener('pointerleave', event => {
    if (!active?.target.contains(event.relatedTarget) && !active?.description.matches(':focus-visible')) dismiss();
  });
  main.addEventListener('focusin', event => {
    if (event.target.matches(':focus-visible')) show(event.target.closest(triggerSelector), true);
  });
  main.addEventListener('focusout', event => {
    if (active?.target.contains(event.target)) dismiss();
  });
  main.addEventListener('click', event => {
    const info = event.target.closest('.context-help');
    if (info) show(info, true);
    else dismiss();
  }, true);
  window.addEventListener('scroll', dismiss, true);
  window.addEventListener('resize', dismiss);
  document.addEventListener('keydown', event => { if (event.key === 'Escape') dismiss(); });
  new MutationObserver(() => {
    if (active && !active.target.isConnected) dismiss();
  }).observe(main, { childList: true, subtree: true });
}

const stepHelp = {
  template: ['Map your layout', [
    'Add layout: name it, choose an example PDF, map fields, then Save layout. Saved layouts and their PDFs are remembered on this computer. Save project file (or Publish project) to update the portable or shared setup. Keep one default for each size; identify specialists.',
    'Choose a representative setup PDF and map the title-block fields. Pause over fine text to sharpen the magnifier. This only changes the preview, not OCR.',
    'Map the printed sheet size on each layout and choose its expected size, or use the saved PDF dimensions. Run Project preflight to check every saved setup PDF and required reading automatically.',
    'Use Drawing checks to choose required fields and validation rules. Manage export columns in Review.',
  ]],
  verification: ['Configure drawing checks', [
    'Choose Add check and select an extracted field, PDF filename or measured PDF size. Build the rule and try a test value on the same card.',
    'For Drawing number or Drawing title, use Build from examples to draft an editable rule. Try a known bad value and, if mapped, Test setup PDF before saving.',
    'Discover drawing packages from a mapped field or a separate drawn label area. No phrases are needed. Possible OCR lookalikes are kept separate and flagged in Review.',
    'Use a segmented format for drawing numbers with linked rules, optional suffixes and separators. Add allowed-value checks for codes such as revision or suitability.',
    'Choose the reference workbook, map its worksheet, rows and columns, and check the preview. Step 5 uses that workbook automatically. Save the profile to reuse the mapping on later runs.',
    'Drawing number masks are optional. S-MY#-####@-#.# matches S-MY2-2022A-6.1. Leave it blank if the project has no fixed format.',
  ]],
  files: ['Load and extract', [
    'Start submission records the required milestone / submission ref, optional package and optional issue purpose for this drawing set. These details stay with corrections, shared review, recovery and QA reports. Submission progress separates PDF connections, extraction and QA results. The expected PDF list is optional; without it QA covers the loaded drawings only. Reconnect saved folder to restore original PDF evidence in one click. If there is no remembered folder on this device, choose it once with Choose folder & remember. Existing extracted values and decisions remain available. Manage drawings adds files, filters the list and assigns optional manual packages. Select Preview on a connected PDF to see its evidence; Back to drawing progress returns to the dashboard.',
    'Start review while PDFs load is on by default. Untick to connect only. Review loaded drawings becomes available as soon as text results arrive. The remaining text work continues in the background.',
    'If the browser does not hand over a network folder, use Stop waiting for folder and Choose PDFs in smaller selections, or Choose folder & remember if available. Stopping intake keeps connected drawings.',
    'All native text runs before OCR, key plan or north arrow graphics. Extraction performance lets you choose 2/4/6 text workers, 1/2/3 independent PDF parsers, 1/2 OCR workers and a bounded session-only memory cache. Optional local disk staging copies verified connected PDFs into a private scratch folder; clear it when done. Shared review decisions remain central. OCR and graphical renders reuses nearby same-resolution crops on one sheet. Choose separate renders to investigate or compare a reading. Download last run timings reports rendering, image preparation and graphical matching separately. After retries, choose Manual review required to inspect each skipped connected PDF, verify outstanding fields and graphics, then Verify & next drawing confirms inspection and reruns project checks. Open original PDF or Download original PDF if the browser cannot display it. Reconnect files that could not load; retry remains optional. Upload corrected drawings rechecks only changed single-sheet PDFs, preserving other reviewed drawings and the version history.',
    'DC Wizard uses the measured PDF dimensions, mapped size text and layout evidence to choose a title block layout. Re-extract loaded sheets after changing layouts. Review refreshed drawings while the rest process; previous results are hidden until replaced.',
  ]],
  review: ['Review the register', [
    'Use the fixed Drawings, Issues by drawing, Quick review, Sheet review and Submission & exports tabs to move around Review. Shared reviews add Team & assignments for everyone’s workload, assignee and open-issue filters. My assigned drawings is a personal filter, not a limit on permissions. The blue scope indicator shows how many drawings you are viewing; Show all drawings clears it. Your selected sheet and review filters stay in place. Submission & exports contains the draft QA report, register data CSV, corrections, and readiness checks. Compare remains Step 5.',
    'Select a value or a flagged check to see its evidence. Printed size comes from the mapped title block. PDF size comes from the page dimensions.',
    'Filter by Title block layout, or use Show unassigned drawings to isolate sheets needing a layout. If a layout is unassigned, open the check and choose a layout in Sheet review, or select several sheets that share a layout and use Assign and re-extract. The manual choice is kept for that PDF page during this submission.',
    'Quick review uses a large PDF and compact decision panel; Sheet review checks all fields on one drawing. Assign unrecognised layouts before dependent checks. Quick review opens the first relevant check and conflicting crop automatically. Verify & next reruns the check and advances when resolved; Verify & stay keeps the drawing open. Change filters starts a new pass. Select open warnings for a bulk preview, then approve, ignore or reject with a reason. Non-blocking reading conflicts may be accepted as unverified exceptions; required conflicting readings must still be verified. Switch tabs to pause and return to the same position. Reject closes the check (or advances Quick review), marks it pale red, and leaves it blocking until corrected. Approve exception turns the resolved check green and keeps the finding in the audit. A blocking exception needs a reason. Mark drawing reviewed records completion for the whole drawing. Approved exceptions count toward Complete submission; rejected, unreadable or unrun required checks do not. If a shared review has no project, use Link / publish project without re-extracting. Mark eligible drawings reviewed in Submission & exports when satisfied with all checks. Optional reference comparison does not block completion.',
    'Active filters appear as removable labels. In Drawings, expand the arrow beside the drawing number to see the full fields, source PDF and checks.',
    'In Drawings, green fields passed or have approved exceptions, amber fields have open warnings, red fields block or were rejected, blue awaits processing, and plain fields are not checked. Use Columns to show, hide or reorder on-screen fields. Manage exports controls register exports separately.',
    'OCR confidence and agreement come from the reader, not the QA rule. If plausible readings disagree, Verify manually from the crop. A reference-match percentage describes graphical similarity.',
  ]],
  compare: ['Compare', [
    'Reference register uses the workbook selected in Drawing checks. Previous submission compares against a completed central QA record and is optional.',
    'Previous submission: load completed submissions, choose one, and filter new, revised, unchanged, same-revision PDF changes and missing drawings. Different PDF bytes do not prove a visual change. Missing remains provisional if identity or intake is incomplete.',
    'Start in All PDFs, or choose Paired to see every drawing with a unique reference row. Field differences shows paired drawings with mismatches. No match means there was no matching row and the fields have not been compared.',
    'Select a drawing on the left to see Reference register and Extracted from PDF side by side. Take a closer look with View PDF or click a PDF value. Back to comparison keeps your drawing and filters.',
    'Duplicate drawing numbers appear under Needs review. If nothing pairs, Check what DC Wizard read shows sample values from the PDFs and the mapped register column. Similar numbers are suggestions only. Next difference navigates the mapped-field discrepancies; the CSV and Excel exports cover the comparison, not just your current filter.',
  ]],
  sheet: ['Review this sheet', [
    'Use Previous sheet and Next sheet above the PDF to move through the starting filtered drawing list, including separate single-sheet PDFs. Use the persistent Review tabs or Back to register to restore your previous review area. Fit sheet and Fit title block only change the view.',
    'Choose a title block layout and re-extract if fields are empty or misaligned. Manual choices stay with this exact PDF page; use automatic layout recognition to reset.',
    'Click a field status to approve or reject its check, or verify a mapped reading from the crop. Metadata-only fields are not checks. Mark drawing reviewed does not approve open issues.',
  ]],
};

export function updateStepHelp(step) {
  const [label, tips] = stepHelp[step];
  document.getElementById('step-help-title').textContent = `Help · ${label}`;
  document.getElementById('step-help-body').replaceChildren(...tips.map(text => {
    const item = document.createElement('li');
    item.textContent = text;
    return item;
  }));
}
