"""Browser regression: an intentionally stalled OCR job cannot block text PDFs."""
import importlib.util
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import expect, sync_playwright

spec=importlib.util.spec_from_file_location('benchmark',Path(__file__).with_name('benchmark-drawings.py'))
b=importlib.util.module_from_spec(spec)
spec.loader.exec_module(b)

stall = """(timeout => {
  const real = Worker.prototype.postMessage;
  let stopped = false;
  Worker.prototype.postMessage = function(message, ...rest) {
    if (!stopped && message?.action === 'recognize') {
      stopped = true; document.documentElement.dataset.ocrHeld = 'yes'; return;
    }
    return real.call(this,message,...rest);
  };
  const timer = setTimeout;
  window.setTimeout = (fn, delay, ...args) => timer(fn, delay === timeout ? 14000 : delay, ...args);
})"""

def run(page, folder, package=False):
    page.add_init_script(f'{stall}({8000 if package else 60000})')
    profile = b.profile
    if package:
        profile = {**b.profile, 'rules':{**b.profile['rules'], 'drawingPackages':[
            {'name':'Zone','discover':True,'source':'auto','area':'custom','regions':[{'layout':'Benchmark layout',
               'box':{'x':.10,'y':.75,'width':.30,'height':.13}}]}
        ]}}
    pur = b.root/'release/DC_Wizard.html'
    manager = b.open_manager(page,pur,profile)
    page.locator('#pdf-folder').set_input_files(folder)
    b.wait_intake(page,manager)
    expect(page.locator('html')).to_have_attribute('data-ocr-held','yes',timeout=18000)
    expect(page.locator('#results-summary')).to_contain_text('106 sheets',timeout=8000)
    if not package:
        # A known layout now publishes even the all-raster sheet for manual verification.
        expect(page.locator('#drawing-run-checklist')).to_contain_text('105 sheets extracted')
    expect(page.locator('#review-in-progress')).to_be_visible()
    expect(page.locator('#export-csv')).to_be_disabled()
    expect(page.locator('#review-in-progress')).to_be_hidden(timeout=25000)
    if not package:
        expect(page.locator('#skipped-drawings-list')).to_contain_text('00-scan.pdf')
        expect(page.locator('#retry-skipped-extraction')).to_be_visible()
        page.locator('#retry-skipped-extraction').click()
        expect(page.locator('#retry-skipped-extraction')).to_be_hidden(timeout=25000)
        expect(page.locator('#results-summary')).to_contain_text('106 sheets')
        page.get_by_role('button',name='All drawings',exact=True).click()
        page.locator('#review-search').fill('A-00000')
        expect(page.locator('#result-rows')).to_contain_text('A-00000')
    else:
        # The package deadline remains 12 seconds, independently of the injected OCR timeout.
        issues=page.locator('#package-scan-issues')
        expect(issues).to_contain_text('1 package scans to retry')
        issues.locator('summary').click()
        expect(issues).to_contain_text('00-scan.pdf')
        issues.get_by_role('button',name='Retry package scans',exact=True).click()
        expect(issues).to_be_hidden(timeout=25000)

with TemporaryDirectory() as temp, sync_playwright() as p:
    browser=b.launch(p)
    for package in [False, True]:
        folder=Path(temp)/str(package)
        folder.mkdir()
        b.pdf(folder/'00-scan.pdf','A-00000',not package,'Zone 1' if package else None)
        for i in range(1,106):
            b.pdf(folder/f'{i:03}.pdf',f'A-{i:05}',native_package='Zone 1' if package else None)
        print("Testing package lane" if package else "Testing field lane",flush=True)
        page=browser.new_page()
        run(page,folder,package)
        page.close()
    browser.close()
    print('OCR stalled without blocking text sheets past the 100-file window. Both retry paths passed.')
