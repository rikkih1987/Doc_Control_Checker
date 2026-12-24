"""Verify the post-connect extraction uses the verified local byte cache."""
import json,os,sys,csv
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright,expect
sys.path.insert(0,str(Path(__file__).parent))
import importlib.util
spec=importlib.util.spec_from_file_location('fixture',Path(__file__).with_name('benchmark-drawings.py'))
fixture=importlib.util.module_from_spec(spec);spec.loader.exec_module(fixture)
with TemporaryDirectory() as temp,sync_playwright() as p:
    folder=Path(temp)
    for i in range(15):fixture.pdf(folder/f'drawing{i:02}.pdf',f'A-{i:05}')
    browser=fixture.launch(p);page=browser.new_page(accept_downloads=True)
    manager=fixture.open_manager(page,fixture.root/'release'/'DC_Wizard.html')
    manager.locator('#extract-in-batches').uncheck()
    page.locator('#pdf-folder').set_input_files(folder)
    expect(manager.get_by_text('15 PDFs connected',exact=False)).to_be_visible(timeout=30000)
    manager.get_by_role('button',name='Done',exact=True).click()
    page.locator('#scan').click()
    expect(page.locator('#results-summary')).to_contain_text('15 sheets',timeout=30000)
    expect(page.locator('#review-in-progress')).to_be_hidden()
    timing=fixture.timings(page,folder)
    assert timing['stages']['pdfCacheHit']['count']>=9,timing
    assert timing['stages']['pdfCachedBytes']['count']>=9,timing
    assert 'pdfBytes' not in timing['stages'],timing
    page.locator('#review-submission-tab').click()
    with page.expect_download() as event:page.locator('#export-csv').click()
    with Path(event.value.path()).open(encoding='utf-8-sig') as fh:
        values=sorted(row['Drawing number'] for row in csv.DictReader(fh))
    assert values==[f'A-{i:05}' for i in range(15)]
    browser.close()
    print('15 connected PDFs: evicted documents reopened from verified memory bytes, not original files. All values exact.')
