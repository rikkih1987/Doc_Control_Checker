"""Actual standalone: a held PDF is deferred, normal sheets remain reviewable,
a transient timeout recovers, and a permanently held PDF exhausts all attempts.
Shortens only the test deadlines to keep the regression quick.
"""
import io,json,os
from pathlib import Path
from reportlab.pdfgen.canvas import Canvas
from playwright.sync_api import expect,sync_playwright
root=Path(__file__).resolve().parents[1]
def pdf(name,number):
    out=io.BytesIO();c=Canvas(out,pagesize=(500,350));c.setFont('Helvetica',16);c.drawString(310,69,number);c.save()
    return dict(name=name+'.pdf',mimeType='application/pdf',buffer=out.getvalue())
profile=dict(type='hdr-doc-control-project',version=1,name='Automatic retry fixture',
    templates=[dict(version=4,name='Fixture layout',boxes=dict(number=dict(x=.60,y=.72,width=.37,height=.13)))],
    rules=dict(drawingChecks=[dict(field='number',kind='required')]))
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('DCW_CHROMIUM'),args=['--no-sandbox','--disable-dev-shm-usage'])
    page=browser.new_page(accept_downloads=True,viewport={'width':1440,'height':1000})
    errors=[];page.on('pageerror',lambda error:errors.append(str(error)));page.on('dialog',lambda d:d.accept())
    page.add_init_script("""(()=>{
      let counts={};window.loadAttempts=counts;
      const native=FileReader.prototype.readAsArrayBuffer;
      FileReader.prototype.readAsArrayBuffer=function(file){
        const name=file.name||'';
        if(/recover|never/.test(name)){
          const i=counts[name]=(counts[name]||0)+1;
          if(/never/.test(name)||i===1)return;
        }
        return native.call(this,file);
      };
      const timer=setTimeout;
      window.setTimeout=(fn,delay,...args)=>timer(fn,delay===10000?1800:delay===60000?1800:delay===120000?1800:delay,...args);
    })()""")
    page.goto((root/'release/DC_Wizard.html').as_uri());page.locator('#import-profile').set_input_files(dict(name='test.json',mimeType='application/json',buffer=json.dumps(profile).encode()))
    expect(page.locator('#profile-file')).to_contain_text('Automatic retry fixture')
    page.locator('#step-files').click();page.locator('#extraction-performance > summary').click();page.locator('#retry-timeout-settings > summary').click()
    expect(page.locator('#retry-timeout-fastLoad')).to_have_value('10')
    expect(page.locator('#retry-timeout-fastText')).to_have_value('10')
    expect(page.locator('#retry-timeout-fastOcr')).to_have_value('15')
    expect(page.locator('#retry-timeout-retry')).to_have_value('60')
    expect(page.locator('#retry-timeout-final')).to_have_value('120')
    if os.environ.get('DCW_GUIDE_WORK'):
        images=Path(os.environ['DCW_GUIDE_WORK'])/'img';images.mkdir(parents=True,exist_ok=True)
        page.locator('#retry-timeout-settings').screenshot(path=images/'retry-settings.jpg',type='jpeg',quality=90)
    page.locator('#retry-timeout-settings > summary').click()
    page.locator('#extraction-performance > summary').click()
    page.locator('#open-drawing-manager').click();mgr=page.locator('#drawing-manager')
    page.locator('#files').set_input_files([pdf('normal-1','A-001'),pdf('normal-2','A-002'),pdf('recover','A-003'),pdf('never','A-004')])
    mgr.get_by_role('button',name='Review loaded drawings',exact=True).click(timeout=20000)
    expect(page.locator('#results-summary')).to_contain_text('2 sheets')
    expect(page.locator('#review-in-progress')).to_be_visible()
    page.locator('#step-files').click()
    expect(page.locator('#drawing-run-checklist')).to_contain_text('queued',timeout=15000)
    rows=page.locator('#intake-progress-rows')
    expect(rows).to_contain_text('retry 2 of 3',ignore_case=True)
    assert not rows.locator('tr[data-skipped=true]').count()
    if os.environ.get('DCW_GUIDE_WORK'):
        images=Path(os.environ['DCW_GUIDE_WORK'])/'img';images.mkdir(parents=True,exist_ok=True)
        page.locator('#intake-dashboard').screenshot(path=images/'retry-queue.jpg',type='jpeg',quality=86)
    page.locator('#step-review').click()
    expect(page.locator('#review-in-progress')).to_be_hidden(timeout=40000)
    expect(page.locator('#results-summary')).to_contain_text('3 sheets')
    page.locator('#step-files').click()
    expect(page.locator('#intake-progress-rows')).to_contain_text('never.pdf')
    with page.expect_download() as dat:page.locator('#download-drawing-timings').click()
    stats=json.loads(Path(dat.value.path()).read_text())
    assert stats['connected']==3 and stats['loadSkipped']==1 and stats['processed']==3 and stats['loadTimeouts']==4 and stats['loadAttempts']==7,stats
    attempts=page.evaluate('loadAttempts');assert attempts=={'recover.pdf':2,'never.pdf':3},attempts
    assert not errors,errors
    browser.close()
print('Normal drawings available before deferred load attempts; transient success and final-only skip verified.')
