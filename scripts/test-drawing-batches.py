from pathlib import Path
import io,json,os
from reportlab.pdfgen.canvas import Canvas
from playwright.sync_api import sync_playwright,expect

# Run after npm run build:html. Needs Python Playwright / ReportLab.
# Optional: DCW_CHROMIUM to choose a Chromium executable.
# Optional: DCW_BATCH_SCREENSHOT_DIR to capture the in-flight Review screen.
root = Path(__file__).resolve().parents[1]

def pdf(name, number):
 b=io.BytesIO()
 c=Canvas(b,pagesize=(500,350))
 c.setFont('Helvetica',16)
 c.drawString(310,69,number)
 c.showPage();c.save()
 return dict(name=name+'.pdf',mimeType='application/pdf',buffer=b.getvalue())

profile=dict(type='hdr-doc-control-profile',version=1,name='Batch Review',templates=[
 dict(version=4,name='Batch title block',boxes=dict(number=dict(x=.6,y=.72,width=.37,height=.13)))
],rules=dict(drawingChecks=[dict(field='number',kind='required'),dict(field='number',kind='unique')]))
def test(browser,stop=False,hold_first=False):
 page=browser.new_page(viewport=dict(width=1400,height=1000))
 page.set_default_timeout(15000)
 page.on('dialog',lambda d:d.accept('Fixture reviewer') if d.type=='prompt' else d.accept())
 page.on('pageerror',lambda e:print('PAGEERROR',e))
 page.on('console',lambda m: print('CONSOLE',m.type,m.text,flush=True) if m.type=='error' else None)
 page.on('requestfailed',lambda r: print('REQUESTFAILED',r.url[:120],r.failure,flush=True))
 page.add_init_script('''(() => {
 const native = FileReader.prototype.readAsArrayBuffer;
 window.releaseLast = null;
 FileReader.prototype.readAsArrayBuffer = function(file) {
   if (/hold-last/.test(file.name || '')) {
     window.releaseLast = () => native.call(this,file);
     document.documentElement.dataset.heldPdf = "yes";
     return;
   }
   return native.call(this,file);
 };
 })();''')
 page.goto((root/'release'/'DC_Wizard.html').as_uri())
 page.locator('#import-profile').set_input_files(dict(name='batch.profile.json',mimeType='application/json',buffer=json.dumps(profile).encode()))
 expect(page.locator('#profile-file')).to_contain_text('Batch Review')
 page.locator('#step-files').click()
 page.get_by_role('button',name='Manage drawings',exact=True).click()
 manager=page.locator('#drawing-manager')
 manager.locator('#extract-in-batches').check()
 normal=[pdf('sheet-'+str(i),'A-100'+str(i)) for i in range(1,6)]
 stalled=[pdf('hold-last','A-1001')]
 page.locator('#files').set_input_files(stalled+normal if hold_first else normal+stalled)
 expect(page.locator('html')).to_have_attribute('data-held-pdf','yes')
 expect(manager.get_by_role('button',name='Review loaded drawings',exact=True)).to_be_visible()
 expect(manager.locator('#drawing-run-stages [data-process=load]')).to_have_attribute('data-stage','active')
 manager.get_by_role('button',name='View drawing progress',exact=True).click()
 tracker=page.locator('#drawing-progress-dialog')
 expect(tracker.get_by_text('hold-last.pdf',exact=True)).to_be_visible()
 expect(tracker.get_by_text('Opening PDF',exact=True)).to_be_visible()
 tracker.get_by_role('button',name='Close',exact=True).click()
 manager.get_by_role('button',name='Review loaded drawings',exact=True).click()
 expect(page.locator('#review-in-progress')).to_be_visible()
 expect(page.locator('#review-in-progress #drawing-run-checklist')).to_contain_text('provisional',ignore_case=True)
 page.locator('#review-progress-open').click()
 expect(tracker.get_by_text('Passed so far',exact=True).first).to_be_visible()
 tracker.get_by_role('button',name='Still processing',exact=False).click()
 expect(tracker.get_by_text('hold-last.pdf',exact=True)).to_be_visible()
 tracker.get_by_role('button',name='Close',exact=True).click()
 if not stop and os.environ.get('DCW_BATCH_SCREENSHOT_DIR'):
   folder=Path(os.environ['DCW_BATCH_SCREENSHOT_DIR'])
   folder.mkdir(parents=True,exist_ok=True)
   page.screenshot(path=str(folder/'batch.jpg'),type='jpeg',quality=78)
 expect(page.locator('#export-csv')).to_be_disabled()
 expect(page.locator('#step-compare')).to_be_disabled()
 expect(page.locator('#readiness-title')).to_contain_text('outstanding')
 page.get_by_role('button',name='All drawings',exact=True).click()
 row=page.locator('#result-rows tr').filter(has_text='A-1002')
 expect(row).to_have_count(1)
 row.get_by_role('checkbox',name='Select A-1002 page 1').check()
 page.locator('#bulk-confirm').click()
 expect(page.locator('#filter-reviewed')).to_contain_text('Reviewed 1')
 if stop:
   page.locator('#stop-pdf-intake').click()
   expect(page.locator('#skipped-drawings-list')).to_contain_text('hold-last.pdf')
 else:
   page.evaluate('window.releaseLast()')
   expect(page.locator('#results-summary')).to_contain_text('6 sheets')
   expect(page.locator('#result-rows')).to_contain_text('A-1001')
 expect(page.locator('#review-in-progress')).to_be_hidden()
 if stop:
   page.locator('#review-progress-history').click()
   tracker.get_by_role('button',name='Skipped or failed',exact=False).click()
   expect(tracker.get_by_text('Loading skipped',exact=True)).to_be_visible()
   expect(tracker.get_by_text('hold-last.pdf',exact=True)).to_be_visible()
   tracker.get_by_role('button',name='Close',exact=True).click()
 else:
   expect(page.locator('#drawing-run-stages [data-process=load]')).to_have_attribute('data-stage','done')
   expect(page.locator('#drawing-run-stages [data-process=text]')).to_have_attribute('data-stage','done')
 expect(page.locator('#filter-reviewed')).to_contain_text('Reviewed 1')
 expect(page.locator('#step-compare')).to_be_enabled()
 if not stop:
   expect(page.locator('#results-summary')).to_contain_text('2 with open checks')
 page.close()
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.environ.get('DCW_CHROMIUM'),args=['--no-sandbox','--disable-dev-shm-usage'])
 test(browser)
 test(browser,True)
 test(browser,hold_first=True)
 test(browser,True,hold_first=True)
 print('Progressive review while the next PDF is stalled, continuation, duplicate checks, retained decisions and cancellation passed.')
