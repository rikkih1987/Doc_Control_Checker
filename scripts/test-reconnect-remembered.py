"""Standalone intake dashboard, exact reconnect-only and ordinary append regression."""
import io,json,os,threading,functools
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
from reportlab.lib.units import mm
from reportlab.pdfgen.canvas import Canvas

root=Path(__file__).resolve().parents[1]
w,h=841*mm,594*mm
profile={'type':'hdr-doc-control-project','version':1,'name':'Intake dashboard fixture',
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
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(SimpleHTTPRequestHandler,directory=str(root/'release')))
threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('DCW_CHROMIUM'),args=['--no-sandbox','--disable-dev-shm-usage'])
    errs=[]
    ctx=b.new_context(viewport={'width':1440,'height':1000},accept_downloads=True)
    ctx.add_init_script("""window.showDirectoryPicker=async()=> (await navigator.storage.getDirectory()).getDirectoryHandle('Submission',{create:true});""")
    page=ctx.new_page()
    page.on('pageerror',lambda e:errs.append(str(e)));page.on('dialog',lambda d:d.accept())
    page.goto(f'http://127.0.0.1:{server.server_port}/DC_Wizard.html')
    def write(file):
        page.evaluate("""async ({name,bytes}) => {const folder=await (await navigator.storage.getDirectory()).getDirectoryHandle('Submission',{create:true});const nested=await folder.getDirectoryHandle('Discipline',{create:true});const writer=await (await nested.getFileHandle(name,{create:true})).createWritable();await writer.write(new Uint8Array(bytes));await writer.close();}""",{'name':file['name'],'bytes':list(file['buffer'])})
    write(original);write(other)
    page.locator('#import-profile').set_input_files(dict(name='project.json',mimeType='application/json',buffer=json.dumps(profile).encode()))
    expect(page.locator('#profile-file')).to_contain_text('Intake dashboard fixture')
    page.locator('#step-files').click();page.locator('#open-drawing-manager').click()
    page.locator('#extract-in-batches').uncheck()
    page.locator('#scan-folder-in-app').click()
    expect(page.locator('#status')).to_contain_text('Original folder remembered',timeout=45000)
    close_manager(page)
    page.locator('#scan').click()
    expect(page.locator('#results-summary')).to_contain_text('2 sheets',timeout=30000)
    page.locator('#reviewer-identity-name').fill('Fixture reviewer');page.locator('#reviewer-identity-name').press('Tab')
    page.locator('#review-drawings-tab').click()
    page.locator('#result-rows tr.drawing-summary').first.get_by_role('checkbox').check()
    page.locator('#bulk-confirm').click()
    page.locator('#save-review-now').click()
    expect(page.locator('#review-save-status')).to_contain_text('Saved on this device')
    before=backup(page)
    assert any(row.get('confirmed') for row in before['rows'])
    page.reload();expect(page.locator('#launch-resume')).to_be_visible();page.locator('#launch-resume').click()
    expect(page.locator('#results-summary')).to_contain_text('2 sheets')
    page.locator('#step-files').click()
    expect(page.locator('#reconnect-original-pdfs')).to_have_text('Reconnect saved folder')
    expect(page.locator('#pdf-source-status')).to_contain_text('2 of 2 missing PDFs')
    expect(page.locator('[data-process=load]')).to_contain_text('Original PDF evidence')
    expect(page.locator('[data-process=load]')).to_have_attribute('data-stage','attention')
    if os.environ.get('DCW_GUIDE_WORK'):
        page.locator('#workspace').screenshot(path=Path(os.environ['DCW_GUIDE_WORK'])/'img'/'intake-dashboard-reconnect.jpg',type='jpeg',quality=82)
    write(changed)
    page.locator('#reconnect-original-pdfs').click()
    expect(page.locator('#status')).to_contain_text('1 original PDFs reconnected.',timeout=30000)
    expect(page.locator('#status')).to_contain_text('1 unmatched or unreadable files were not added')
    expect(page.locator('#pdf-source-status')).to_contain_text('1 of 1 missing PDFs')
    expect(page.locator('#drawing-manager')).to_have_count(0)
    write(original)
    page.locator('#reconnect-original-pdfs').click()
    expect(page.locator('#reconnect-original-pdfs')).to_be_hidden(timeout=30000)
    after=backup(page)
    assert len(after['inputs'])==len(after['rows'])==2
    for previous,current in zip(before['rows'],after['rows']):
        assert previous['inputKey']==current['inputKey']
        assert previous['confirmed']==current['confirmed']
        for field,value in previous['values'].items():
            assert all(current['values'][field].get(k)==v for k,v in value.items())
    assert not errs,errs
    b.close()
print('Actual persisted browser directory handle reconnected exact nested files after reload; changed bytes refused, retry succeeded, extracted results and decisions unchanged.')
