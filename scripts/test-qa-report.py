"""Exercise the exported HTML with actual mapped PDF crops in Chromium."""
import io
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import expect, sync_playwright
from reportlab.pdfgen.canvas import Canvas

root=Path(__file__).resolve().parents[1]
profile={'type':'hdr-doc-control-profile','version':1,'name':'Riverside QA', 'templates':[
   {'version':4,'name':'Test title block','boxes':{
      'number':{'x':.55,'y':.68,'width':.41,'height':.08},
      'revision':{'x':.55,'y':.78,'width':.41,'height':.08},
      'title':{'x':.55,'y':.07,'width':.41,'height':.08}}}
], 'rules':{'drawingChecks':[{'field':'number','kind':'unique'},
    {'field':'revision','kind':'allowed','values':['P03']},
    {'field':'filename','kind':'filenameNumber'},
    {'field':'title','kind':'allowed','values':['FOUNDATION PLAN']+['LONG VALID DRAWING TITLE '+str(i)+' - EXAMPLE CONSTRUCTION AREA AND DISCIPLINE' for i in range(40)]}]}}

def pdf(name,number,rev):
    buf=io.BytesIO(); c=Canvas(buf,pagesize=(500,350))
    c.setFont('Helvetica',15)
    c.drawString(302,318,'Foundation plan')
    c.drawString(302,93,number)
    c.drawString(302,59,rev)
    c.save()
    return dict(name=name,mimeType='application/pdf',buffer=buf.getvalue())

def download(page,button,folder):
    if button.get_attribute('id')=='export-qa-report':
        button.click();button=page.locator('#qa-export-save')
    with page.expect_download() as event: button.click()
    dest=Path(folder)/event.value.suggested_filename
    event.value.save_as(dest)
    return dest

def open_report(ctx,f):
    page=ctx.new_page()
    errors=[]
    external=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('request',lambda r:external.append(r.url) if r.url.startswith(('http:','https:')) else None)
    page.goto(f.as_uri())
    expect(page.locator('#report-meta')).to_contain_text('Riverside QA')
    assert not errors and not external,(errors,external)
    return page

with TemporaryDirectory() as folder,sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('DCW_CHROMIUM'),args=['--no-sandbox','--disable-dev-shm-usage'])
    ctx=browser.new_context(accept_downloads=True,viewport={'width':1500,'height':1000})
    app=ctx.new_page()
    app.on('dialog',lambda d:d.accept())
    app.goto((root/'release/DC_Wizard.html').as_uri())
    app.locator('#import-profile').set_input_files(dict(name='qa.profile.json',mimeType='application/json',buffer=json.dumps(profile).encode()))
    expect(app.locator('#profile-file')).to_contain_text('Riverside QA')
    app.locator('#step-files').click()
    app.get_by_role('button',name='Manage drawings',exact=True).click()
    app.locator('#extract-in-batches').uncheck()
    app.locator('#files').set_input_files([pdf('A-001.pdf','A-001','P02'),pdf('A-002.pdf','A-002','P03'),pdf('typo.pdf','A-003','P03'),
      dict(name='bad.pdf',mimeType='application/pdf',buffer=b'broken')])
    dlg=app.locator('#drawing-manager')
    expect(dlg.get_by_text('3 PDFs connected',exact=False)).to_be_visible()
    dlg.get_by_role('button',name='Done',exact=True).click()
    app.locator('#scan').click()
    expect(app.locator('#results-summary')).to_contain_text('3 sheets',timeout=30000)
    expect(app.locator('#export-qa-report')).to_be_enabled()
    assert app.get_by_role('button',name='Export Excel',exact=True).count()==0
    app.locator('#review-submission-tab').click()
    f=download(app,app.locator('#export-qa-report'),folder)
    assert f.suffix=='.html'
    report=open_report(ctx,f)
    expect(report.locator('#metric-total')).to_have_text('3')
    expect(report.locator('#metric-failed')).to_have_text('2')
    expect(report.locator('#metric-passed')).to_have_text('1')
    expect(report.locator('#coverage-warning')).to_be_visible()
    expect(report.locator('#shown')).to_have_text('2 drawings')
    expect(report.locator('#evidence-panel')).to_be_hidden()
    expect(report.locator('#action-mode')).to_have_count(0)
    report.locator('#toggle-evidence').click()
    expect(report.locator('#details')).to_contain_text('P02')
    expect(report.locator('#details')).to_contain_text('P03')
    image=report.locator('#details img').first
    expect(image).to_be_visible()
    if os.environ.get('DCW_GUIDE_WORK'):
        images=Path(os.environ['DCW_GUIDE_WORK'])/'img'
        images.mkdir(parents=True,exist_ok=True)
        report.screenshot(path=images/'qa-report.jpg',type='jpeg',quality=83)
    assert image.evaluate("(img) => img.naturalWidth > 500 && img.currentSrc.startsWith('data:image/jpeg;base64,')")
    report.locator('[data-filter=pass]').click()
    expect(report.locator('#shown')).to_have_text('1 drawing')
    expect(report.locator('#details')).to_contain_text('A-002')
    expect(report.locator('#details img')).to_have_count(0)
    report.locator('#close-evidence').click()
    report.locator('[data-filter=all]').click()
    expect(report.locator('.matrix tbody tr')).to_have_count(3)
    assert 'LONG VALID DRAWING TITLE' not in report.locator('.matrix thead').inner_text()
    title_header=report.locator('.matrix thead th').filter(has_text='Drawing title')
    assert len(title_header.get_attribute('title'))>200
    assert title_header.bounding_box()['width']<250
    report.locator('#column-picker summary').click()
    report.locator('#column-options input[data-column="3"]').uncheck()
    expect(title_header).to_have_count(0)
    report.locator('#show-all-columns').click()
    expect(title_header).to_have_count(1)
    report.locator('#column-picker summary').click()
    report.locator('.matrix tbody tr').filter(has_text='A-001').get_by_role('button',name='Revision — Failed — A-001').click()
    expect(report.locator('#evidence-panel')).to_be_visible()
    expect(report.locator('#details')).to_contain_text('Full rule')
    report.locator('#search').fill('A-003')
    expect(report.locator('.matrix tbody tr')).to_have_count(1)
    expect(report.locator('#details')).to_contain_text('Source PDF filename')
    expect(report.locator('#details')).to_contain_text('typo.pdf')
    expect(report.locator('#report-comparison')).to_contain_text('Not configured')
    # Text-only and email handoff save the complete HTML without silently sending.
    app.locator('#export-qa-report').click()
    app.locator('#qa-export-evidence').select_option('none')
    app.locator('#qa-export-filename').fill('quick-report')
    app.locator('#qa-export-dialog summary').filter(has_text='Email draft').click()
    app.locator('#qa-email-to').fill('qa+review@example.com')
    app.locator('#qa-email-subject').fill('Vandelay QA · drawing checks')
    app.locator('#qa-email-body').fill('Please review the attached QA report.')
    with app.expect_download() as email_export:app.locator('#qa-export-email').click()
    assert email_export.value.suggested_filename=='quick-report.html'
    expect(app.locator('#qa-export-mail-draft')).to_have_attribute('href',__import__('re').compile('^mailto:'))
    expect(app.locator('#qa-export-dialog')).to_contain_text('No email has been sent')
    email_path=Path(folder)/'quick-report.html';email_export.value.save_as(email_path)
    from email import policy
    from email.parser import BytesParser
    with app.expect_download() as draft_export:app.locator('#qa-export-email-file').click()
    assert draft_export.value.suggested_filename=='quick-report.eml'
    eml=BytesParser(policy=policy.default).parsebytes(Path(draft_export.value.path()).read_bytes())
    assert eml['To']=='qa+review@example.com' and eml['Subject']=='Vandelay QA · drawing checks' and eml['X-Unsent']=='1'
    assert eml.get_body(preferencelist=('plain',)).get_content()=='Please review the attached QA report.'
    attachment=list(eml.iter_attachments())[0]
    assert attachment.get_filename()=='quick-report.html' and attachment.get_payload(decode=True)==email_path.read_bytes()
    assert app.locator('#qa-export-mail-draft').get_attribute('href').startswith('mailto:qa%2Breview@example.com?subject=')
    if os.environ.get('DCW_GUIDE_WORK'):
        app.locator('#qa-export-dialog').screenshot(path=Path(os.environ['DCW_GUIDE_WORK'])/'img/qa-email-draft.jpg',type='jpeg',quality=85)
    email_report=open_report(ctx,email_path)
    expect(email_report.locator('#metric-total')).to_have_text('3')
    expect(email_report.locator('#evidence-summary')).to_contain_text('0 crops')
    app.locator('#qa-export-dialog').get_by_role('button',name='Close',exact=True).click()
    app.locator('#step-compare').click()

    app.locator('#previous-register').set_input_files(dict(name='reference.csv',mimeType='text/csv',buffer=
        b'Drawing number,Revision\nA-001,P02\nA-002,P04\nA-003,P03\n'))
    expect(app.locator('#compare-source')).to_contain_text('Read')
    app.locator('#step-review').click()
    expect(app.locator('#review-register-check-status')).to_contain_text('Optional')
    app.locator('#review-submission-tab').click()
    preview=open_report(ctx,download(app,app.locator('#export-qa-report'),folder))
    expect(preview.locator('#report-comparison')).to_contain_text('Optional')
    preview.locator('[data-filter=register-differences]').click()
    expect(preview.locator('#details')).to_contain_text('A-002')
    expect(preview.locator('#details')).to_contain_text('P04')
    expect(preview.locator('#metric-passed')).to_have_text('1')
    app.locator('#review-submission-tab').click()
    csv=download(app,app.locator('#export-csv'),folder)
    assert csv.suffix=='.csv' and 'A-001' in csv.read_text(encoding='utf-8-sig')
    app.locator('#open-review-recovery').click()
    backup=download(app,app.locator('#save-session'),folder)
    cold=browser.new_page(accept_downloads=True)
    cold.on('dialog',lambda d:d.accept())
    cold.goto((root/'release/DC_Wizard.html').as_uri())
    cold.locator('#open-session').set_input_files(backup)
    expect(cold.locator('#results-summary')).to_contain_text('3 sheets',timeout=20000)
    cold.locator('#review-submission-tab').click()
    no_pdf=download(cold,cold.locator('#export-qa-report'),folder)
    disconnected=open_report(ctx,no_pdf)
    expect(disconnected.locator('#details')).to_contain_text('Source PDF was not connected at export')
    expect(disconnected.locator('#details img')).to_have_count(0)
    # Approved exceptions count as accepted passes, without losing their audit.
    app.locator('#review-issues-tab').click()
    app.locator('#review-issue-rows').get_by_role('button',name='A-001',exact=True).click()
    check=app.locator('#check-review');check.locator('textarea').fill('Authorised project exception.')
    if check.locator('.decision-reviewer input').count():check.locator('.decision-reviewer input').fill('QA fixture reviewer')
    check.get_by_role('button',name='Approve exception').click()
    app.locator('#review-submission-tab').click()
    app.locator('#export-qa-report').click()
    app.locator('#qa-export-evidence').select_option('all')
    approved_report=open_report(ctx,download(app,app.locator('#qa-export-save'),folder))
    expect(approved_report.locator('#metric-passed')).to_have_text('2')
    approved_report.locator('[data-filter=exception]').click()
    expect(approved_report.locator('#shown')).to_have_text('1 drawing')
    expect(approved_report.locator('#details')).to_contain_text('Authorised project exception.')
    browser.close()
print('QA HTML, actual PDF crop, filter/matrix, missing coverage, CSV and disconnected evidence passed.')
