"""Actual standalone UI: approve from sheet review, verified metadata and green review status."""
import io,json,os
from pathlib import Path
from reportlab.pdfgen.canvas import Canvas
from playwright.sync_api import sync_playwright,expect
root=Path(__file__).resolve().parents[1]
shots=Path(os.environ.get('DCW_GUIDE_WORK','/tmp/dcw-ui-guide'))/'img'
shots.mkdir(parents=True,exist_ok=True)
W,H=700,500
def box(x,y,w,h):return dict(x=x/W,y=(H-y-h)/H,width=w/W,height=h/H)
custom='field-00000000-0000-4000-8000-000000000001'
profile=dict(type='hdr-doc-control-project',version=1,name='Riverside QA demonstration',templates=[dict(version=4,name='A1 Structural',fields=[
 {'id':'number','label':'Drawing number'},{'id':'title','label':'Drawing title'},{'id':'revision','label':'Revision'},{'id':'status','label':'Status / suitability'},{'id':custom,'label':'Discipline'}],
 boxes=dict(number=box(495,141,190,24),title=box(495,113,190,24),revision=box(495,85,190,24),status=box(495,57,190,24),keyPlanPresence=box(495,6,60,50),northArrow=box(560,6,54,50),titleBlock=box(490,5,200,166),**{custom:box(620,9,66,38)}))],
 rules=dict(drawingChecks=[dict(field='number',kind='unique'),dict(field='title',kind='required'),dict(field='revision',kind='allowed',values=['P03']),dict(field='status',kind='allowed',values=['FOR COORDINATION']),dict(field='keyPlanPresence',kind='exists'),dict(field='northArrow',kind='exists')]))
def pdf(i,rev,has_key=True):
    b=io.BytesIO();c=Canvas(b,pagesize=(W,H));c.setStrokeColorRGB(.25,.35,.36);c.setLineWidth(.4)
    c.rect(10,6,W-20,H-12)
    c.setFont('Helvetica-Bold',16);c.drawString(25,467,'RIVERSIDE WORKS | STRUCTURAL')
    c.setFont('Helvetica',8);c.drawString(25,452,'Foundation plan – illustrative QA fixture')
    for x in range(50,465,60):c.line(x,32,x,430);c.circle(x,437,8);c.drawString(x-2,435,str((x-50)//60+1))
    for y in range(45,432,55):c.line(35,y,475,y);c.circle(26,y,8);c.drawString(23,y-2,chr(65+(y-45)//55))
    c.setLineWidth(1)
    for x in range(50,465,60):
        for y in range(45,432,55):c.rect(x-6,y-6,12,12)
    c.setLineWidth(.5)
    for y in [5,57,85,113,141,171]:c.line(490,y,690,y)
    c.line(490,5,490,171);c.line(690,5,690,171)
    c.setFont('Helvetica',12);c.drawString(501,149,f'A-{i:03}');c.drawString(501,121,'Foundation plan');c.drawString(501,93,rev)
    c.setFont('Helvetica',10);c.drawString(501,65,'FOR COORDINATION');c.drawString(626,21,'STRUCTURAL')
    if has_key:
        c.rect(502,12,45,34);c.rect(509,18,20,18,fill=1)
    c.save()
    return dict(name=f'A-{i:03}.pdf',mimeType='application/pdf',buffer=b.getvalue())

# A blocking revision and a completed uncertain graphic warning are accepted.
# No configured QA check applies to Discipline.
profile['reviewRoster']={'members':[{'id':'alice','name':'Alice Reviewer','role':'reviewer'},{'id':'bob','name':'Bob Reviewer','role':'reviewer'}]}
profile['rules']['drawingChecks']=[c for c in profile['rules']['drawingChecks'] if c['field']!='northArrow']
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('DCW_CHROMIUM'),args=['--no-sandbox','--disable-dev-shm-usage'])
    page=browser.new_page(viewport={'width':1500,'height':1000},accept_downloads=True)
    page.on('dialog',lambda d:d.accept());errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto((root/'release/DC_Wizard.html').as_uri())
    page.locator('#import-profile').set_input_files(dict(name='review.project.json',mimeType='application/json',buffer=json.dumps(profile).encode()))
    expect(page.locator('#profile-file')).to_contain_text('Riverside QA')
    page.locator('#step-files').click();page.locator('#open-drawing-manager').click()
    page.locator('#extract-in-batches').uncheck();page.locator('#files').set_input_files([pdf(1,'P02'),pdf(2,'P03')])
    dlg=page.locator('#drawing-manager');expect(dlg.get_by_text('2 PDFs connected',exact=False)).to_be_visible(timeout=30000)
    dlg.get_by_role('button',name='Done',exact=True).click();page.locator('#scan').click()
    expect(page.locator('#results-summary')).to_contain_text('2 sheets',timeout=30000)
    expect(page.locator('#review-in-progress')).to_be_hidden()
    page.locator('#reviewer-identity-select').select_option('alice')
    page.locator('#reviewer-identity').screenshot(path=shots/'reviewer-identity.jpg',type='jpeg',quality=88)
    page.locator('#review-drawings-tab').click()
    page.locator('#result-rows').get_by_role('button',name='A-001',exact=True).click()
    page.get_by_role('button',name='Open sheet review').click()
    rev=page.locator('[data-inspection-field=revision]')
    expect(rev).to_have_attribute('data-field-qa','blocking')
    rev.locator('.inspector-review-action').click()
    check=page.locator('#check-review');expect(check).to_be_visible()
    expect(page.locator('#workspace')).to_have_attribute('data-step','sheet')
    expect(check.get_by_role('button',name='Approve exception')).to_be_disabled()
    check.locator('textarea').fill('Fixture reviewer approved this blocking revision exception.')
    check.get_by_role('button',name='Approve exception').click()
    expect(check).to_be_hidden()
    expect(rev).to_have_attribute('data-field-qa','pass')
    expect(rev.locator('.inspector-review-action')).to_contain_text('approved exceptions')
    key=page.locator('[data-inspection-field=keyPlanPresence]')
    expect(key).to_have_attribute('data-field-qa','warning')
    key.locator('.inspector-review-action').click()
    expect(check).to_contain_text('Presence could not be confirmed')
    check.locator('textarea').fill('Reviewed mapped graphic area.')
    check.get_by_role('button',name='Approve exception').click()
    expect(check).to_be_hidden()
    expect(key).to_have_attribute('data-field-qa','pass')
    expect(page.locator('#inspection-qa')).to_contain_text('Passed')
    expect(page.locator('#inspection-qa')).to_have_attribute('data-kind','pass')
    meta=page.locator('[data-inspection-field="'+custom+'"]')
    expect(meta).to_contain_text('Metadata · not checked')
    meta.locator('.inspector-review-action').click()
    verification=page.locator('#manual-ocr-dialog');expect(verification.locator('canvas')).to_be_visible(timeout=12000)
    verification.get_by_label('Value read from PDF').fill('STRUCTURAL')
    expect(verification).to_contain_text('Verified by: Alice Reviewer')
    expect(verification.get_by_label('Verified by (your name)')).to_have_count(0)
    verification.screenshot(path=shots/'named-verification.jpg',type='jpeg',quality=87)
    verification.get_by_role('button',name='Verify value').click()
    expect(verification).to_be_hidden()
    expect(meta).to_contain_text('Metadata · verified')
    expect(meta).to_have_attribute('data-field-qa','neutral')
    expect(meta).to_contain_text('Alice Reviewer')
    expect(page.locator('#inspection-qa')).to_have_attribute('data-kind','pass')
    # Reopen the approved finding from its green badge for the audit.
    key.locator('.inspector-review-action').click()
    expect(check).to_have_class(__import__('re').compile('check-approved'))
    expect(check).to_contain_text('Decision · Approved')
    page.locator('#workspace').scroll_into_view_if_needed()
    page.screenshot(path=shots/'sheet-approval-review.jpg',type='jpeg',quality=90)
    page.locator('#next').click()
    expect(page.locator('#preview-name')).to_contain_text('A-002.pdf')
    expect(check).to_be_hidden()
    page.locator('#close-inspector').click()
    row=page.locator('#result-rows tr.drawing-summary').filter(has_text='A-001')
    expect(row).to_contain_text('Passed')
    page.locator('#reviewer-identity-select').select_option('bob')
    page.locator('#result-rows').get_by_role('button',name='A-001',exact=True).click()
    page.get_by_role('button',name='Open sheet review').click()
    meta=page.locator('[data-inspection-field="'+custom+'"]')
    expect(meta).to_contain_text('Alice Reviewer')
    # Actor change must not rewrite prior manual verification or decision.
    with page.expect_download() as dl:
        page.locator('#close-inspector').click()
        page.locator('#open-review-recovery').click()
        page.locator('#save-session').click()
    data=json.loads(Path(dl.value.path()).read_text())
    assert 'Alice Reviewer' in json.dumps(data)
    assert 'Bob Reviewer' not in json.dumps(data.get('rows',[]))
    # Save review commits a real resumable checkpoint, not another download.
    expect(page.locator('#save-review-now')).to_be_enabled()
    page.evaluate("""() => {
      window.originalTransaction = IDBDatabase.prototype.transaction;
      IDBDatabase.prototype.transaction = function(stores,mode,...rest) {
        if(mode==='readwrite')throw new DOMException('Storage unavailable','QuotaExceededError');
        return window.originalTransaction.call(this,stores,mode,...rest);
      };
    }""")
    page.locator('#save-review-now').click()
    expect(page.locator('#review-save-status')).to_have_attribute('data-save-state','error')
    expect(page.locator('#status')).to_contain_text('could not be saved')
    page.evaluate("() => {IDBDatabase.prototype.transaction=window.originalTransaction}")
    page.locator('#save-review-now').click()
    expect(page.locator('#review-save-status')).to_contain_text('Saved on this device')
    if os.environ.get('DCW_GUIDE_WORK'):
        page.locator('#review-save-controls').screenshot(path=shots/'save-review.jpg',type='jpeg',quality=90)
    page.reload()
    expect(page.locator('#launch-resume')).to_be_visible()
    page.locator('#launch-resume').click()
    expect(page.locator('#results-summary')).to_contain_text('2 sheets')
    page.locator('#review-drawings-tab').click()
    expect(page.locator('#result-rows tr.drawing-summary').filter(has_text='A-001')).to_contain_text('Passed')
    assert not errors,errors
    browser.close()
print('Approved blocking and graphical findings pass; manual metadata verification, sheet navigation and register status verified.')
