"""Compare mixed actual PDF fixtures against a 4,841-row test workbook in the standalone browser app."""
import io
import json
import os
from pathlib import Path
from openpyxl import Workbook, load_workbook
from playwright.sync_api import expect, sync_playwright
from reportlab.pdfgen.canvas import Canvas

root = Path(__file__).resolve().parents[1]
profile = {
    'type':'hdr-doc-control-profile', 'version':1, 'name':'Compare fixture',
    'templates':[{'version':4,'name':'Fixture title block','boxes':{
        'number':{'x':.55,'y':.68,'width':.41,'height':.08},
        'revision':{'x':.55,'y':.78,'width':.41,'height':.08},
        'title':{'x':.55,'y':.07,'width':.41,'height':.08}}}],
    'rules':{'drawingChecks':[{'field':'revision','kind':'allowed','values':['P01']}],
        'referenceMapping':{'sourceFile':'Test reference.xlsx','sheet':'Drawing Index','header':7,'first':8,
            'columns':{'title':{'index':1,'heading':'Sheet Title','mode':'normalised'},
                       'revision':{'index':2,'heading':'Revision','mode':'exact'},
                       'number':{'index':4,'heading':'Sheet Number'}},
            'scope':{'index':3,'heading':'Folder','values':['Test']}}}
}

def pdf(number):
    stream = io.BytesIO()
    sheet = Canvas(stream, pagesize=(500,350))
    sheet.setFont('Helvetica',15)
    sheet.drawString(302,318,'Foundation plan')
    sheet.drawString(302,93,number)
    sheet.drawString(302,59,'P01')
    sheet.save()
    return dict(name=number+'.pdf',mimeType='application/pdf',buffer=stream.getvalue())

def register(matching):
    workbook = Workbook()
    sheet = workbook.active
    sheet.title='Drawing Index'
    for _ in range(6): sheet.append([])
    sheet.append(['Sheet Title','Revision','Folder','Sheet Number'])
    if matching:
        for number,rev in [('A-001','P01'),('A-002','P02'),('A-004','P01'),('A-004','P02')]:
            sheet.append(['Foundation plan',rev,'Test',number])
    for i in range(4841-(4 if matching else 0)):
        sheet.append(['Unsubmitted test sheet','P01','Test',f'Z-SHEET-{10000+i}'])
    sheet.append(['Blank drawing number','P01','Test',None])
    sheet.append(['Outside scope','P01','Other','EXCLUDED-1'])
    buffer = io.BytesIO()
    workbook.save(buffer)
    return dict(name='Test reference.xlsx',mimeType='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer=buffer.getvalue())

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('DCW_CHROMIUM'),
                               args=['--no-sandbox','--disable-dev-shm-usage'])
    page = browser.new_page(viewport={'width':1390,'height':1000},accept_downloads=True)
    errors = []
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('dialog',lambda d:d.accept())
    page.goto((root/'release/DC_Wizard.html').as_uri())
    page.locator('#import-profile').set_input_files(dict(name='compare.profile.json',
        mimeType='application/json',buffer=json.dumps(profile).encode()))
    page.locator('#step-files').click()
    page.get_by_role('button',name='Manage drawings',exact=True).click()
    page.locator('#extract-in-batches').uncheck()
    page.locator('#files').set_input_files([pdf(f'A-00{i}') for i in range(1,5)])
    dialog = page.locator('#drawing-manager')
    expect(dialog.get_by_text('4 PDFs connected',exact=False)).to_be_visible()
    dialog.get_by_role('button',name='Done',exact=True).click()
    page.locator('#scan').click()
    expect(page.locator('#results-summary')).to_contain_text('4 sheets',timeout=30000)
    page.locator('#step-verification').click()
    page.locator('#reference-section > summary').click()
    page.locator('#reference-file').set_input_files(register(True))
    expect(page.locator('#apply-reference')).to_be_enabled(timeout=30000)
    page.locator('#apply-reference').click()
    page.locator('#step-compare').click()
    summary = page.locator('#compare-summary')
    filters = page.locator('#compare-filters')
    rows = page.locator('#comparison-rows')
    expect(summary).to_contain_text('2 of 4 submitted drawings paired', timeout=30000)
    metrics=page.locator('#compare-source .reference-status-metric')
    expect(metrics).to_have_count(5)
    for label,number,tone in [('Expected drawings','4,839','ready'),('Duplicate numbers','1','warning'),('Blank numbers','1','warning'),('Outside scope','1','neutral'),('Rows read','4,843','neutral')]:
        tile=metrics.filter(has_text=label)
        expect(tile.locator('.reference-status-number')).to_have_text(number)
        expect(tile).to_have_attribute('data-tone',tone)
    expect(metrics.filter(has_text='Duplicate numbers')).to_contain_text('2 rows skipped')
    expect(filters.locator('[data-filter=all]')).to_have_attribute('aria-pressed','true')
    expect(rows.locator('tr')).to_have_count(4)
    expect(rows.locator('[data-kind=complete]')).to_contain_text('A-001')
    expect(rows.locator('[data-kind=partial]')).to_contain_text('A-002')
    expect(rows.locator('[data-kind=pdfOnly]')).to_contain_text('A-003')
    expect(rows.locator('[data-kind=review]')).to_contain_text('Duplicate in reference register')
    filters.locator('[data-filter=paired]').click()
    expect(rows.locator('tr')).to_have_count(2)
    inspector = page.locator('#compare-inspector')
    rows.locator('[data-kind=partial] button').focus()
    page.keyboard.press('Enter')
    expect(rows.locator('[data-kind=partial] button')).to_have_attribute('aria-pressed','true')
    expect(rows.locator('[data-kind=complete] button')).to_have_attribute('aria-pressed','false')
    expect(inspector).to_contain_text('Register row 9')
    expect(inspector.locator('.comparison-field')).to_have_count(1)
    field = inspector.locator('.comparison-field').filter(has_text='Values differ')
    expect(field.locator('.comparison-reference-value')).to_contain_text('P02')
    expect(field.locator('.comparison-pdf-value')).to_contain_text('P01')
    if os.environ.get('DCW_GUIDE_WORK'):
        page.locator('#compare-panel').screenshot(path=Path(os.environ['DCW_GUIDE_WORK'])/'img'/'compare.jpg',type='jpeg',quality=90)
    inspector.get_by_role('button',name='All fields', exact=True).click()
    expect(inspector.locator('.comparison-field')).to_have_count(3)
    field.locator('button').click()
    expect(page.locator('#drawing-pdf-viewer')).to_be_visible()
    expect(page.locator('#preview-name')).to_contain_text('A-002.pdf')
    page.locator('#compare-close-pdf').click()
    expect(page.locator('#drawing-pdf-viewer')).to_be_hidden()
    expect(rows.locator('[data-kind=partial] button')).to_have_attribute('aria-pressed','true')
    page.set_viewport_size({'width':650,'height':820})
    assert inspector.bounding_box()['y'] > page.locator('#compare-list-scroll').bounding_box()['y']
    assert page.locator('#compare-panel').evaluate('el => el.scrollWidth <= el.clientWidth + 1')
    assert page.locator('#compare-source').evaluate('el => el.scrollWidth <= el.clientWidth + 1')
    expect(inspector.locator('.comparison-field')).to_have_count(3)
    page.set_viewport_size({'width':1390,'height':1000})
    assert inspector.bounding_box()['x'] > page.locator('#compare-list-scroll').bounding_box()['x']
    filters.locator('[data-filter=partial]').click()
    expect(rows.locator('tr')).to_have_count(1)
    filters.locator('[data-filter=referenceOnly]').click()
    expect(page.locator('#compare-view-count')).to_contain_text('4837')
    page.locator('#compare-reset-view').click()
    expect(rows.locator('tr')).to_have_count(4)
    page.locator('#compare-search').fill('A-003')
    expect(rows.locator('tr')).to_have_count(1)
    expect(inspector).to_contain_text('Mapped fields have not been compared')
    expect(rows.locator('tr')).to_contain_text('No match')
    page.locator('#compare-next-difference').click()
    expect(inspector.locator('h3')).to_have_text('A-002')
    expect(filters.locator('[data-filter=partial]')).to_have_attribute('aria-pressed','true')
    expect(page.locator('#compare-difference')).to_contain_text('Revision')
    with page.expect_download() as downloaded:
        page.locator('#export-comparison-excel').click()
    assert downloaded.value.suggested_filename.endswith('.xlsx')
    output = load_workbook(io.BytesIO(downloaded.value.path().read_bytes()))
    assert output.sheetnames == ['Summary','Drawing details','Field details','Similar references','Processing details']
    summary_rows = list(output['Summary'].values)
    assert any(row[0]=='Submitted drawings' and row[1]==4 for row in summary_rows)
    assert any(row[0]=='Paired (complete or partial)' and row[1]==2 for row in summary_rows)
    assert any(row[0]=='Reference only' and row[1]==0 and row[2]==4837 for row in summary_rows)
    detail = output['Field details']
    assert detail.freeze_panes == 'C2' and detail.auto_filter.ref == f'A1:J{detail.max_row}'
    mismatch = next(row for row in detail.iter_rows(min_row=2) if row[0].value=='A-002' and row[2].value=='Revision')
    assert [c.value for c in mismatch[:5]] == ['A-002','Values differ','Revision','P02','P01']
    assert mismatch[3].fill.fgColor.rgb=='FFFBE5E8' and mismatch[4].fill.fgColor.rgb=='FFFBE5E8'
    assert any(row[0]=='A-001' and row[1]=='Match' for row in detail.iter_rows(min_row=2,values_only=True))
    assert any(row[0]=='Z-SHEET-10000' and row[1]=='Not compared' for row in detail.iter_rows(min_row=2,values_only=True))
    assert detail.max_row == output['Drawing details'].max_row*3-2
    assert output['Processing details'].max_row==1
    output.close()
    page.locator('#previous-register').set_input_files(register(False))
    expect(summary).to_contain_text('0 of 4 submitted drawings paired',timeout=30000)
    expect(page.locator('#status')).to_contain_text('Comparison ready')
    status_metrics=page.locator('#status .reference-status-metric')
    expect(status_metrics).to_have_count(5)
    expect(status_metrics.filter(has_text='Duplicate numbers').locator('.reference-status-number')).to_have_text('0')
    expect(status_metrics.filter(has_text='Duplicate numbers')).to_have_attribute('data-tone','neutral')
    expect(status_metrics.filter(has_text='Blank numbers')).to_have_attribute('data-tone','warning')
    if os.environ.get('DCW_GUIDE_WORK'):
        page.locator('#status').screenshot(path=Path(os.environ['DCW_GUIDE_WORK'])/'img'/'compare-status.jpg',type='jpeg',quality=90)

    diagnostic = page.locator('#compare-match-diagnostics')
    expect(diagnostic.locator('#compare-match-samples')).to_be_visible()
    expect(diagnostic).to_contain_text('A-001')
    expect(diagnostic).to_contain_text('Z-SHEET-10000')
    expect(diagnostic).to_contain_text('Register row 8')
    filters.locator('[data-filter=all]').click()
    expect(rows.locator('[data-kind=pdfOnly]')).to_have_count(4)
    filters.locator('[data-filter=paired]').click()
    expect(page.locator('#compare-view-count')).to_contain_text('No submitted drawings paired')
    assert not errors,errors
    browser.close()

print('Standalone Compare passed paired, partial, duplicate, zero-match diagnostics, reference-only navigation and Excel export.')

