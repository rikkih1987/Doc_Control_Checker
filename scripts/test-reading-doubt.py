"""Actual PDF native/SHX annotation disagreement and explicit verification through standalone Review."""
import io,json,os
from pathlib import Path
from reportlab.pdfgen.canvas import Canvas
from playwright.sync_api import expect,sync_playwright
import fitz
root=Path(__file__).resolve().parents[1]
def pdf(name,revision,annotation):
    out=io.BytesIO(); c=Canvas(out,pagesize=(500,350)); c.setFont('Helvetica',15)
    c.drawString(310,95,revision);c.save()
    doc=fitz.open(stream=out.getvalue(),filetype='pdf')
    pg=doc[0]
    a=pg.add_text_annot((380,249),annotation);a.set_info(title='AutoCAD SHX Text');a.update()
    data=doc.tobytes();doc.close()
    return dict(name=name,mimeType='application/pdf',buffer=data)
profile=dict(type='hdr-doc-control-profile',version=1,name='Conflicting readings',
 templates=[dict(version=4,name='Test title block',boxes={'revision':dict(x=.60,y=.65,width=.35,height=.16)})],
 rules=dict(drawingChecks=[dict(field='revision',kind='allowed',values=['P01'])]))
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('DCW_CHROMIUM'),args=['--no-sandbox','--disable-dev-shm-usage'])
    page=browser.new_page(accept_downloads=True)
    page.on('dialog',lambda d:d.accept())
    errors=[];page.on('pageerror',lambda e:errors.append(e.stack))
    page.goto((root/'release/DC_Wizard.html').as_uri())
    page.locator('#import-profile').set_input_files(dict(name='reading.profile.json',mimeType='application/json',buffer=json.dumps(profile).encode()))
    expect(page.locator('#profile-file')).to_contain_text('Conflicting readings')
    page.locator('#step-files').click()
    page.get_by_role('button',name='Manage drawings',exact=True).click()
    manager=page.locator('#drawing-manager');manager.locator('#extract-in-batches').uncheck()
    page.locator('#files').set_input_files([pdf('native-P02.pdf','P02','P01'),pdf('native-P01.pdf','P01','P02'),pdf('native-P01-star.pdf','P01*','')])
    expect(manager).to_contain_text('3 PDFs connected',timeout=30000)
    manager.get_by_role('button',name='Done',exact=True).click();page.locator('#scan').click()
    expect(page.locator('#results-summary')).to_contain_text('3 sheets',timeout=90000)
    expect(page.locator('#review-in-progress')).to_be_hidden(timeout=90000)
    page.locator('#review-drawings-tab').click()
    rows=page.locator('#result-rows tr.drawing-summary')
    expect(rows.filter(has_text='native-P02.pdf')).to_contain_text('P02')
    expect(rows.filter(has_text='native-P01-star.pdf')).to_contain_text('P01*')
    expect(rows.filter(has_text='native-P01-star.pdf')).to_contain_text('Blocking')
    expect(rows.filter(has_text='native-P01.pdf')).to_contain_text('Blocking')
    rows.filter(has_text='native-P01.pdf').get_by_role('button',name='Show details',exact=False).click()
    detail=page.locator('.drawing-detail-row')
    expect(detail).to_contain_text('Competing readings')
    verify=detail.get_by_role('button',name='Verify manually: Revision',exact=True)
    verify.click()
    d=page.locator('#manual-ocr-dialog')
    expect(d).to_contain_text('P02')
    expect(d.get_by_role('button',name='Verify value')).to_be_enabled(timeout=25000)
    if os.environ.get('DCW_GUIDE_WORK'):
        d.screenshot(path=Path(os.environ['DCW_GUIDE_WORK'])/'img'/'reading-conflict.jpg',type='jpeg',quality=90)
    d.get_by_label('Value read from PDF').fill('P01')
    d.get_by_label('Verified by (your name)').fill('Test reviewer')
    d.get_by_role('button',name='Verify value').click()
    expect(d).not_to_be_visible()
    expect(rows.filter(has_text='native-P01.pdf')).to_contain_text('Passed')
    assert not errors,errors
    browser.close()
print('Native vs SHX disagreement was not selected by QA, and explicit verification resolved the correct read.')
