"""Actual standalone UI: reject closes check but retains blockers, field status
colours; prev/next traverses filtered sheets including single-page files."""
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
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('DCW_CHROMIUM'),args=['--no-sandbox','--disable-dev-shm-usage'])
    page=browser.new_page(viewport={'width':1500,'height':1000},accept_downloads=True)
    page.on('dialog',lambda d:d.accept());errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto((root/'release/DC_Wizard.html').as_uri())
    page.locator('#import-profile').set_input_files(dict(name='review.project.json',mimeType='application/json',buffer=json.dumps(profile).encode()))
    expect(page.locator('#profile-file')).to_contain_text('Riverside QA')
    page.locator('#step-files').click();page.locator('#open-drawing-manager').click()
    page.locator('#extract-in-batches').uncheck();page.locator('#files').set_input_files([pdf(1,'P02'),pdf(2,'P03'),pdf(3,'P03')])
    dlg=page.locator('#drawing-manager');expect(dlg.get_by_text('3 PDFs connected',exact=False)).to_be_visible(timeout=30000)
    dlg.get_by_role('button',name='Done',exact=True).click();page.locator('#scan').click()
    expect(page.locator('#results-summary')).to_contain_text('3 sheets',timeout=30000)
    expect(page.locator('#review-in-progress')).to_be_hidden()
    page.locator('#review-issues-tab').click()
    issues=page.locator('#review-issue-rows')
    row=issues.locator('tr').filter(has_text='A-001').filter(has_text='P02').first
    row.get_by_role('button',name='A-001',exact=True).click()
    check=page.locator('#check-review');expect(check).to_be_visible()
    check.locator('textarea').fill('Wrong revision – return corrected PDF')
    check.get_by_role('button',name='Reject',exact=True).click()
    expect(check).to_be_hidden()
    expect(issues.locator('tr.qa-rejected')).to_contain_text('Rejected')
    assert 'rgb(252, 232, 235)' in issues.locator('tr.qa-rejected td').first.evaluate("(el)=>getComputedStyle(el).backgroundColor")
    page.locator('#workspace').scroll_into_view_if_needed()
    page.screenshot(path=shots/'review-rejected.jpg',type='jpeg',quality=90)
    page.locator('#review-drawings-tab').click()
    grid=page.locator('#result-rows');expect(grid.locator('tr.qa-rejected')).to_contain_text('A-001')
    rz=grid.locator('tr.qa-rejected')
    expect(rz.locator('[data-field-qa=blocking]')).to_contain_text('P02')
    expect(rz.locator('[data-field-qa=pass]').first).to_contain_text('A-001')
    grid.locator('tr').filter(has_text='A-001').get_by_role('button',name='A-001',exact=True).click()
    page.locator('#workspace').scroll_into_view_if_needed()
    page.screenshot(path=shots/'review-coloured-grid.jpg',type='jpeg',quality=90)
    page.get_by_role('button',name='Open sheet review').click()
    expect(page.locator('#page-number')).to_have_text('1 of 3 sheets')
    expect(page.locator('#inspection-body [data-inspection-field=revision]')).to_have_attribute('data-field-qa','blocking')
    expect(page.locator('#inspection-body [data-inspection-field=number]')).to_have_attribute('data-field-qa','pass')
    expect(page.locator('#inspection-body [data-inspection-field=keyPlanPresence]')).to_have_attribute('data-field-qa','warning')
    expect(page.locator('#inspection-body [data-inspection-field="'+custom+'"]')).to_have_attribute('data-field-qa','neutral')
    expect(page.locator('#prev')).to_be_disabled()
    expect(page.locator('#sheet')).to_be_visible(timeout=15000)
    page.locator('#workspace').scroll_into_view_if_needed()
    page.screenshot(path=shots/'sheet-review-compact.jpg',type='jpeg',quality=90)
    page.locator('#next').click()
    expect(page.locator('#page-number')).to_have_text('2 of 3 sheets')
    expect(page.locator('#preview-name')).to_contain_text('A-002.pdf')
    expect(page.locator('#inspection-body [data-inspection-field=revision]')).to_have_attribute('data-field-qa','pass')
    page.locator('#prev').click();expect(page.locator('#page-number')).to_have_text('1 of 3 sheets')
    page.locator('#close-inspector').click();expect(page.locator('#review-drawings-tab')).to_be_visible()
    # Grid filters survive the sheet transition and drive the navigation scope.
    page.locator('#review-search').fill('A-002');page.locator('#review-drawings-tab').click()
    expect(grid.locator('tr.drawing-summary')).to_have_count(1)
    grid.get_by_role('button',name='A-002',exact=True).click()
    page.get_by_role('button',name='Open sheet review').click()
    expect(page.locator('#page-number')).to_have_text('1 of 1 sheets')
    expect(page.locator('#prev')).to_be_disabled();expect(page.locator('#next')).to_be_disabled()
    page.locator('#close-inspector').click();expect(page.locator('#review-search')).to_have_value('A-002')
    assert not errors,errors
    browser.close()
print('Rejection closes check yet retains blocker, coloured register and field states, sheet navigation across separate PDFs passed.')
