"""Full browser regression: native text pass finishes before OCR/graphic runs."""
import io,json,os
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.utils import ImageReader
from playwright.sync_api import sync_playwright,expect
root=Path(__file__).resolve().parents[1]
def box(x,y,w,h):return dict(x=x/500,y=(350-y-h)/350,width=w/500,height=h/350)
profile=dict(type='hdr-doc-control-project',version=1,name='Text first QA',templates=[
 dict(version=4,name='Test layout',boxes=dict(number=box(280,50,198,45),keyPlanPresence=box(35,45,55,55),northArrow=box(105,45,55,55)))],
 rules=dict(drawingChecks=[dict(field='number',kind='required'),dict(field='keyPlanPresence',kind='exists'),dict(field='northArrow',kind='exists')]))
def pdf(name,number,raster=False):
    buf=io.BytesIO();c=Canvas(buf,pagesize=(500,350))
    if raster:
        img=Image.new('RGB',(900,200),'white')
        font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',120)
        ImageDraw.Draw(img).text((20,20),number,fill='black',font=font)
        c.drawImage(ImageReader(img),290,55,175,35)
    else:
        c.setFont('Helvetica',18);c.drawString(300,66,number)
    c.rect(45,55,30,30,fill=1);c.line(120,52,120,90);c.line(120,90,110,75);c.line(120,90,130,75)
    c.save();return dict(name=name,mimeType='application/pdf',buffer=buf.getvalue())
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('DCW_CHROMIUM'),args=['--no-sandbox','--disable-dev-shm-usage'])
    page=browser.new_page(accept_downloads=True,viewport={'width':1400,'height':950})
    page.on('dialog',lambda d:d.accept());errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.add_init_script("""(()=>{
      const reader=FileReader.prototype.readAsArrayBuffer, post=Worker.prototype.postMessage, held=[];
      window.graphical=0;window.ocr=0;window.native=0;
      const pixels=CanvasRenderingContext2D.prototype.getImageData;
      CanvasRenderingContext2D.prototype.getImageData=function(x,y,w,h,...rest){if(w===96&&h===96)window.graphical++;return pixels.call(this,x,y,w,h,...rest);};
      FileReader.prototype.readAsArrayBuffer=function(file){if(file.name==='last-native.pdf'){held.push(()=>reader.call(this,file));document.documentElement.dataset.lastHeld='yes';return;}return reader.call(this,file);};
      window.releaseLast=()=>{FileReader.prototype.readAsArrayBuffer=reader;held.splice(0).forEach(fn=>fn());};
      Worker.prototype.postMessage=function(message,...rest){
        if(message?.action==='GetTextContent')window.native++;
        if(message?.action==='recognize')window.ocr++;
        return post.call(this,message,...rest);
      };
    })()""")
    page.goto((root/'release/DC_Wizard.html').as_uri())
    page.locator('#import-profile').set_input_files(dict(name='text-first.project.json',mimeType='application/json',buffer=json.dumps(profile).encode()))
    expect(page.locator('#profile-file')).to_contain_text('Text first QA')
    page.locator('#step-files').click()
    page.locator('#extraction-performance > summary').click()
    expect(page.locator('#text-worker-count')).to_have_value('6')
    expect(page.locator('#pdf-byte-cache')).to_have_value('256')
    if os.environ.get('DCW_GUIDE_WORK'):
        folder=Path(os.environ['DCW_GUIDE_WORK'])/'img';folder.mkdir(parents=True,exist_ok=True)
        page.locator('#extraction-performance').screenshot(path=folder/'ocr-workers.jpg',type='jpeg',quality=83)
    page.locator('#text-worker-count').select_option('2')
    page.get_by_role('button',name='Manage drawings',exact=True).click()
    manager=page.locator('#drawing-manager')
    expect(manager.locator('#extract-in-batches')).to_be_checked()
    page.locator('#files').set_input_files([pdf('raster.pdf','A-001',True),pdf('native.pdf','A-002'),pdf('last-native.pdf','A-003')])
    expect(page.locator('html')).to_have_attribute('data-last-held','yes',timeout=15000)
    expect(manager.get_by_role('button',name='Review loaded drawings',exact=True)).to_be_visible(timeout=15000)
    if os.environ.get('DCW_GUIDE_WORK'):
        page.locator('#drawing-run-checklist').screenshot(path=folder/'progress-checklist.jpg',type='jpeg',quality=83)
        page.locator('#open-drawing-progress').click()
        dlg=page.locator('#drawing-progress-dialog')
        expect(dlg).to_be_visible()
        dlg.screenshot(path=folder/'progress-details.jpg',type='jpeg',quality=83)
        dlg.get_by_role('button',name='Close',exact=True).click()
    manager.get_by_role('button',name='Review loaded drawings',exact=True).click(timeout=15000)
    page.locator('#review-drawings-tab').click()
    expect(page.locator('#result-rows')).to_contain_text('A-002')
    expect(page.locator('#result-rows')).to_contain_text('Waiting for graphical checks')
    expect(page.locator('#drawing-run-stages [data-process=text]')).to_have_attribute('data-stage','active')
    expect(page.locator('#drawing-run-stages [data-process=ocr]')).to_have_attribute('data-stage','waiting')
    assert page.evaluate('[window.ocr,window.graphical]')==[0,0],page.evaluate('[window.ocr,window.graphical]')
    # Draft contains incomplete coverage and does not claim graphical checks passed.
    page.locator('#review-submission-tab').click()
    page.locator('#export-qa-report').click()
    with page.expect_download() as d:page.locator('#qa-export-save').click()
    import re
    payload=json.loads(re.search(r'<script type="application/json" id="qa-data">(.*?)</script>',Path(d.value.path()).read_text(),re.S).group(1))
    assert payload['coverage']['incomplete'] and payload['coverage']['pending']>0
    page.locator('#review-drawings-tab').click()
    page.evaluate('window.releaseLast()')
    expect(page.locator('#review-in-progress')).to_be_hidden(timeout=70000)
    expect(page.locator('#result-rows')).to_contain_text('A-003')
    assert page.evaluate('window.ocr')>0 and page.evaluate('window.graphical')>0
    with page.expect_download() as d:page.locator('#download-drawing-timings').click()
    timing=json.loads(Path(d.value.path()).read_text())
    assert timing['textWorkers']==2 and timing['cacheMb']==256 and timing['nativeTextPassMs'] is not None
    assert timing['stages']['graphicalRecognition']['count']==6
    assert not errors,errors
    browser.close()
    print('Text-only review available while final PDF is held; no OCR or graphics before release. All six graphic reads completed after text.')
