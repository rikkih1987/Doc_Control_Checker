"""Exercise the Add PDFs dashboard, explicit preview, recovery and bulk progress."""
import io,json,os
from pathlib import Path
from reportlab.pdfgen.canvas import Canvas
from playwright.sync_api import sync_playwright,expect
root=Path(__file__).resolve().parents[1]
def pdf(num):
    out=io.BytesIO(); c=Canvas(out,pagesize=(500,350))
    c.setFont('Helvetica',16);c.drawString(310,69,num);c.showPage();c.save()
    return {'name':num+'.pdf','mimeType':'application/pdf','buffer':out.getvalue()}
profile={'type':'hdr-doc-control-project','version':1,'name':'Intake dashboard','templates':[{'version':4,'name':'A3','boxes':{'number':{'x':.6,'y':.72,'width':.37,'height':.13}}}],'rules':{'drawingChecks':[{'field':'number','kind':'required'}]}}
files=[pdf(f'A-{i:03d}') for i in range(1,4)]
bad={'name':'invalid.pdf','mimeType':'application/pdf','buffer':b'not a PDF'}
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('DCW_CHROMIUM'),args=['--no-sandbox','--disable-dev-shm-usage'])
    ctx=browser.new_context(viewport={'width':1500,'height':950},accept_downloads=True)
    errors=[]
    def app():
        page=ctx.new_page();page.on('dialog',lambda d:d.accept());page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto((root/'release/DC_Wizard.html').as_uri());return page
    page=app()
    page.locator('#import-profile').set_input_files(dict(name='project.json',mimeType='application/json',buffer=json.dumps(profile).encode()))
    expect(page.locator('#profile-file')).to_contain_text('Intake dashboard')
    page.locator('#step-files').click()
    dash=page.locator('#intake-dashboard');rows=page.locator('#intake-progress-rows')
    expect(dash).to_be_visible();expect(page.locator('#drawing-pdf-viewer')).to_be_hidden()
    expect(page.locator('#intake-dashboard-state')).to_contain_text('Ready to add PDFs')
    # A tall right-hand progress list must not stretch the Help row.
    dash.evaluate("(e)=>e.style.minHeight='1500px'")
    for width in (1500, 1100, 961, 960, 800):
        page.set_viewport_size({'width':width,'height':950})
        for expanded in (False, True):
            page.locator('#step-help').evaluate('(e,v)=>e.open=v',expanded)
            gap=page.evaluate("document.querySelector('.setup').getBoundingClientRect().top-document.querySelector('.step-help').getBoundingClientRect().bottom")
            assert 0<=gap<=20, (width,expanded,gap)
    page.set_viewport_size({'width':1500,'height':950})
    page.locator('#step-help').evaluate('(e)=>e.open=false')
    dash.evaluate("(e)=>e.style.minHeight=''")

    page.locator('#intake-auto-extract').uncheck()
    page.locator('#open-drawing-manager').click()
    expect(page.locator('#extract-in-batches')).not_to_be_checked()
    page.locator('#files').set_input_files(files+[bad])
    manager=page.locator('#drawing-manager')
    expect(manager).to_contain_text('3 PDFs connected',timeout=30000)
    manager.get_by_role('button',name='Done',exact=True).click()
    expect(rows).to_contain_text('A-001.pdf');expect(rows).to_contain_text('invalid.pdf')
    expect(page.locator('#intake-metrics')).to_contain_text('PDFs connected')
    page.locator('#intake-progress-filters [data-intake-filter=skipped]').click()
    expect(rows.locator('tr')).to_have_count(1);expect(rows).to_contain_text('invalid.pdf')
    page.locator('#intake-progress-filters [data-intake-filter=all]').click()
    page.locator('#intake-progress-search').fill('A-002')
    expect(rows.locator('tr')).to_have_count(1);expect(rows).to_contain_text('A-002.pdf')
    rows.get_by_role('button',name='Preview A-002.pdf').click()
    expect(page.locator('#sheet')).to_be_visible(timeout=30000)
    expect(dash).to_be_hidden();page.locator('#intake-close-pdf').click();expect(dash).to_be_visible()
    page.locator('#intake-progress-search').fill('')
    page.locator('#intake-full-progress').click()
    expect(page.locator('#drawing-progress-dialog')).to_be_visible()
    page.locator('#drawing-progress-dialog').get_by_role('button',name='Close').click()
    page.locator('#scan').click()
    expect(page.locator('#results-summary')).to_contain_text('3 sheets',timeout=90000)
    page.locator('#step-files').click()
    expect(dash).to_be_visible();expect(rows).to_contain_text('Extracted')
    if os.environ.get('DCW_GUIDE_WORK'):
        out=Path(os.environ['DCW_GUIDE_WORK'])/'img';out.mkdir(parents=True,exist_ok=True)
        page.locator('#workspace').screenshot(path=out/'intake-dashboard.jpg',type='jpeg',quality=86)
    page.locator('#open-review-recovery').click()
    with page.expect_download() as event:page.locator('#save-session').click()
    backup=Path(event.value.path()).read_bytes()
    cold=app()
    cold.locator('#open-session').set_input_files(dict(name='review.backup.json',mimeType='application/json',buffer=backup))
    expect(cold.locator('#status')).to_contain_text('Review restored')
    cold.locator('#step-files').click()
    expect(cold.locator('#reconnect-original-pdfs')).to_be_visible()
    expect(cold.locator('#intake-progress-rows')).to_contain_text('Needs reconnect')
    expect(cold.locator('#intake-progress-rows')).to_contain_text('Saved extraction')
    if os.environ.get('DCW_GUIDE_WORK'):cold.screenshot(path=out/'intake-reconnect.jpg',type='jpeg',quality=86)
    cold.locator('#reconnect-original-pdfs').click()
    expect(cold.locator('#drawing-manager')).to_be_visible()
    expect(cold.locator('#drawing-manager')).to_contain_text('Reconnect original PDFs only')
    expect(cold.locator('#extract-in-batches')).to_be_disabled()
    unrelated=pdf('OTHER-999')
    cold.locator('#files').set_input_files(files+[unrelated])
    expect(cold.locator('#drawing-manager')).to_contain_text('3 original PDFs reconnected',timeout=30000)
    expect(cold.locator('#drawing-manager')).to_contain_text('1 unmatched or unreadable files were not added')
    cold.locator('#drawing-manager').get_by_role('button',name='Done',exact=True).click()
    expect(cold.locator('#reconnect-original-pdfs')).to_be_hidden()
    expect(cold.locator('#intake-progress-rows')).to_contain_text('Extracted')
    expect(cold.locator('#intake-progress-rows')).to_contain_text('OTHER-999.pdf')
    cold.locator('#intake-progress-filters [data-intake-filter=skipped]').click()
    expect(cold.locator('#intake-progress-rows')).to_contain_text('OTHER-999.pdf')
    cold.locator('#open-drawing-manager').click()
    expect(cold.locator('#extract-in-batches')).to_be_enabled()
    cold.locator('#extract-in-batches').uncheck()
    cold.locator('#files').set_input_files(unrelated)
    expect(cold.locator('#drawing-manager')).to_contain_text('1 PDF connected',timeout=30000)
    cold.locator('#drawing-manager').get_by_role('button',name='Done',exact=True).click()
    expect(cold.locator('#intake-metrics')).to_contain_text('4PDFs connected')
    cold.locator('#intake-progress-filters [data-intake-filter=all]').click()
    expect(cold.locator('#intake-progress-rows tr').filter(has_text='OTHER-999.pdf')).to_have_count(1)
    assert not errors, errors
    browser.close()
print('Dashboard, skip/search, explicit preview, progress dialog, extraction, backup and reconnection passed.')
