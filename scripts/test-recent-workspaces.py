"""Standalone intake dashboard, exact reconnect-only and ordinary append regression."""
import io,json,os,threading,functools
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
from reportlab.lib.units import mm
from reportlab.pdfgen.canvas import Canvas

root=Path(__file__).resolve().parents[1]
w,h=841*mm,594*mm
profile={'type':'hdr-doc-control-project','version':1,'name':'MOR1A',
    'templates':[{'version':4,'name':'A1','size':{'width':w,'height':h},'sheetFormat':'A1','boxes':{'number':{'x':.1,'y':.84,'width':.3,'height':.1}}}],
    'rules':{'drawingChecks':[{'field':'number','kind':'mask','values':['@-###']}]}}
def pdf(name,number):
    out=io.BytesIO();c=Canvas(out,pagesize=(w,h));c.setFont('Helvetica-Bold',45)
    c.drawString(.15*w,.1*h,number);c.save()
    return dict(name=name,mimeType='application/pdf',buffer=out.getvalue())
original=pdf('D-001.pdf','D-001')
other=pdf('O-002.pdf','O-002')
changed=pdf('D-001.pdf','D-003')
def backup(page):
    page.locator('#open-review-recovery').click()
    with page.expect_download() as d:page.locator('#save-session').click()
    return json.loads(Path(d.value.path()).read_text())
def close_manager(page):
    page.locator('#drawing-manager').get_by_role('button',name='Done',exact=True).click()

profile['reviewRoster']={'members':[{'id':'alex','name':'Alex Reviewer','role':'reviewer'}]}
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(SimpleHTTPRequestHandler,directory=str(root/'release')))
threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('DCW_CHROMIUM'),args=['--no-sandbox','--disable-dev-shm-usage'])
    ctx=b.new_context(viewport={'width':1440,'height':1000},accept_downloads=True)
    ctx.add_init_script("""window.pickerCalls=0;window.showDirectoryPicker=async opts=>{
      window.pickerCalls++;
      if(window.blockPicker)throw new Error('Unexpected folder picker');
      const root=await navigator.storage.getDirectory();
      return root.getDirectoryHandle(opts?.id==='dc-wizard-project'?'Central Project':'Shared Review',{create:true});
    };""")
    errors=[]
    url=f'http://127.0.0.1:{server.server_port}/DC_Wizard.html'
    def app():
        page=ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept());page.goto(url);return page
    page=app()
    page.locator('#import-profile').set_input_files(dict(name='solo.json',mimeType='application/json',buffer=json.dumps(profile).encode()))
    expect(page.locator('#profile-file')).to_contain_text('MOR1A')
    page.locator('#step-files').click()
    page.locator('#edit-submission-details').click();page.locator('#submission-detail-reference').fill('Stage 3 QA')
    page.locator('#submission-details-dialog').get_by_role('button',name='Start submission',exact=True).click()
    page.locator('#open-drawing-manager').click();page.locator('#extract-in-batches').uncheck();page.locator('#files').set_input_files(original)
    expect(page.locator('#drawing-manager')).to_contain_text('1 PDF connected',timeout=30000)
    close_manager(page);page.locator('#scan').click()
    expect(page.locator('#results-summary')).to_contain_text('1 sheet')
    page.locator('#reviewer-identity-select').select_option('alex');page.locator('#review-drawings-tab').click()
    page.locator('#result-rows tr.drawing-summary').first.get_by_role('checkbox').check();page.locator('#bulk-confirm').click()
    page.locator('#save-review-now').click();expect(page.locator('#review-save-status')).to_contain_text('Saved on this device')
    before=backup(page);assert before['rows'][0]['confirmed']
    page.locator('#shared-review-tools .shared-review-menu summary').click()
    page.get_by_role('button',name='Share this review',exact=True).click()
    page.get_by_role('button',name='Choose folder & publish').click()
    expect(page.locator('#status')).to_contain_text('Shared review published')
    page.close()
    # Set up a different centrally published project; preserve the earlier checkpoint.
    other=app();central={**profile,'name':'Central sample'}
    other.locator('#import-profile').set_input_files(dict(name='central.json',mimeType='application/json',buffer=json.dumps(central).encode()))
    expect(other.locator('#profile-file')).to_contain_text('Central sample')
    other.locator('#publish-project-profile').click()
    expect(other.locator('#status')).to_contain_text('Published project setup v1')
    other.close()
    cold=app();recent=cold.locator('#launch-recent li')
    expect(recent).to_have_count(3)
    expect(recent.filter(has_text='MOR1A')).to_have_count(2)
    expect(cold.locator('#launch-recent [data-kind=review]')).to_contain_text('Stage 3 QA')
    expect(cold.locator('#launch-recent [data-kind=solo]')).to_contain_text('Solo project')
    expect(cold.locator('#launch-recent [data-kind=project]')).to_contain_text('Shared project')
    expect(cold.locator('#launch-recent svg')).to_have_count(3)
    expect(cold.locator('#launch-resume')).to_have_text('Resume last shared review')
    if os.environ.get('DCW_GUIDE_WORK'):
        cold.locator('#project-launch').screenshot(path=Path(os.environ['DCW_GUIDE_WORK'])/'img'/'project-launch.jpg',type='jpeg',quality=83)
    cold.evaluate('window.blockPicker=true')
    cold.locator('#launch-resume').click()
    expect(cold.locator('#shared-review-tools')).to_contain_text('Shared review · All drawings')
    expect(cold.locator('#results-summary')).to_contain_text('1 sheet')
    assert cold.evaluate('window.pickerCalls')==0
    after=backup(cold);assert after['rows'][0]['confirmed']==before['rows'][0]['confirmed']
    assert after['reviewOriginId']==before['reviewOriginId']
    # A recent project opens setup, not a review; handle access survives reload.
    cold.close();central_app=app();central_app.evaluate('window.blockPicker=true')
    central_app.get_by_role('button',name='Open Central sample',exact=True).click()
    expect(central_app.locator('#profile-file')).to_contain_text('Central sample')
    assert central_app.evaluate('window.pickerCalls')==0
    assert not errors,errors
    b.close()
print('Distinct same-name solo and shared review shortcuts persisted; converted checkpoint resumed authoritative shared folder, central project opened without picker.')
