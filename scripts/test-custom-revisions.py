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
    page.locator('#step-verification').click()
    page.locator('#extra-checks tr').filter(has_text='Revision format by milestone').get_by_role('button',name='Edit Revision check').click()
    dlg=page.locator('#drawing-check-dialog')
    dlg.get_by_text('Build custom revision formats',exact=True).click()
    dlg.get_by_role('button',name='+ Add revision format').click()
    dlg.get_by_label('Format name',exact=True).fill('Preliminary')
    dlg.get_by_label('Format mask',exact=True).fill('P##')
    dlg.get_by_label('Preliminary stage values',exact=False).fill('S0')
    dlg.get_by_label('Sample milestone or status',exact=True).fill('S0')
    dlg.get_by_label('Sample revision',exact=True).fill('P1')
    dlg.get_by_role('button',name='Run sample test').click()
    expect(dlg.locator('#drawing-check-feedback')).to_contain_text('Fail.')
    dlg.get_by_label('Sample revision',exact=True).fill('P03')
    dlg.get_by_role('button',name='Run sample test').click()
    expect(dlg.locator('#drawing-check-feedback')).to_have_text('Pass.')
    if os.environ.get('DCW_GUIDE_WORK'):
        dlg.locator('.check-dialog-grid').evaluate('(el)=>el.scrollTop=0')
        dlg.screenshot(path=str(Path(os.environ['DCW_GUIDE_WORK'])/'img/revision-format.jpg'),type='jpeg',quality=82)
    dlg.locator('#drawing-check-save').click()
    page.locator('#extra-checks tr').filter(has_text='No skipped revisions').get_by_role('button',name='Edit Revision check').click()
    dlg.get_by_label('Reuse an existing revision format check').select_option('0')
    dlg.get_by_label('Sample revision',exact=True).fill('P03')
    dlg.get_by_label('Previous revision',exact=True).fill('P01')
    dlg.get_by_label('Sample milestone or status',exact=True).fill('S0')
    dlg.get_by_role('button',name='Run sample test').click()
    expect(dlg.locator('#drawing-check-feedback')).to_contain_text('next revision would be P02')
    dlg.locator('#drawing-check-save').click()
    page.get_by_role('button',name='Apply project rules',exact=True).click()
    page.locator('#step-files').click()
    page.get_by_role('button',name='Manage drawings',exact=True).click()
    page.locator('#extract-in-batches').uncheck()
    page.locator('#files').set_input_files([
        pdf('A-001','P03','S0','P01'), pdf('A-002','P1','S0','P01'),
        pdf('A-003','RL','Redline','2'), pdf('A-004','0.10','Tender','0.9'),
    ])
    manager = page.locator('#drawing-manager')
    expect(manager.get_by_text('4 PDFs connected',exact=False)).to_be_visible()
    manager.get_by_role('button',name='Done',exact=True).click()
    page.locator('#scan').click()
    expect(page.locator('#results-summary')).to_contain_text('4 sheets',timeout=35000)
    expect(page.locator('#review-counts [data-kind=blocking]')).to_contain_text('1')
    expect(page.locator('#review-counts [data-kind=warning]')).to_contain_text('1')
    expect(page.get_by_text('Revision jumped from P01 to P03.',exact=False).first).to_be_visible()
    page.locator('#review-drawings-tab').click()
    sizes=page.locator('#review-drawing-sort').evaluate('(el)=>[getComputedStyle(el).fontSize,el.getBoundingClientRect().width]')
    assert sizes[0]=='12.8px' and sizes[1]<=161, sizes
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
    print('Custom revision builder, stage matching, sequence, compact drawing toolbar and QA report passed.')
