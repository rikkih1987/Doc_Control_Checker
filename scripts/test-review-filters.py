"""Exercise the Review filter controls in the standalone build with two PDF fixtures."""
import io
import json
import os
from pathlib import Path
from playwright.sync_api import expect, sync_playwright
from reportlab.pdfgen.canvas import Canvas

root = Path(__file__).resolve().parents[1]
profile = {
    'type':'hdr-doc-control-profile', 'version':1, 'name':'Review filters fixture',
    'templates':[{'version':4,'name':'Fixture title block','boxes':{
        'number':{'x':.55,'y':.68,'width':.41,'height':.08},
        'revision':{'x':.55,'y':.78,'width':.41,'height':.08},
        'title':{'x':.55,'y':.07,'width':.41,'height':.08}}}],
    'rules':{'drawingChecks':[{'field':'revision','kind':'allowed','values':['P03']}]}
}

def pdf(number, revision):
    stream = io.BytesIO()
    sheet = Canvas(stream, pagesize=(500,350))
    sheet.setFont('Helvetica',15)
    sheet.drawString(302,318,'Foundation plan')
    sheet.drawString(302,93,number)
    sheet.drawString(302,59,revision)
    sheet.save()
    return dict(name=number+'.pdf', mimeType='application/pdf', buffer=stream.getvalue())

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('DCW_CHROMIUM'),
                               args=['--no-sandbox','--disable-dev-shm-usage'])
    page = browser.new_page(viewport={'width':1280,'height':900})
    page.on('dialog', lambda d: d.accept())
    page.goto((root/'release/DC_Wizard.html').as_uri())
    page.locator('#import-profile').set_input_files(dict(name='review.profile.json',
        mimeType='application/json', buffer=json.dumps(profile).encode()))
    page.locator('#step-files').click()
    page.get_by_role('button', name='Manage drawings', exact=True).click()
    page.locator('#extract-in-batches').uncheck()
    page.locator('#files').set_input_files([pdf('A-001','P03'),pdf('A-002','P02')])
    dlg = page.locator('#drawing-manager')
    expect(dlg.get_by_text('2 PDFs connected',exact=False)).to_be_visible()
    dlg.get_by_role('button',name='Done',exact=True).click()
    page.locator('#scan').click()
    expect(page.locator('#results-summary')).to_contain_text('2 sheets',timeout=30000)
    page.locator('#step-review').click()
    page.locator('#review-drawings-tab').click()
    pills = page.locator('#review-counts')
    blocking = pills.locator('[data-kind=blocking]')
    warnings = pills.locator('[data-kind=warning]')
    summary = page.locator('#review-active-filters')
    show_empty = page.locator('#review-filter-empty')
    grid = page.locator('#review-drawings-pane .drawing-summary')
    search = page.locator('#review-search')
    expect(grid).to_have_count(2)
    blocking.click()
    expect(page.locator('#review-drawings-tab')).to_have_attribute('aria-pressed','true')
    expect(blocking).to_have_attribute('aria-pressed','true')
    expect(blocking).to_contain_text('✓ Blocking · 1')
    expect(summary).to_contain_text('Showing 1 of 2 drawings')
    expect(grid).to_have_count(1)
    expect(grid).to_contain_text('A-002')
    expect(grid.locator('.review-badge').first).to_contain_text('Blocking')
    grid.locator('[data-drawing-expand]').click()
    expect(page.get_by_text('Recorded on drawing',exact=True)).to_be_visible()
    expect(page.locator('.review-inline-evidence img')).to_be_visible()
    expect(page.locator('#review-register-check-status')).to_contain_text('Not configured')
    search.fill('fire dampers')
    expect(summary).to_contain_text('Showing 0 of 2 drawings')
    expect(show_empty).to_contain_text('No drawings match these filters')
    expect(show_empty).to_contain_text('Your drawings are still loaded')
    if os.environ.get('DCW_GUIDE_WORK'):
        shots=Path(os.environ['DCW_GUIDE_WORK'])/'img'
        shots.mkdir(parents=True,exist_ok=True)
        first,second=summary.bounding_box(),show_empty.bounding_box()
        page.screenshot(path=shots/'review-filter-empty.jpg',type='jpeg',quality=87,clip={
            'x':first['x'],'y':first['y'],'width':first['width'],
            'height':second['y']+second['height']-first['y']})
    show_empty.get_by_role('button',name='Clear search only',exact=True).click()
    expect(search).to_have_value('')
    expect(blocking).to_have_attribute('aria-pressed','true')
    expect(grid).to_have_count(1)
    warnings.click()
    expect(warnings).to_have_attribute('aria-pressed','true')
    expect(summary).to_contain_text('Warnings')
    if os.environ.get('DCW_GUIDE_WORK'):
        shots=Path(os.environ['DCW_GUIDE_WORK'])/'img'
        shots.mkdir(parents=True,exist_ok=True)
        pills.screenshot(path=shots/'review-status.jpg',type='jpeg',quality=83)
        page.locator('#review-submission-tab').click()
        page.locator('.review-signoff').screenshot(path=shots/'review-signoff.jpg',type='jpeg',quality=83)
        page.locator('#review-drawings-tab').click()
    expect(blocking).to_have_attribute('aria-pressed','true')
    expect(grid).to_have_count(1) # OR, not AND
    blocking.click()
    expect(grid).to_have_count(0)
    expect(show_empty.get_by_role('button',name='Clear search only',exact=True)).to_be_hidden()
    show_empty.get_by_role('button',name='Show all drawings',exact=True).click()
    expect(pills.locator('[data-kind=all]')).to_have_attribute('aria-pressed','true')
    expect(summary).to_contain_text('Showing 2 of 2 drawings')
    expect(grid).to_have_count(2)
    pills.locator('[data-kind=pass]').click()
    expect(grid).to_have_count(1)
    expect(grid).to_contain_text('A-001')
    page.locator('#review-issues-tab').click()
    blocking.click()
    expect(page.locator('#review-issues-tab')).to_have_attribute('aria-pressed','true')
    expect(summary).to_contain_text('Showing 1 of 1 issue')
    browser.close()
print('Review filter controls verified in both grids; checked active states, counts and both empty-state recovery actions.')

