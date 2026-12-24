"""A mixed A1 submission: specialist recognition, rule-free fallback, and safe unknown."""
import io, json, os
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
from reportlab.lib.units import mm
from reportlab.pdfgen.canvas import Canvas

root=Path(__file__).resolve().parents[1]
w,h=841*mm,594*mm
label={'x':.67,'y':.67,'width':.30,'height':.12}
default={'x':.12,'y':.84,'width':.27,'height':.12}
civil={'x':.67,'y':.84,'width':.30,'height':.12}
def layout(name,box,recognition=[]):
    return {'name':name,'version':4,'size':{'width':w,'height':h},'sheetFormat':'A1','boxes':{'number':box},'recognition':recognition}
profile={'type':'hdr-doc-control-project','version':1,'name':'Mixed title blocks',
         'templates':[layout('Default',default),layout('Civils',civil,[{'source':'area','value':'CIVILS','box':label}])],
         'rules':{'drawingChecks':[{'field':'number','kind':'mask','values':['@-###']}]}}
def pdf(name,specialist=False,unknown=False):
    out=io.BytesIO();c=Canvas(out,pagesize=(w,h));c.setFont('Helvetica-Bold',45)
    c.drawString(w*(.70 if specialist else .15),h*.08,name)
    if not unknown:c.drawString(w*.70,h*.23,'CIVILS' if specialist else 'STANDARD')
    c.save();return dict(name=name+'.pdf',mimeType='application/pdf',buffer=out.getvalue())

with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('DCW_CHROMIUM'),args=['--no-sandbox','--disable-dev-shm-usage'])
    page=b.new_page(viewport={'width':1440,'height':1000},accept_downloads=True)
    page.add_init_script("Object.defineProperty(window,'showSaveFilePicker',{value:undefined});")
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept())
    page.goto((root/'release/DC_Wizard.html').as_uri())
    page.locator('#import-profile').set_input_files(dict(name='project.json',mimeType='application/json',buffer=json.dumps(profile).encode()))
    expect(page.locator('#profile-file')).to_contain_text('Mixed title blocks')
    page.locator('#step-template').click()
    expect(page.locator('#layout-recognition-status')).to_contain_text('default')
    expect(page.locator('#saved-templates')).to_be_hidden()
    defaultCard=page.locator('#saved-layout-list').get_by_role('button',name='Edit layout Default',exact=True)
    civilCard=page.locator('#saved-layout-list').get_by_role('button',name='Edit layout Civils',exact=True)
    expect(defaultCard).to_contain_text('Default (auto)')
    page.locator('#set-default-layout').click()
    expect(defaultCard).to_contain_text('Default')
    expect(defaultCard).not_to_contain_text('Default (auto)')
    expect(page.locator('#set-default-layout')).to_have_text('Clear default')
    expect(defaultCard).to_contain_text('Editing')
    civilCard.click()
    expect(civilCard).to_contain_text('Editing')
    expect(civilCard).to_contain_text('Area: CIVILS')
    expect(page.locator('#set-default-layout')).to_have_text('Set as default')
    defaultCard.click()
    expect(page.locator('#set-default-layout')).to_have_text('Clear default')
    with page.expect_download() as saved_event:page.locator('#save-profile').click()
    saved=json.loads(Path(saved_event.value.path()).read_text())
    assert {layout['name']:layout.get('defaultLayout',False) for layout in saved['templates']}=={'Default':True,'Civils':False}
    page.locator('#import-profile').set_input_files(dict(name='saved.json',mimeType='application/json',buffer=json.dumps(saved).encode()))
    expect(defaultCard).to_contain_text('Default')
    expect(page.locator('#set-default-layout')).to_have_text('Clear default')
    if os.environ.get('DCW_GUIDE_WORK'):
        out=Path(os.environ['DCW_GUIDE_WORK'])/'img';out.mkdir(parents=True,exist_ok=True)
        page.locator('#saved-layout-list').screenshot(path=out/'explicit-default-layout.jpg',type='jpeg',quality=90)
    page.locator('#open-profile-preflight').click()
    pre=page.locator('#profile-preflight-dialog')
    expect(pre.locator('#profile-preflight-summary')).to_contain_text('0 check/layout combinations need mapping')
    expect(pre.get_by_text('Layouts that may be hard to tell apart')).to_have_count(0)
    first,second,third=pdf('S-001'),pdf('C-002',True),pdf('X-003',unknown=True)
    pre.locator('#preflight-pdfs').set_input_files([first,second])
    pre.get_by_label('Expected layout',exact=True).nth(0).select_option('Default')
    pre.get_by_label('Expected layout',exact=True).nth(1).select_option('Civils')
    for i in range(2):pre.get_by_label('Expected outcome',exact=True).nth(i).select_option('pass')
    pre.get_by_role('button',name='Run sample tests').click()
    expect(pre.locator('#preflight-results').get_by_text('As expected',exact=False)).to_have_count(2,timeout=30000)
    expect(pre.locator('#preflight-results')).to_contain_text('Default layout selected')
    if os.environ.get('DCW_GUIDE_WORK'):
        out=Path(os.environ['DCW_GUIDE_WORK'])/'img'
        pre.locator('#preflight-results').screenshot(path=out/'layout-preflight.jpg',type='jpeg',quality=90)
    pre.get_by_role('button',name='Done',exact=True).click()
    page.locator('#step-files').click()
    page.locator('#open-drawing-manager').click()
    page.locator('#extract-in-batches').uncheck()
    page.locator('#files').set_input_files([first,second,third])
    manager=page.locator('#drawing-manager')
    expect(manager).to_contain_text('3 PDFs connected',timeout=30000)
    manager.get_by_role('button',name='Done',exact=True).click()
    page.locator('#scan').click()
    expect(page.locator('#results-summary')).to_contain_text('3 sheets',timeout=90000)
    page.locator('#review-issues-tab').click()
    page.locator('#review-template').select_option('Unassigned')
    page.locator('#quick-review').click()
    expect(page.locator('#review-quick-note')).to_contain_text('1 filtered issue')
    expect(page.locator('#review-quick-layout-note')).to_contain_text('dependent check')
    expect(page.locator('#check-review')).to_contain_text('Assign the title block layout')
    expect(page.locator('#check-review').get_by_role('button',name='Approve exception')).to_be_disabled()
    page.locator('#review-quick-unassigned').click()
    expect(page.locator('#review-drawings-tab')).to_have_attribute('aria-pressed','true')
    expect(page.locator('#review-template')).to_have_value('Unassigned')
    page.locator('#review-template').select_option('')
    rows=page.locator('#result-rows tr.drawing-summary')
    expect(rows.filter(has_text='S-001.pdf')).to_contain_text('Default')
    expect(rows.filter(has_text='S-001.pdf')).to_contain_text('Passed')
    expect(rows.filter(has_text='C-002.pdf')).to_contain_text('Civils')
    expect(rows.filter(has_text='C-002.pdf')).to_contain_text('Passed')
    expect(rows.filter(has_text='X-003.pdf')).to_contain_text('Needs layout',timeout=90000)
    expect(page.locator('#review-layout-attention-title')).to_contain_text('1 drawing needs a title block layout')
    page.locator('#show-unassigned-layouts').click()
    expect(rows).to_have_count(1)
    expect(rows.first).to_contain_text('X-003.pdf')
    expect(page.locator('#review-template')).to_have_value('Unassigned')
    page.locator('#review-template').select_option('')
    rows.filter(has_text='S-001.pdf').get_by_role('button',name='Show details',exact=False).click()
    expect(page.locator('.drawing-detail-row')).to_contain_text('Default layout selected')
    assert not errors,errors
    b.close()
print('Default and Civils use DIFFERENT mapped capture areas on same-size A1s; blank clue stays Needs layout.')
