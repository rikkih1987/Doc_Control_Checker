"""Observe two real OCR lanes and confirm a correction made during text-first review survives."""
import io,json,os
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen.canvas import Canvas
from playwright.sync_api import expect, sync_playwright

root=Path(__file__).resolve().parents[1]
def pdf(name,number,title='GROUND FLOOR',scanned=False):
    output=io.BytesIO()
    art=Image.new('RGB',(410,95),'white')
    ImageDraw.Draw(art).text((15,9),title,fill='black',
        font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',42))
    page=Canvas(output,pagesize=(500,350))
    page.setFont('Helvetica',15)
    if scanned:
        n=Image.new('RGB',(410,95),'white')
        ImageDraw.Draw(n).text((15,9),number,fill='black',font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',42))
        page.drawImage(ImageReader(n),310,87,width=150,height=21)
    else:
        page.drawString(310,95,number)
    page.drawImage(ImageReader(art),310,50,width=150,height=36)
    page.save()
    return dict(name=name,mimeType='application/pdf',buffer=output.getvalue())

profile=dict(type='hdr-doc-control-profile',version=1,name='Manual OCR QA',templates=[
  dict(version=4,name='Test title block',boxes={
    'number':dict(x=.60,y=.69,width=.31,height=.08),
    'title':dict(x=.60,y=.75,width=.34,height=.115)})],
    rules=dict(drawingChecks=[dict(field='number',kind='allowed',values=['A-0001','A-0002','A-0003','A-0004']),
    dict(field='title',kind='allowed',values=['GROUND FLOOR','FIRST MANUAL'])]))
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('DCW_CHROMIUM'),args=['--no-sandbox','--disable-dev-shm-usage'])
    page=browser.new_page(accept_downloads=True)
    page.on('dialog',lambda d:d.accept())
    errors=[]
    page.on('pageerror',lambda e:errors.append(e.stack))
    page.add_init_script("""(() => {
      const send=Worker.prototype.postMessage, seen=new WeakSet(), held=[];
      let holding=true;
      // Deliberately make the first two sheets finish native reads first.
      // Multiple parser lanes otherwise make arrival order nondeterministic.
      const read=FileReader.prototype.readAsArrayBuffer;
      FileReader.prototype.readAsArrayBuffer=function(file){
        const delay=file.name==='A-0003.pdf'?500:file.name==='A-0004.pdf'?750:0;
        if(delay){setTimeout(()=>read.call(this,file),delay);return;}
        return read.call(this,file);
      };
      Worker.prototype.postMessage=function(message,...rest){
        if(holding && message?.action==='recognize' && !seen.has(this)){
          seen.add(this);held.push(()=>send.call(this,message,...rest));
          document.documentElement.dataset.heldOcr=String(held.length);
          return;
        }
        return send.call(this,message,...rest);
      };
      window.finishOcr=()=>{holding=false;held.splice(0).forEach(next=>next())};
    })()""")
    page.goto((root/'release/DC_Wizard.html').as_uri())
    page.locator('#import-profile').set_input_files(dict(name='field.profile.json',mimeType='application/json',buffer=json.dumps(profile).encode()))
    expect(page.locator('#profile-file')).to_contain_text('Manual OCR QA')
    page.locator('#step-files').click()
    page.locator('#extraction-performance > summary').click()
    expect(page.locator('#ocr-worker-count')).to_have_value('1')
    page.locator('#ocr-worker-count').select_option('2')
    page.get_by_role('button',name='Manage drawings',exact=True).click()
    manager=page.locator('#drawing-manager')
    manager.locator('#extract-in-batches').check()
    page.locator('#files').set_input_files([pdf('A-0001.pdf','BAD-1001','ORIGINAL'),pdf('A-0002.pdf','A-0002'),pdf('A-0003.pdf','A-0003'),pdf('A-0004.pdf','A-0004',scanned=True)])
    manager.get_by_role('button',name='Review loaded drawings',exact=True).click(timeout=25000)
    expect(page.locator('#review-in-progress')).to_be_visible()
    expect(page.locator('#ocr-worker-count')).to_be_disabled()
    expect(page.locator('html')).to_have_attribute('data-held-ocr','2',timeout=25000)
    if os.environ.get('DCW_GUIDE_WORK'):
        images=Path(os.environ['DCW_GUIDE_WORK'])/'img'
        images.mkdir(parents=True,exist_ok=True)
        page.locator('#review-in-progress').screenshot(path=str(images/'ocr-live.jpg'),type='jpeg',quality=83)
    expect(page.locator('#review-counts [data-kind=blocking]')).to_contain_text('1')
    expect(page.get_by_text('A value is required.',exact=False)).to_have_count(0)
    expect(page.locator('#drawing-run-checklist')).to_contain_text('2 waiting')
    expect(page.locator('#drawing-run-stages [data-process=ocr]')).to_contain_text('2 waiting')
    page.locator('#review-submission-tab').click()
    with page.expect_download() as draft:
        page.locator('#export-qa-report').click()
        page.locator('#qa-export-save').click()
    import re
    payload=json.loads(re.search(r'<script type="application/json" id="qa-data">(.*?)</script>',
        Path(draft.value.path()).read_text(),re.S).group(1))
    assert payload['coverage']['incomplete'] and payload['coverage']['pending'] > 0
    expect(page.locator('#review-in-progress')).to_be_visible()

    page.locator('#review-drawings-tab').click()
    grid=page.locator('#result-rows')
    def verify(number, value, capture=False, field_name=None):
        drawing=grid.locator('tr.drawing-summary').filter(has_text=number)
        if field_name:
            drawing.get_by_role('button',name='Show details',exact=False).click()
            grid.locator('tr.drawing-detail-row').get_by_role('button',name='Verify manually: '+field_name,exact=True).click()
        else:
            drawing.get_by_role('button',name='Waiting for OCR',exact=True).click()
        dlg=page.locator('#manual-ocr-dialog')
        expect(dlg.locator('canvas')).to_be_visible(timeout=12000)
        dlg.get_by_label('Value read from PDF').fill(value)
        if dlg.get_by_label('Verified by (your name)').count():
            dlg.get_by_label('Verified by (your name)').fill('QA fixture reviewer')
        else:
            expect(dlg).to_contain_text('Verified by: QA fixture reviewer')
        if capture and os.environ.get('DCW_GUIDE_WORK'):
            images=Path(os.environ['DCW_GUIDE_WORK'])/'img'
            images.mkdir(parents=True,exist_ok=True)
            dlg.get_by_label('Value read from PDF').fill('GROUND FLOOR')
            dlg.screenshot(path=str(images/'manual-ocr.jpg'),type='jpeg',quality=85)
            dlg.get_by_label('Value read from PDF').fill(value)
        dlg.get_by_role('button',name='Verify value',exact=True).click()
        expect(dlg).to_be_hidden()
    verify('A-0003','WRONG TITLE',capture=True)
    expect(page.locator('#drawing-run-checklist')).to_contain_text('1 waiting')
    verify('A-0004.pdf','GROUND FLOOR',field_name='Drawing title')
    expect(page.locator('#drawing-run-checklist')).to_contain_text('1 waiting')
    grid.locator('tr.drawing-summary').filter(has_text='A-0004.pdf').get_by_role('button',name='Hide details',exact=False).click()
    verify('A-0004.pdf','A-0004',field_name='Drawing number')
    expect(page.locator('#drawing-run-checklist')).to_contain_text('0 waiting')
    verify('BAD-1001','FIRST MANUAL')
    expect(grid).to_contain_text('FIRST MANUAL')
    page.evaluate('window.finishOcr()')
    expect(page.locator('#review-in-progress')).to_be_hidden(timeout=50000)
    expect(grid).to_contain_text('FIRST MANUAL')
    expect(grid).to_contain_text('WRONG TITLE')
    expect(grid).to_contain_text('GROUND FLOOR',ignore_case=True)
    expect(page.locator('#review-counts [data-kind=blocking]')).to_contain_text('2')
    page.locator('#review-submission-tab').click()
    with page.expect_download() as download:
        page.locator('#export-qa-report').click()
        page.locator('#qa-export-save').click()
    html=Path(download.value.path()).read_text()
    assert 'QA fixture reviewer' in html and 'manualVerifications' in html
    with page.expect_download() as download:
        page.locator('#download-drawing-timings').click()
    stats=json.loads(Path(download.value.path()).read_text())
    assert stats['stages']['ocrExtraction']['count']==2,stats['stages']
    assert not errors, errors
    browser.close()
print('Queued OCR removed, in-flight OCR ignored for a manually verified field, QA and reviewer export verified.')
