"""Build and run advanced rules through the actual standalone Drawing Checks UI."""
import io,json,os
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import expect,sync_playwright
from reportlab.pdfgen.canvas import Canvas
root=Path(__file__).resolve().parents[1]
boxes={f:dict(x=.45,y=y,width=.52,height=.08) for f,y in [('number',.18),('title',.29),('revision',.40),('status',.51)]}
profile=dict(type='hdr-doc-control-profile',version=1,name='Advanced QA',templates=[dict(version=4,name='Default',boxes=boxes)],rules=dict(drawingChecks=[]))
def pdf(number,revision,status):
    buff=io.BytesIO();c=Canvas(buff,pagesize=(500,350));c.setFont('Helvetica',12)
    for y,t in [(270,number),(232,'Foundation plan'),(193,revision),(155,status)]:c.drawString(230,y,t)
    c.save();return dict(name=number+'.pdf',mimeType='application/pdf',buffer=buff.getvalue())
with TemporaryDirectory() as tmp,sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('DCW_CHROMIUM'),args=['--no-sandbox','--disable-dev-shm-usage'])
    context=browser.new_context(accept_downloads=True,viewport={'width':1450,'height':1000})
    app=context.new_page();errors=[]
    app.on('pageerror',lambda e:errors.append(str(e)))
    app.on('dialog',lambda d:d.accept())
    app.goto((root/'release/DC_Wizard.html').as_uri())
    app.locator('#import-profile').set_input_files(dict(name='advanced.profile.json',mimeType='application/json',buffer=json.dumps(profile).encode()))
    expect(app.locator('#profile-file')).to_contain_text('Advanced QA')
    app.locator('#step-verification').click()
    dialog=app.locator('#drawing-check-dialog')
    def begin(field,kind):
        app.locator('#add-check').click()
        dialog.locator('#drawing-check-field').select_option(field)
        dialog.locator('#drawing-check-kind').select_option(kind)
    def save():
        dialog.locator('#drawing-check-save').click();expect(dialog).not_to_be_visible()
    begin('revision','conditionalField')
    dialog.get_by_label('Mapped field',exact=True).select_option('status')
    dialog.get_by_label('Values (comma separated)',exact=True).first.fill('S3')
    dialog.get_by_role('button',name='+ Add condition',exact=True).click()
    dialog.get_by_label('Mapped field',exact=True).nth(1).select_option('number')
    dialog.get_by_label('Operator',exact=True).nth(1).select_option('mask')
    dialog.get_by_label('Format masks (comma separated)',exact=True).fill('VAA01-E-*')
    dialog.get_by_label('Requirement',exact=True).select_option('mask')
    dialog.get_by_label('Format masks (comma separated)',exact=True).last.fill('P##')
    if os.environ.get('DCW_GUIDE_WORK'):
        dialog.screenshot(path=str(Path(os.environ['DCW_GUIDE_WORK'])/'img/advanced-conditional.jpg'),type='jpeg',quality=77)
    save()
    begin('filename','duplicateFilename');save()
    begin('pdfPages','pageCountRange')
    dialog.get_by_label('Minimum pages').fill('1')
    dialog.get_by_label('Maximum pages').fill('3')
    save()
    begin('title','notContainsField')
    dialog.get_by_label('Related field',exact=True).select_option('number')
    save()
    begin('number','segments')
    # Create segment rules using the actual controls, including a joined optional floor.
    for _ in range(5):dialog.get_by_role('button',name='Add segment',exact=True).click()
    segments=dialog.locator('#drawing-check-inputs .number-segment')
    expect(segments).to_have_count(5)
    def allowed(i,name,codes):
        s=segments.nth(i);s.get_by_label('Segment name').fill(name)
        s.get_by_text('Codes, separated by commas',exact=True).locator('input').fill(codes)
    allowed(0,'Building','VAA01,VAA02');allowed(1,'Discipline','E,M');allowed(2,'Category','D')
    s=segments.nth(3);s.get_by_label('Segment name').fill('Floor and sheet ID')
    s.get_by_label('Rule',exact=True).select_option('composite')
    s.get_by_text('Codes, separated by commas',exact=True).locator('input').fill('1,2,R')
    allowed(4,'Sector','0,R')
    dialog.get_by_label('Sample value',exact=True).fill('VAA01-E-D-101-0')
    dialog.get_by_role('button',name='Run sample test',exact=True).click()
    expect(dialog.locator('#drawing-check-feedback')).to_have_text('Pass.')
    dialog.get_by_label('Sample value',exact=True).fill('VAA01-E-D-X01-0')
    dialog.get_by_role('button',name='Run sample test',exact=True).click()
    expect(dialog.locator('#drawing-check-feedback')).to_contain_text('Fail.')
    save()
    app.locator('#apply-project-rules').click()
    app.locator('#step-files').click();app.get_by_role('button',name='Manage drawings',exact=True).click()
    app.locator('#extract-in-batches').uncheck()
    app.locator('#files').set_input_files([pdf('VAA01-E-D-101-0','P03','S3'),pdf('VAA01-E-D-102-0','C03','S3'),pdf('VAA01-M-D-103-0','C03','S3')])
    manager=app.locator('#drawing-manager');expect(manager.get_by_text('3 PDFs connected',exact=False)).to_be_visible()
    manager.get_by_role('button',name='Done',exact=True).click();app.locator('#scan').click()
    expect(app.locator('#results-summary')).to_contain_text('3 sheets',timeout=35000)
    expect(app.locator('#review-counts [data-kind=blocking]')).to_contain_text('1')
    app.locator('#review-submission-tab').click()
    with app.expect_download() as download:
        app.locator('#export-qa-report').click();app.locator('#qa-export-save').click()
    target=Path(tmp)/download.value.suggested_filename;download.value.save_as(target)
    report=context.new_page();report.goto(target.as_uri())
    expect(report.locator('#metric-failed')).to_have_text('1')
    expect(report.locator('#metric-passed')).to_have_text('2')
    expect(report.get_by_role('button',name='Not applicable',exact=False)).to_be_visible()
    assert not errors,errors
    browser.close()
    print('Advanced rule builder, PDF extraction, conditional checks, N/A and QA report passed.')
