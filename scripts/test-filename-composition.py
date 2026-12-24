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
    {'field':'filename','kind':'filenameNumber'}]}}

def pdf(name,number,rev):
    buf=io.BytesIO(); c=Canvas(buf,pagesize=(500,350))
    c.setFont('Helvetica',15)
    c.drawString(302,318,'Foundation plan')
    c.drawString(302,93,number)
    c.drawString(302,59,rev)
    c.save()
    return dict(name=name,mimeType='application/pdf',buffer=buf.getvalue())

def download(page,button,folder):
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
    ctx=browser.new_context(accept_downloads=True)
    app=ctx.new_page()
    app.on('dialog',lambda d:d.accept())
    app.goto((root/'release/DC_Wizard.html').as_uri())
    profile['rules']['drawingChecks']=[]
    app.locator('#import-profile').set_input_files(dict(name='qa.profile.json',mimeType='application/json',buffer=json.dumps(profile).encode()))
    app.locator('#step-verification').click()
    app.locator('#add-check').click()
    app.locator('#drawing-check-field').select_option('filename')
    app.locator('#drawing-check-kind').select_option('filenameComposition')
    expect(app.locator('.check-format-preview')).to_have_text('[Drawing number] - [Drawing title].pdf')
    app.get_by_role('button',name='Add field',exact=True).click()
    cards=app.locator('[data-filename-part]')
    expect(cards).to_have_count(3)
    cards.nth(2).locator('select').select_option('revision')
    cards.nth(2).get_by_role('button',name='Move up').click()
    expect(app.locator('.check-format-preview')).to_have_text('[Drawing number] - [Revision] - [Drawing title].pdf')
    cards.nth(1).get_by_role('button',name='Remove field').click()
    app.locator('#drawing-check-save').click()
    app.locator('#apply-project-rules').click()
    app.locator('#step-files').click()
    app.get_by_role('button',name='Manage drawings',exact=True).click()
    app.locator('#extract-in-batches').uncheck()
    app.locator('#files').set_input_files([pdf('A-001 - Foundation plan.pdf','A-001','P03'),pdf('A-002.pdf','A-002','P03')])
    dlg=app.locator('#drawing-manager')
    expect(dlg.get_by_text('2 PDFs connected',exact=False)).to_be_visible()
    dlg.get_by_role('button',name='Done',exact=True).click()
    app.locator('#scan').click()
    expect(app.locator('#results-summary')).to_contain_text('2 sheets',timeout=30000)
    app.locator('#review-submission-tab').click()
    app.locator('#export-qa-report').click()
    report=open_report(ctx,download(app,app.locator('#qa-export-save'),folder))
    expect(report.locator('#metric-failed')).to_have_text('1')
    expect(report.locator('#metric-passed')).to_have_text('1')
    expect(report.locator('#details')).to_contain_text('A-002 - Foundation plan.pdf')
    expect(report.locator('#details')).to_contain_text('A-002.pdf')
    browser.close()
print('Filename fields added, reordered and saved, actual drawing PDF values evaluated, exported report expected and observed verified.')
