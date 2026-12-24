"""Rule-only recheck against previously extracted PDF values; no OCR/extraction rerun."""
import io,json,os
from pathlib import Path
from reportlab.pdfgen.canvas import Canvas
from playwright.sync_api import sync_playwright,expect
root=Path(__file__).resolve().parents[1]
out=io.BytesIO();c=Canvas(out,pagesize=(500,350));c.setFont('Helvetica',16);c.drawString(310,93,'A-001');c.drawString(310,59,'P02');c.save()
profile=dict(type='hdr-doc-control-project',version=1,name='Recheck fixture',templates=[dict(version=4,name='Fixture',boxes={'number':{'x':.55,'y':.68,'width':.41,'height':.08},'revision':{'x':.55,'y':.78,'width':.41,'height':.08}})],rules=dict(drawingChecks=[{'field':'revision','kind':'allowed','values':['P03']}]))
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('DCW_CHROMIUM'),args=['--no-sandbox'])
    page=b.new_page(accept_downloads=True,viewport={'width':1440,'height':1000})
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept())
    page.goto((root/'release/DC_Wizard.html').as_uri())
    page.locator('#import-profile').set_input_files(dict(name='profile.json',mimeType='application/json',buffer=json.dumps(profile).encode()))
    expect(page.locator('#profile-file')).to_contain_text('Recheck fixture')
    page.locator('#step-files').click();page.locator('#open-drawing-manager').click();mgr=page.locator('#drawing-manager')
    page.locator('#extract-in-batches').uncheck();page.locator('#files').set_input_files(dict(name='A-001.pdf',mimeType='application/pdf',buffer=out.getvalue()))
    expect(mgr).to_contain_text('1 PDF connected');mgr.get_by_role('button',name='Done',exact=True).click()
    page.locator('#scan').click();expect(page.locator('#results-summary')).to_contain_text('1 sheet');expect(page.locator('#review-in-progress')).to_be_hidden()
    page.locator('#review-drawings-tab').click();expect(page.locator('#result-rows')).to_contain_text('P02');expect(page.locator('#result-rows')).to_contain_text('Blocking')
    with page.expect_download() as event:page.locator('#download-drawing-timings').click()
    before=json.loads(Path(event.value.path()).read_text())
    page.locator('#step-verification').click();page.get_by_role('button',name='Edit Revision check',exact=True).click()
    dialog=page.locator('#drawing-check-dialog')
    dialog.get_by_label('Allowed values, separated by commas').fill('P02')
    dialog.get_by_role('button',name='Save check',exact=True).click()
    expect(page.locator('#apply-project-rules')).to_have_text('Apply rules & recheck drawings')
    page.locator('#apply-project-rules').click()
    expect(page.locator('#status')).to_contain_text('using extracted data; no PDF extraction was rerun')
    expect(page.locator('#apply-project-rules')).to_have_text('Rules applied')
    page.locator('#step-review').click();page.locator('#review-drawings-tab').click()
    expect(page.locator('#result-rows')).to_contain_text('P02')
    expect(page.locator('#result-rows')).to_contain_text('Passed')
    with page.expect_download() as event:page.locator('#download-drawing-timings').click()
    after=json.loads(Path(event.value.path()).read_text())
    assert before==after,(before,after)
    assert not errors,errors
    b.close()
print('Rule-only recheck reused extracted values, updated QA and preserved extraction timings.')
