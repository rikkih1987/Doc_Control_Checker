"""Review fresh sheets during re-extraction with OCR deliberately held."""
import io,json,os
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen.canvas import Canvas
from playwright.sync_api import expect,sync_playwright
root=Path(__file__).resolve().parents[1]
def pdf(name,number,raster=False):
    b=io.BytesIO();c=Canvas(b,pagesize=(500,350));c.setFont('Helvetica',15);c.drawString(310,95,number)
    if raster:
        image=Image.new('RGB',(410,95),'white');ImageDraw.Draw(image).text((15,9),'GROUND FLOOR',fill='black',font=ImageFont.truetype('DejaVuSans-Bold.ttf',42))
        c.drawImage(ImageReader(image),310,50,width=150,height=36)
    else:c.drawString(310,63,'GROUND FLOOR')
    c.save();return dict(name=name,mimeType='application/pdf',buffer=b.getvalue())
profile=dict(type='hdr-doc-control-profile',version=1,name='Re-extraction test',templates=[
 dict(version=4,name='Test layout',boxes={'number':dict(x=.60,y=.69,width=.31,height=.08),'title':dict(x=.60,y=.75,width=.34,height=.115)})],
 rules=dict(drawingChecks=[dict(field='number',kind='required'),dict(field='title',kind='required')]))
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('DCW_CHROMIUM'),args=['--no-sandbox','--disable-dev-shm-usage'])
    page=b.new_page(viewport={'width':1440,'height':1000},accept_downloads=True)
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept('Fixture reviewer') if d.type=='prompt' else d.accept())
    page.add_init_script("""(() => {
      const send=Worker.prototype.postMessage;let holding=false,held=[];
      Worker.prototype.postMessage=function(message,...rest){
        if(holding && message?.action==='recognize'){
          held.push(()=>send.call(this,message,...rest));document.documentElement.dataset.heldOcr=String(held.length);return;
        }return send.call(this,message,...rest);
      };
      window.holdOcr=()=>{holding=true;held=[];document.documentElement.dataset.heldOcr='0'};
      window.finishOcr=()=>{holding=false;held.splice(0).forEach(next=>next())};
    })()""")
    page.goto((root/'release/DC_Wizard.html').as_uri())
    page.locator('#import-profile').set_input_files(dict(name='profile.json',mimeType='application/json',buffer=json.dumps(profile).encode()))
    expect(page.locator('#profile-file')).to_contain_text('Re-extraction test')
    page.locator('#step-files').click()
    page.locator('#open-drawing-manager').click()
    manager=page.locator('#drawing-manager');manager.locator('#extract-in-batches').uncheck()
    manager.locator('#files').set_input_files([pdf('A-0001.pdf','A-0001'),pdf('A-0002.pdf','A-0002',True)])
    expect(manager).to_contain_text('2 PDFs connected',timeout=30000)
    manager.get_by_role('button',name='Done',exact=True).click();page.locator('#scan').click()
    expect(page.locator('#results-summary')).to_contain_text('2 sheets',timeout=90000)
    expect(page.locator('#review-in-progress')).to_be_hidden(timeout=90000)
    page.locator('#review-drawings-tab').click()
    rows=page.locator('#result-rows tr.drawing-summary')
    # OCR can legitimately produce a review warning; acknowledge that evidence.
    page.locator('#review-issues-tab').click()
    page.locator('#review-issues-pane').get_by_role('button',name='A-0002',exact=True).click()
    pane=page.locator('#check-review')
    pane.get_by_role('button',name='Approve exception',exact=True).click()
    page.locator('#review-drawings-tab').click()
    for row in rows.all():row.get_by_role('checkbox').check()
    page.locator('#bulk-confirm').click()
    expect(page.locator('#filter-reviewed')).to_contain_text('Reviewed 2')
    page.locator('#step-files').click()
    page.evaluate('window.holdOcr()');page.locator('#rescan').click()
    expect(page.locator('#step-review')).to_be_enabled()
    page.locator('#step-review').click()
    expect(page.locator('#review-in-progress')).to_be_visible()
    page.locator('#review-drawings-tab').click()
    expect(page.locator('html')).to_have_attribute('data-held-ocr','1',timeout=30000)
    expect(rows).to_have_count(1,timeout=30000)
    expect(rows.first).to_contain_text('A-0001')
    expect(page.locator('#review-processing-detail')).to_contain_text('1 previous row awaiting re-extraction')
    # The busy flag must not lock the view-only navigation. No new intake
    # or re-extraction can start while a held OCR worker is still active.
    expect(page.locator('#step-files')).to_be_enabled()
    page.locator('#step-files').click()
    expect(page.locator('#intake-dashboard')).to_be_visible()
    expect(page.locator('#drawing-run-stages [data-process=text] progress')).to_have_attribute('max','2')
    expect(page.locator('#drawing-run-stages [data-process=ocr]')).to_contain_text('1 / 2 sheets')
    expect(page.locator('#open-drawing-manager')).to_be_disabled()
    expect(page.locator('#scan')).to_be_disabled()
    expect(page.locator('#step-review')).to_be_enabled()
    page.locator('#step-review').click()
    expect(page.locator('#review-in-progress')).to_be_visible()
    expect(page.locator('#drawing-run-checklist')).not_to_have_attribute('open','')
    expect(page.locator('#review-in-progress .drawing-run-strip')).to_contain_text('OCR / graphics')
    expect(rows).to_have_count(1)

    expect(page.locator('#filter-reviewed')).to_contain_text('Reviewed 0')
    rows.first.get_by_role('checkbox').check();page.locator('#bulk-confirm').click()
    expect(page.locator('#filter-reviewed')).to_contain_text('Reviewed 1')
    if os.environ.get('DCW_GUIDE_WORK'):
        img=Path(os.environ['DCW_GUIDE_WORK'])/'img'
        page.locator('#review-in-progress').screenshot(path=img/'ocr-live.jpg',type='jpeg',quality=90)
    page.evaluate('window.finishOcr()')
    expect(page.locator('#review-in-progress')).to_be_hidden(timeout=90000)
    expect(rows).to_have_count(2)
    expect(page.locator('#filter-reviewed')).to_contain_text('Reviewed 1')
    expect(rows.filter(has_text='A-0002')).to_contain_text('GROUND FLOOR',ignore_case=True)
    # Cancellation must mark unfinished old readings as stale, not restored QA.
    page.locator('#step-files').click()
    page.evaluate('window.holdOcr()');page.locator('#rescan').click();page.locator('#step-review').click()
    page.locator('#review-drawings-tab').click()
    expect(page.locator('html')).to_have_attribute('data-held-ocr','1',timeout=30000)
    expect(rows).to_have_count(1,timeout=30000)
    page.locator('#stop-pdf-intake').click()
    expect(page.locator('#review-in-progress')).to_be_hidden(timeout=90000)
    expect(rows).to_have_count(2)
    expect(rows.filter(has_text='A-0002')).to_contain_text('Extraction skipped')
    expect(page.locator('#filter-reviewed')).to_contain_text('Reviewed 0')
    assert not errors,errors
    b.close()
print('Review during re-extraction: fresh row approval persists, old row hidden, stop marks unfinished stale.')
