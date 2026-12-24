"""Actual PDF native/SHX annotation disagreement and explicit verification through standalone Review."""
import io,json,os,threading,functools
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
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
 templates=[dict(version=4,name='Test title block',boxes={'revision':dict(x=.60,y=.65,width=.35,height=.16),'title':dict(x=.60,y=.65,width=.35,height=.16)})],
 rules=dict(drawingChecks=[dict(field='revision',kind='allowed',values=['P01'])]))
shared=bool(os.environ.get('DCW_QUICK_SHARED'))
if shared:
    profile['reviewRoster']={'members':[{'name':'Test reviewer','id':'test','role':'reviewer'}]}
    server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(SimpleHTTPRequestHandler,directory=str(root/'release')))
    threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('DCW_CHROMIUM'),args=['--no-sandbox','--disable-dev-shm-usage'])
    page=browser.new_page(accept_downloads=True,viewport={'width':1440,'height':1000})
    page.on('dialog',lambda d:d.accept())
    errors=[];page.on('pageerror',lambda e:errors.append(e.stack))
    if shared:
        page.add_init_script("window.showDirectoryPicker=async()=> (await navigator.storage.getDirectory()).getDirectoryHandle('Shared review',{create:true});")
        page.goto(f'http://127.0.0.1:{server.server_port}/DC_Wizard.html')
    else:page.goto((root/'release/DC_Wizard.html').as_uri())
    page.locator('#import-profile').set_input_files(dict(name='reading.profile.json',mimeType='application/json',buffer=json.dumps(profile).encode()))
    expect(page.locator('#profile-file')).to_contain_text('Conflicting readings')
    page.locator('#step-files').click();page.locator('#open-drawing-manager').click()
    manager=page.locator('#drawing-manager');manager.locator('#extract-in-batches').uncheck()
    page.locator('#files').set_input_files([pdf(f'fixture-{n}.pdf','P01','P02') for n in range(1,5)])
    expect(manager).to_contain_text('4 PDFs connected',timeout=30000)
    manager.get_by_role('button',name='Done',exact=True).click();page.locator('#scan').click()
    expect(page.locator('#results-summary')).to_contain_text('4 sheets',timeout=90000)
    expect(page.locator('#review-in-progress')).to_be_hidden(timeout=90000)
    if shared:
        page.locator('#reviewer-identity-select').select_option('test')
        page.locator('#shared-review-tools .shared-review-menu summary').click()
        page.get_by_role('button',name='Share this review',exact=True).click()
        page.get_by_role('button',name='Choose folder & publish').click()
        expect(page.locator('#shared-review-tools')).to_contain_text('Shared review · All drawings')
    else:
        page.locator('#reviewer-identity-name').fill('Test reviewer');page.locator('#reviewer-identity-name').press('Tab')
    page.locator('#review-drawings-tab').click()
    page.locator('#review-counts [data-kind=warning]').click()
    rows=page.locator('#result-rows tr.drawing-summary')
    expect(rows).to_have_count(4)
    for n in [1,2]:rows.filter(has_text=f'fixture-{n}.pdf').get_by_role('checkbox').check()
    page.locator('#quick-review').click()
    d=page.locator('#manual-ocr-dialog')
    expect(d).to_contain_text('fixture-1.pdf',timeout=15000)
    expect(d.get_by_role('button',name='Verify & next')).to_be_enabled(timeout=25000)
    if os.environ.get('DCW_GUIDE_WORK'):
        d.screenshot(path=Path(os.environ['DCW_GUIDE_WORK'])/'img'/'quick-verify-next.jpg',type='jpeg',quality=85)
    d.get_by_label('Value read from PDF').fill('P01')
    d.get_by_role('button',name='Verify & next').click()
    expect(d).to_contain_text('fixture-2.pdf',timeout=20000)
    expect(d.get_by_role('button',name='Verify & next')).to_be_enabled(timeout=25000)
    d.get_by_label('Value read from PDF').fill('P01')
    d.get_by_label('Value read from PDF').press('Enter')
    expect(d).to_have_count(0)
    expect(page.locator('#review-quick-note')).to_contain_text('This pass has ended')
    page.get_by_role('button',name='Change filters',exact=True).click()
    page.locator('#review-issues-tab').click()
    page.locator('#review-counts [data-kind=warning]').click()
    issues=page.locator('#review-issue-rows tr.review-single-finding')
    expect(issues).to_have_count(2)
    issues.filter(has_text='fixture-3.pdf').locator('input[type=checkbox]').check()
    page.locator('#review-preview-bulk').click()
    b=page.locator('#review-bulk-dialog')
    b.locator('#review-bulk-outcome').select_option('approve');b.locator('#review-bulk-reason').fill('Metadata warning accepted by reviewer')
    b.locator('#review-bulk-apply').click();expect(b).to_be_hidden()
    page.locator('#review-select-all').click();page.locator('#review-preview-bulk').click()
    b.locator('#review-bulk-outcome').select_option('ignore');b.locator('#review-bulk-reason').fill('Metadata warning ignored by reviewer')
    b.locator('#review-bulk-apply').click();expect(b).to_be_hidden()
    expect(issues).to_have_count(0)
    # The required revision remains blocking and cannot be batch accepted unverified.
    page.locator('#review-counts [data-kind=blocking]').click()
    # Narrow the selection to the conflict finding, not its dependent revision rule.
    page.locator('#review-search').fill('Conflicting extracted readings')
    # Use category filter to isolate a same-evidence batch.
    page.locator('.review-category-sidebar summary').click()
    group=page.locator('#review-groups button').filter(has_text='Revision reading conflict')
    expect(group).to_be_visible()
    group.click()
    page.locator('#review-select-all').click();page.locator('#review-preview-bulk').click()
    expect(b).to_be_visible()
    b.locator('#review-bulk-outcome').select_option('approve');b.locator('#review-bulk-reason').fill('Must not accept required conflict')
    b.locator('#review-bulk-apply').click()
    expect(b.locator('#review-bulk-status')).to_contain_text('Verify conflicting required PDF readings')
    b.locator('#review-bulk-cancel').click()
    page.locator('#open-review-recovery').click()
    with page.expect_download() as dl:page.locator('#save-session').click()
    data=json.loads(Path(dl.value.path()).read_text())
    assert any('Unverified reading warning accepted' in json.dumps(row.get('decisions')) for row in data['rows'])
    assert any('Unverified reading warning ignored' in json.dumps(row.get('decisions')) for row in data['rows'])
    assert not errors,errors
    if shared:expect(page.locator('#shared-review-tools')).to_contain_text('Last synced')
    browser.close()
print('Quick review auto opens each conflict crop, Verify & next/Enter advance, optional warning exceptions retain unverified audit and required conflicts stay blocked.')
