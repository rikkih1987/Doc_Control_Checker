"""Observe two real OCR lanes and confirm a correction made during text-first review survives."""
import io,json,os
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen.canvas import Canvas
from playwright.sync_api import expect, sync_playwright

root=Path(__file__).resolve().parents[1]
def pdf(name,number):
    output=io.BytesIO()
    art=Image.new('RGB',(410,95),'white')
    ImageDraw.Draw(art).text((15,9),'GROUND FLOOR',fill='black',
        font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',42))
    page=Canvas(output,pagesize=(500,350))
    page.setFont('Helvetica',15)
    page.drawString(310,95,number)
    page.drawImage(ImageReader(art),310,50,width=150,height=36)
    page.save()
    return dict(name=name,mimeType='application/pdf',buffer=output.getvalue())

profile=dict(type='hdr-doc-control-profile',version=1,name='Field-first QA',templates=[
  dict(version=4,name='Test title block',boxes={
    'number':dict(x=.60,y=.69,width=.31,height=.08),
    'title':dict(x=.60,y=.75,width=.34,height=.115)})],
    rules=dict(drawingChecks=[dict(field='number',kind='allowed',values=['A-0001','A-0002']),
    dict(field='title',kind='required')]))
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('DCW_CHROMIUM'),args=['--no-sandbox','--disable-dev-shm-usage'])
    page=browser.new_page(accept_downloads=True)
    page.on('dialog',lambda d:d.accept())
    page.on('pageerror',lambda e:print('PAGE ERROR',e.stack,flush=True))
    page.add_init_script("""(() => {
      const send=Worker.prototype.postMessage, seen=new WeakSet(), held=[];
      let holding=true;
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
    expect(page.locator('#profile-file')).to_contain_text('Field-first QA')
    page.locator('#step-files').click()
    page.locator('#extraction-performance > summary').click()
    expect(page.locator('#ocr-worker-count')).to_have_value('1')
    page.locator('#ocr-worker-count').select_option('2')
    page.get_by_role('button',name='Manage drawings',exact=True).click()
    manager=page.locator('#drawing-manager')
    manager.locator('#extract-in-batches').check()
    page.locator('#files').set_input_files([pdf('A-0001.pdf','BAD-1001'),pdf('A-0002.pdf','A-0002')])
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
    page.get_by_role('button',name='Prioritise OCR',exact=True).click()
    priority=page.locator('#ocr-priority-dialog')
    priority.get_by_label('Drawing number or filename').fill('A-0001.pdf')
    priority.get_by_role('button',name='Apply priority').click()
    page.locator('#review-issues-pane').get_by_role('button',name='BAD-1001',exact=True).click()
    pane=page.locator('#check-review')
    pane.get_by_label('Correct extracted value').fill('A-0001')
    pane.get_by_role('button',name='Save correction',exact=True).click()
    expect(page.locator('#review-counts [data-kind=blocking]')).to_contain_text('0')
    page.evaluate('window.finishOcr()')
    expect(page.locator('#review-in-progress')).to_be_hidden(timeout=50000)
    page.get_by_role('button',name='All drawings',exact=True).click()
    expect(page.locator('#result-rows')).to_contain_text('A-0001')
    expect(page.locator('#result-rows')).not_to_contain_text('BAD-1001')
    expect(page.locator('#result-rows')).to_contain_text('GROUND FLOOR',ignore_case=True)
    with page.expect_download() as d:
        page.get_by_role('button',name='Download last run timings',exact=True).click()
    assert json.loads(Path(d.value.path()).read_text())['ocrWorkers']==2
    browser.close()
print('Two live OCR workers, early text QA, priority control, preserved correction and worker-count timings verified.')
