"""Manual title-block assignment across re-extraction, backup/reopen, reset and replacement."""
import io, json, os
from pathlib import Path
from playwright.sync_api import expect, sync_playwright
from reportlab.lib.units import mm
from reportlab.pdfgen.canvas import Canvas

root=Path(__file__).resolve().parents[1]
w,h=841*mm,594*mm
left={'x':.1,'y':.84,'width':.3,'height':.1}
right={'x':.6,'y':.84,'width':.3,'height':.1}
def layout(name,box,recognition):
    return {'version':4,'name':name,'size':{'width':w,'height':h},'sheetFormat':'A1',
            'boxes':{'number':box},'recognition':recognition}
profile={'type':'hdr-doc-control-project','version':1,'name':'Manual layout fixture',
    'templates':[layout('Default',left,[]),layout('Civils',right,[{'source':'filename','value':'C-'}])],
    'rules':{'drawingChecks':[{'field':'number','kind':'mask','values':['@-###']}]}}
def pdf(right_value='C-001'):
    out=io.BytesIO();c=Canvas(out,pagesize=(w,h));c.setFont('Helvetica-Bold',45)
    c.drawString(.15*w,.1*h,'D-001');c.drawString(.65*w,.1*h,right_value);c.save()
    return dict(name='C-001.pdf',mimeType='application/pdf',buffer=out.getvalue())
original=pdf()
corrected=pdf('D-001')
def backup(page):
    page.locator('#open-review-recovery').click()
    with page.expect_download() as d:page.locator('#save-session').click()
    return json.loads(Path(d.value.path()).read_text())
def open_profile(page):
    page.locator('#import-profile').set_input_files(dict(name='project.json',mimeType='application/json',buffer=json.dumps(profile).encode()))
    expect(page.locator('#profile-file')).to_contain_text('Manual layout fixture')
def connect(page,file):
    page.locator('#step-files').click()
    page.locator('#open-drawing-manager').click()
    page.locator('#extract-in-batches').uncheck()
    page.locator('#files').set_input_files(file)
    manager=page.locator('#drawing-manager')
    expect(manager.get_by_text('1 PDF connected',exact=False)).to_be_visible(timeout=30000)
    manager.get_by_role('button',name='Done',exact=True).click()
def wait_for_row(page,layout_name,number):
    expect(page.locator('#results-summary')).to_contain_text('1 sheet',timeout=30000)
    expect(page.locator('#review-in-progress')).to_be_hidden(timeout=30000)
    page.locator('#review-drawings-tab').click()
    row=page.locator('#result-rows tr.drawing-summary')
    expect(row).to_have_count(1)
    expect(row).to_contain_text(layout_name)
    expect(row.get_by_role('button',name=number,exact=True)).to_be_visible()
    return row
def assign(page):
    row=wait_for_row(page,'Civils','C-001')
    row.get_by_role('checkbox').check()
    page.locator('#bulk-template').select_option(label='Default')
    page.locator('#bulk-extract').click()
    wait_for_row(page,'Default','D-001')
def rescan(page):
    page.locator('#step-files').click()
    page.locator('#rescan').click()
    wait_for_row(page,'Default','D-001')

with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('DCW_CHROMIUM'),args=['--no-sandbox','--disable-dev-shm-usage'])
    errors=[]
    def app():
        page=b.new_page(viewport={'width':1440,'height':1000},accept_downloads=True)
        page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept())
        page.goto((root/'release/DC_Wizard.html').as_uri())
        return page
    page=app();open_profile(page);connect(page,original);page.locator('#scan').click()
    assign(page);rescan(page)
    saved=backup(page)
    marker=saved['rows'][0]['layoutRecognition']['assignment']
    assert marker=={'name':'Default','hash':saved['inputs'][0]['hash'],'number':1}
    cold=app()
    cold.locator('#open-session').set_input_files(dict(name='review.session.json',mimeType='application/json',buffer=json.dumps(saved).encode()))
    wait_for_row(cold,'Default','D-001');connect(cold,original);cold.locator('#rescan').click()
    row=wait_for_row(cold,'Default','D-001')
    assert backup(cold)['rows'][0]['layoutRecognition']['assignment']==marker
    row.get_by_role('button',name='D-001',exact=True).click()
    cold.get_by_role('button',name='Open sheet review').click()
    expect(cold.locator('.inspection-layout')).to_contain_text('Manual choice')
    if os.environ.get('DCW_GUIDE_WORK'):
        cold.locator('.inspection-layout').screenshot(path=Path(os.environ['DCW_GUIDE_WORK'])/'img'/'manual-layout.jpg',type='jpeg',quality=90)
    cold.get_by_role('button',name='Use automatic layout recognition').click()
    wait_for_row(cold,'Civils','C-001')
    assert backup(cold)['rows'][0]['layoutRecognition']['why']=='matched'
    assign(cold)
    cold.locator('#review-submission-tab').click()
    cold.locator('#upload-corrected-review').click()
    dlg=cold.locator('#corrected-drawings-dialog')
    dlg.get_by_label('Reviewed by').fill('Test Reviewer')
    dlg.locator('#corrected-pdf-files').set_input_files(corrected)
    expect(dlg.get_by_role('button',name='Replace & recheck')).to_be_enabled(timeout=30000)
    dlg.get_by_role('button',name='Replace & recheck').click()
    expect(dlg).to_be_hidden(timeout=30000)
    wait_for_row(cold,'Civils','D-001')
    after=backup(cold)
    assert after['rows'][0]['layoutRecognition']['why']=='matched'
    assert 'assignment' not in after['rows'][0]['layoutRecognition']
    assert after['inputs'][0]['hash']!=marker['hash']
    fresh=app();open_profile(fresh);connect(fresh,original);fresh.locator('#scan').click()
    wait_for_row(fresh,'Civils','C-001')
    assert not errors,errors
    b.close()
print('Manual layout persisted on rescan/reconnect/backup, explicit automatic reset worked, replacement and fresh submission did not inherit it.')
