"""Test revision QA, PDF history extraction and report output in the standalone app."""
import io
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright
from reportlab.pdfgen.canvas import Canvas

root = Path(__file__).resolve().parents[1]
boxes = {field:dict(x=.55,y=y,width=.42,height=h) for field,y,h in [
    ('number',.18,.10), ('title',.29,.08), ('revision',.37,.08),
    ('status',.45,.10), ('history',.55,.24),
]}
profile = dict(type='hdr-doc-control-profile',version=1,name='Revision QA',
    templates=[dict(version=4,name='Test layout',boxes=boxes,historyOrder='top')],
    rules=dict(drawingChecks=[
        dict(field='revision',kind='revisionFormat',revisionFormat=dict(
            mode='field',source='status',stages=dict(decimal=['Tender'],whole=['Final IFC'],redline=['Redline']))),
        dict(field='revision',kind='revisionSequence'),
        dict(field='history',kind='historyRevision'),
    ]))

def pdf(number, rev, status, prior):
    stream = io.BytesIO()
    page = Canvas(stream, pagesize=(500,350))
    page.setFont('Helvetica', 13)
    for y, text in [(269,number),(230,'Foundation plan'),(210,rev),(180,status),
                    (139,rev+' 2026-12-21 Issue B'),(113,prior+' 2026-12-20 Issue A')]:
        page.drawString(290,y,text)
    page.save()
    return dict(name=number+'.pdf',mimeType='application/pdf',buffer=stream.getvalue())

with TemporaryDirectory() as folder, sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('DCW_CHROMIUM'),
        args=['--no-sandbox','--disable-dev-shm-usage'])
    context = browser.new_context(accept_downloads=True)
    page = context.new_page()
    errors = []
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.on('dialog',lambda dialog:dialog.accept())
    page.goto((root/'release/DC_Wizard.html').as_uri())
    page.locator('#import-profile').set_input_files(dict(name='revision.profile.json',
        mimeType='application/json',buffer=json.dumps(profile).encode()))
    expect(page.locator('#profile-file')).to_contain_text('Revision QA')
    page.locator('#step-files').click()
    page.get_by_role('button',name='Manage drawings',exact=True).click()
    page.locator('#extract-in-batches').uncheck()
    page.locator('#files').set_input_files([
        pdf('A-001','0.3','Tender','0.1'), pdf('A-002','01','Final IFC','1'),
        pdf('A-003','RL','Redline','2'), pdf('A-004','0.10','Tender','0.9'),
    ])
    manager = page.locator('#drawing-manager')
    expect(manager.get_by_text('4 PDFs connected',exact=False)).to_be_visible()
    manager.get_by_role('button',name='Done',exact=True).click()
    page.locator('#scan').click()
    expect(page.locator('#results-summary')).to_contain_text('4 sheets',timeout=35000)
    expect(page.locator('#review-counts [data-kind=blocking]')).to_contain_text('1')
    expect(page.locator('#review-counts [data-kind=warning]')).to_contain_text('1')
    expect(page.get_by_text('Revision jumped from 0.1 to 0.3.',exact=False).first).to_be_visible()
    page.locator('#review-submission-tab').click()
    with page.expect_download() as download:
        page.locator('#export-qa-report').click()
        page.locator('#qa-export-save').click()
    target = Path(folder)/download.value.suggested_filename
    download.value.save_as(target)
    report = context.new_page()
    report.goto(target.as_uri())
    expect(report.locator('#metric-failed')).to_have_text('1')
    expect(report.locator('#metric-passed')).to_have_text('2')
    assert not errors, errors
    print('Mapped PDF revision formats, bare RL, sequence warning and QA report classification passed.')
