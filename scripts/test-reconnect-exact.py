"""Standalone intake dashboard, exact reconnect-only and ordinary append regression."""
import io,json,os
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
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('DCW_CHROMIUM'),args=['--no-sandbox','--disable-dev-shm-usage'])
    errs=[]
    def app():
        page=b.new_page(viewport={'width':1440,'height':1000},accept_downloads=True)
        page.on('pageerror',lambda e:errs.append(str(e)));page.on('dialog',lambda d:d.accept())
        page.goto((root/'release/DC_Wizard.html').as_uri());return page
    page=app();page.locator('#import-profile').set_input_files(dict(name='project.json',mimeType='application/json',buffer=json.dumps(profile).encode()))
    expect(page.locator('#profile-file')).to_contain_text('Intake dashboard fixture')
    page.locator('#step-files').click()
    expect(page.locator('#intake-dashboard')).to_be_visible()
    expect(page.locator('#drawing-pdf-viewer')).to_be_hidden()
    expect(page.locator('#intake-progress-empty')).to_contain_text('No drawing references')
    page.locator('#open-drawing-manager').click()
    page.locator('#extract-in-batches').uncheck()
    page.locator('#files').set_input_files(original)
    expect(page.locator('#drawing-manager').get_by_text('1 PDF connected',exact=False)).to_be_visible(timeout=30000)
    close_manager(page)
    expect(page.locator('#intake-progress-rows')).to_contain_text('D-001.pdf')
    expect(page.locator('#drawing-pdf-viewer')).to_be_hidden()
    page.locator('#scan').click()
    expect(page.locator('#results-summary')).to_contain_text('1 sheet',timeout=30000)
    expect(page.locator('#review-in-progress')).to_be_hidden(timeout=30000)
    page.locator('#reviewer-identity-name').fill('Fixture reviewer');page.locator('#reviewer-identity-name').press('Tab')
    page.locator('#review-drawings-tab').click()
    row=page.locator('#result-rows tr.drawing-summary')
    expect(row).to_have_count(1)
    row.get_by_role('checkbox').check()
    page.locator('#bulk-confirm').click()
    saved=backup(page)
    assert len(saved['inputs'])==len(saved['rows'])==1
    assert saved['rows'][0].get('confirmed'),saved['rows'][0]
    cold=app()
    cold.locator('#open-session').set_input_files(dict(name='review.session.json',mimeType='application/json',buffer=json.dumps(saved).encode()))
    expect(cold.locator('#results-summary')).to_contain_text('1 sheet',timeout=30000)
    cold.locator('#step-files').click()
    expect(cold.locator('#reconnect-original-pdfs')).to_be_visible()
    expect(cold.locator('#intake-progress-rows')).to_contain_text('Saved extraction')
    expect(cold.locator('#intake-progress-rows')).to_contain_text('Needs reconnect')
    if os.environ.get('DCW_GUIDE_WORK'):
        cold.locator('#workspace').screenshot(path=Path(os.environ['DCW_GUIDE_WORK'])/'img'/'intake-dashboard-reconnect.jpg',type='jpeg',quality=85)
    cold.locator('#reconnect-original-pdfs').click()
    expect(cold.locator('#drawing-manager')).to_contain_text('Reconnect original PDFs only')
    expect(cold.locator('#extract-in-batches')).to_be_disabled()
    cold.locator('#files').set_input_files([original,other,changed])
    expect(cold.locator('#status')).to_contain_text('1 original PDFs reconnected.',timeout=30000)
    expect(cold.locator('#status')).to_contain_text('2 unmatched or unreadable files were not added')
    close_manager(cold)
    expect(cold.locator('#intake-progress-rows')).to_contain_text('Connected')
    expect(cold.locator('#reconnect-original-pdfs')).to_be_hidden()
    expect(cold.locator('#drawing-pdf-viewer')).to_be_hidden()
    cold.locator('#intake-progress-search').fill('D-001')
    cold.locator('#intake-progress-rows tr').filter(has_text='Connected').get_by_role('button',name='Preview D-001.pdf',exact=True).click()
    expect(cold.locator('#sheet')).to_be_visible(timeout=20000)
    cold.locator('#intake-close-pdf').click()
    expect(cold.locator('#intake-dashboard')).to_be_visible()
    expect(cold.locator('#drawing-pdf-viewer')).to_be_hidden()
    after=backup(cold)
    assert len(after['inputs'])==len(after['rows'])==1
    assert all(after['rows'][0]['confirmed'].get(k)==v for k,v in saved['rows'][0]['confirmed'].items())
    for field,value in saved['rows'][0]['values'].items():
        assert all(after['rows'][0]['values'][field].get(k)==v for k,v in value.items()),field
    cold.locator('#open-drawing-manager').click()
    expect(cold.locator('#extract-in-batches')).to_be_enabled()
    cold.locator('#extract-in-batches').uncheck()
    cold.locator('#files').set_input_files(other)
    expect(cold.locator('#status')).to_contain_text('1 PDF connected',timeout=30000)
    close_manager(cold)
    cold.locator('#intake-progress-search').fill('')
    expect(cold.locator('#intake-progress-rows')).to_contain_text('O-002.pdf')
    assert len(backup(cold)['inputs'])==2
    assert not errs,errs
    b.close()
print('Dashboard initial/restore, exact reconnect-only (unmatched and changed PDF rejected), saved review retained, on-demand preview, generic manager append passed.')
