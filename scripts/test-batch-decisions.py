"""Exercise the batch approval dialog with no pre-selected project reviewer."""
import io,json,os
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
from reportlab.pdfgen.canvas import Canvas
root=Path(__file__).resolve().parents[1]
profile={'type':'hdr-doc-control-project','version':1,'name':'Batch approval fixture',
 'reviewRoster':{'members':[{'id':'alice','name':'Alice Reviewer','role':'reviewer'},{'id':'bob','name':'Bob Reviewer','role':'reviewer'}]},
 'templates':[{'version':4,'name':'Fixture title block','boxes':{
 'number':{'x':.55,'y':.68,'width':.41,'height':.08},'revision':{'x':.55,'y':.78,'width':.41,'height':.08}}}],
 'rules':{'drawingChecks':[{'field':'revision','kind':'allowed','values':['P03']}]}}
def pdf(n,revision):
    data=io.BytesIO();doc=Canvas(data,pagesize=(500,350))
    doc.setFont('Helvetica',15);doc.drawString(302,93,n);doc.drawString(302,59,revision)
    doc.save();return dict(name=n+'.pdf',mimeType='application/pdf',buffer=data.getvalue())
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('DCW_CHROMIUM'),args=['--no-sandbox','--disable-dev-shm-usage'])
    page=browser.new_page(viewport={'width':1500,'height':1000},accept_downloads=True)
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('dialog',lambda d:d.accept())
    page.goto(Path(os.environ.get('DCW_HTML',root/'release/DC_Wizard.html')).as_uri())
    page.locator('#import-profile').set_input_files(dict(name='fixture.json',mimeType='application/json',buffer=json.dumps(profile).encode()))
    expect(page.locator('#profile-file')).to_contain_text('Batch approval fixture')
    page.locator('#step-files').click();page.locator('#open-drawing-manager').click()
    page.locator('#extract-in-batches').uncheck()
    page.locator('#files').set_input_files([pdf('A-001','P01'),pdf('A-002','P01'),pdf('A-003','P02')])
    manager=page.locator('#drawing-manager')
    expect(manager.get_by_text('3 PDFs connected',exact=False)).to_be_visible(timeout=30000)
    manager.get_by_role('button',name='Done',exact=True).click();page.locator('#scan').click()
    expect(page.locator('#results-summary')).to_contain_text('3 sheets',timeout=30000)
    identity=page.locator('#reviewer-identity-select')
    expect(identity).to_have_value('')
    page.locator('#review-issues-tab').click()
    page.locator('#review-issue-rows').get_by_role('button',name='A-001',exact=True).click()
    page.locator('#check-review').get_by_role('button',name='Review all similar…').click()
    dlg=page.locator('#review-bulk-dialog')
    expect(dlg).to_contain_text('2 issues on 2 sheets')
    dlg.locator('#review-bulk-outcome').select_option('approve')
    dlg.locator('#review-bulk-reason').fill('Approved, verified requirement from project lead.')
    dlg.locator('#review-bulk-apply').click()
    expect(dlg).to_be_visible()
    if os.environ.get('DCW_REPRO')=='1':
        expect(page.locator('#status')).to_contain_text('Choose your name')
        assert not errors, errors
        print('Reproduced: approval remained open and missing reviewer message was outside modal.')
        browser.close()
    else:
        expect(dlg.locator('#review-bulk-status')).to_contain_text('Choose your name')
        dlg.locator('#review-bulk-reviewer select').select_option('alice')
        if os.environ.get('DCW_GUIDE_WORK'):
            shots=Path(os.environ['DCW_GUIDE_WORK'])/'img';shots.mkdir(parents=True,exist_ok=True)
            dlg.screenshot(path=shots/'batch-decisions.jpg',type='jpeg',quality=86)
        dlg.locator('#review-bulk-apply').click()
        expect(dlg).to_be_hidden()
        expect(identity).to_have_value('alice')
        expect(page.locator('#review-issue-rows')).not_to_contain_text('A-001')
        expect(page.locator('#review-issue-rows')).not_to_contain_text('A-002')
        expect(page.locator('#review-issue-rows')).to_contain_text('A-003')
        page.locator('#review-drawings-tab').click()
        for name in ['A-001','A-002']:
            expect(page.locator('#result-rows tr.drawing-summary').filter(has_text=name)).to_contain_text('Passed')
        expect(page.locator('#result-rows tr.drawing-summary').filter(has_text='A-003')).to_contain_text('Blocking')
        # Clear the current identity and approve the remaining issue directly.
        identity.select_option('')
        page.locator('#review-issues-tab').click()
        page.locator('#review-issue-rows').get_by_role('button',name='A-003',exact=True).click()
        check=page.locator('#check-review')
        check.locator('textarea').fill('Reviewed and accepted separately.')
        check.get_by_role('button',name='Approve exception').click()
        expect(check.locator('.decision-save-error')).to_contain_text('Choose your name')
        check.locator('.decision-reviewer select').select_option('bob')
        check.get_by_role('button',name='Approve exception').click()
        expect(identity).to_have_value('bob')
        page.locator('#review-drawings-tab').click()
        expect(page.locator('#result-rows tr.drawing-summary').filter(has_text='A-003')).to_contain_text('Passed')
        assert not errors,errors
        print('Batch approval correctly captures reviewer and applies only the previewed two findings.')
        browser.close()
