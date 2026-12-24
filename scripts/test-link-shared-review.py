"""Verify approved exceptions count toward completion, with original findings and attribution retained."""
import json, os, io
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from reportlab.pdfgen.canvas import Canvas

root=Path(__file__).resolve().parents[1]
shots=Path(os.environ.get('DCW_GUIDE_WORK',root/'tmp'/'workflow-guide'))/'img'
shots.mkdir(parents=True,exist_ok=True)
profile={'type':'hdr-doc-control-profile','version':1,'name':'Riverside QA','templates':[
    {'version':4,'name':'Test title block','boxes':{
        'number':{'x':.55,'y':.68,'width':.41,'height':.08},
        'revision':{'x':.55,'y':.78,'width':.41,'height':.08},
        'title':{'x':.55,'y':.07,'width':.41,'height':.08}}}],
    'rules':{'drawingChecks':[{'field':'number','kind':'unique'},
         {'field':'revision','kind':'allowed','values':['P03']},{'field':'filename','kind':'filenameNumber'}]}}
def pdf(name,number,revision):
    buffer=io.BytesIO()
    c=Canvas(buffer,pagesize=(500,350))
    c.setFont('Helvetica',15)
    for y,value in [(318,'Foundation plan'),(93,number),(59,revision)]: c.drawString(302,y,value)
    c.save()
    return dict(name=name,mimeType='application/pdf',buffer=buffer.getvalue())
expected='A-002.pdf'
reference='Drawing number,Revision\nA-002,P03\n'
def csv(content):return dict(name='project-register.csv',mimeType='text/csv',buffer=content.encode())
profile['reviewRoster']={'members':[
    {'name':'Alex Morgan','id':'alex','role':'lead'},{'name':'Jordan Blake','id':'jordan','role':'reviewer'}]}
profile['rules']['referenceMapping']=dict(sourceFile='project-register.csv',sheet='CSV',header=1,first=2,last=None,columns={
    'number':dict(index=1,heading='Drawing number'), 'revision':dict(index=2,heading='Revision',mode='exact')})
fs={'/':None,'/local-scratch':None}
errors=[]
fail=[False]
def io_fs(source,method,path,arg=None):
    if method=='children':
        prefix=path+'/' if path!='/' else '/'
        return [[k[len(prefix):],v is None] for k,v in list(fs.items()) if k.startswith(prefix) and k!=path and '/' not in k[len(prefix):]]
    if method=='exists':
        if path not in fs and arg: fs[path]=None if arg=='directory' else ''
        return path in fs
    if method=='get':return fs[path]
    if method=='remove':
        for k in list(fs):
            if k==path or k.startswith(path+'/'):fs.pop(k,None)
        return True
    if method=='write':
        if fail[0] and '/Issue Register/' in path:
            fail[0]=False;return False
        fs[path]=arg;return True
init="""(() => {
    let join=(p,n)=>p==='/'?p+n:p+'/'+n;
    let dir=p=>({kind:'directory',name:'Riverside Project',
      async *entries(){for(const [n,d] of await fs('children',p))yield [n,d?dir(join(p,n)):file(join(p,n))];},
      async removeEntry(n){return fs('remove',join(p,n));},
      async getDirectoryHandle(n,o){let k=join(p,n);if(!await fs('exists',k,o?.create?'directory':null))throw new DOMException('Missing','NotFoundError');return dir(k);},
      async getFileHandle(n,o){let k=join(p,n);if(!await fs('exists',k,o?.create?'file':null))throw new DOMException('Missing','NotFoundError');return file(k);}});
    let file=p=>({kind:'file',async getFile(){const value=await fs('get',p);return new File([Array.isArray(value)?new Uint8Array(value):value],p.split('/').pop());},
      async createWritable(){let value;return {async write(x){value=x instanceof Blob?Array.from(new Uint8Array(await x.arrayBuffer())):x},async close(){if(!await fs('write',p,value))throw new Error('Network write interrupted');},async abort(){}}}});
    window.showDirectoryPicker=async opts=>dir(opts?.id==='dc-wizard-local-staging'?'/local-scratch':'/');
})()"""

solo=os.environ.get('DCW_SOLO_EXCEPTION')=='1'

profile['rules']['referenceComparisonMode']='optional'
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('DCW_CHROMIUM'),args=['--no-sandbox','--disable-dev-shm-usage'])
    ctx=browser.new_context(accept_downloads=True,viewport={'width':1440,'height':1000})
    ctx.expose_binding('fs',io_fs);ctx.add_init_script(init)
    page=ctx.new_page()
    page.set_default_timeout(12000)
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('dialog',lambda d:d.accept())
    page.goto((root/'release/DC_Wizard.html').as_uri())
    page.locator('#import-profile').set_input_files(dict(name='project.profile.json',mimeType='application/json',buffer=json.dumps(profile).encode()))
    expect(page.locator('#profile-file')).to_contain_text('Riverside QA')
    page.locator('#step-files').click()
    page.locator('#open-drawing-manager').click();page.locator('#extract-in-batches').uncheck()
    drawing=pdf(expected,'A-002','P02');page.locator('#files').set_input_files(drawing)
    manager=page.locator('#drawing-manager');expect(manager).to_contain_text('1 PDF connected',timeout=30000)
    manager.get_by_role('button',name='Done',exact=True).click()
    page.locator('#scan').click();expect(page.locator('#results-summary')).to_contain_text('1 sheet',timeout=30000)
    page.locator("#reviewer-identity-select").select_option(label="Jordan Blake" if solo else "Alex Morgan")
    # Optional comparison deliberately does not match the PDF's revision.
    page.locator('#step-compare').click()
    page.locator('#previous-register').set_input_files(csv(reference))
    expect(page.locator('#compare-policy-status')).to_contain_text('Does not block completion')
    expect(page.locator('#compare-policy-status')).to_contain_text('1 not matched')
    page.locator('#step-review').click()
    page.locator('#review-submission-tab').click()
    expect(page.locator('#complete-submission')).to_be_enabled()
    page.locator('#complete-submission').click()
    expect(page.locator('#complete-submission-dialog')).to_contain_text('blocking finding')
    page.locator('#complete-submission-dialog').get_by_role('button',name='Back to review').click()
    # Publish the outstanding check to the central team and approve as Jordan.
    if not solo:
        page.locator('.shared-review-menu summary').click()
        page.get_by_role('button',name='Share this review',exact=True).click()
        controls=page.locator('#shared-review-tools')
        controls.get_by_role('combobox',name='Publishing as',exact=True).select_option(label='Alex Morgan')
        page.get_by_role('button',name='Choose folder & publish').click()
        expect(controls.get_by_text('Shared review · All drawings')).to_be_visible(timeout=30000)
        controls.get_by_role('combobox',name='Reviewing as',exact=True).select_option(label='Jordan Blake')
        # Publishing may leave PDF already connected; ensure it can be reconnected exactly.
        page.locator('#step-files').click();page.locator('#open-drawing-manager').click()
        page.locator('#files').set_input_files(drawing)
        expect(page.locator('#status')).to_contain_text('already connected',timeout=30000)
        manager.get_by_role('button',name='Done',exact=True).click()
        page.locator('#step-review').click()
    page.locator('#review-drawings-tab').click()
    page.locator('#result-rows').get_by_role('button',name='A-002',exact=True).click()
    page.get_by_role('button',name='Open sheet review').click()
    rev=page.locator('[data-inspection-field=revision]')
    rev.locator('.inspector-review-action').click();check=page.locator('#check-review')
    expect(check.get_by_role('button',name='Approve exception')).to_be_disabled()
    check.locator('textarea').fill('Design team confirmed intentional revision exception.')
    check.get_by_role('button',name='Approve exception').click()
    expect(rev).to_have_attribute('data-field-qa','pass')
    expect(page.locator('#inspection-qa')).to_contain_text('Passed · approved exceptions')
    page.locator('#close-inspector').click();page.locator('#review-submission-tab').click()
    page.locator('#issue-readiness > summary').click()
    expect(page.locator('#readiness-title')).to_contain_text('eligible for final export')
    expect(page.locator('#review-register-check-status')).to_contain_text('Does not block completion')
    expect(page.locator('#complete-submission')).to_be_disabled()
    original_pack=next(v for k,v in fs.items() if 'DCW-pack-' in k)
    decisions={k:v for k,v in fs.items() if '/decision-' in k}
    if os.environ.get('DCW_GUIDE_WORK'):
        page.locator('#review-signoff-title').locator('..').screenshot(path=shots/'link-review-project.jpg',type='jpeg',quality=85)
    page.locator('#link-review-project').click()
    expect(page.locator('#status')).to_contain_text('Existing extraction, approvals and assignments retained',timeout=30000)
    assert next(v for k,v in fs.items() if 'DCW-pack-' in k)==original_pack
    assert all(fs[k]==v for k,v in decisions.items())
    assert sum(1 for k,v in fs.items() if '/project-link-' in k and v)==1
    # A second reviewer reopening the original folder inherits central project pin.
    other=ctx.new_page();other.on('pageerror',lambda e:errors.append(str(e)));other.on('dialog',lambda d:d.accept());other.goto((root/'release/DC_Wizard.html').as_uri())
    other.locator('#launch-review-options > summary').click();other.locator('#launch-shared-review').click()
    expect(other.locator('#shared-review-tools')).to_contain_text('Shared review')
    expect(other.locator('#profile-file')).to_contain_text('Shared project')
    other.close()
    page.locator('#complete-submission').click();dlg=page.locator('#complete-submission-dialog')
    expect(dlg).to_contain_text('1 recorded exception(s)')
    expect(dlg).to_contain_text('Optional')
    expect(dlg.get_by_role('button',name='Save QA completion')).to_be_enabled()
    expect(dlg).to_contain_text('Expected PDF list not supplied (optional)')
    dlg.get_by_label('Milestone / Submission ref').fill('Accepted revision example')
    dlg.get_by_label('Issue purpose').fill('Coordination')
    dlg.get_by_role('button',name='Close dialog').click()
    page.locator('#complete-submission').click()
    expect(dlg.get_by_label('Milestone / Submission ref')).to_have_value('Accepted revision example')
    expect(dlg.get_by_label('Issue purpose')).to_have_value('Coordination')
    expect(dlg.get_by_label('Completed by')).to_have_value('Jordan Blake')
    dlg.get_by_text('1 recorded exception(s) · included in QA completion',exact=True).click()
    if os.environ.get('DCW_GUIDE_WORK'): dlg.screenshot(path=shots/'complete-submission-exceptions.jpg',type='jpeg',quality=85)
    dlg.get_by_role('button',name='Save QA completion').click()
    expect(page.locator('#status')).to_contain_text('QA complete',timeout=30000)
    records=[json.loads(v) for k,v in fs.items() if k.startswith('/Issue Register/') and v]
    assert len(records)==1,records
    record=records[0];e=record['drawings'][0]['exceptions'][0]
    assert record['actor']=='Jordan Blake'
    assert e['reviewer']=='Jordan Blake' and not e.get('attestedByCompletionReviewer',False),e
    assert e['severity']=='blocking' and e['outcome']=='approve' and 'P02' in e['finding'],e
    assert e['reason']=='Design team confirmed intentional revision exception.' and e['decidedAt'],e
    report=fs['/HTML Reports/'+record['reportName']]
    path=Path('/tmp/dcw-approved-exception-report-'+('solo' if solo else 'shared')+'.html');path.write_text(report)
    report_page=ctx.new_page();report_page.goto(path.as_uri())
    page.set_default_timeout(12000)
    expect(report_page.locator('#report-state')).to_contain_text('approved exceptions recorded')
    expect(report_page.locator('#metric-passed')).to_have_text('1')
    expect(report_page.locator('#metric-failed')).to_have_text('0')
    expect(report_page.locator('#metric-other')).to_have_text('0')
    expect(report_page.locator('#details')).to_contain_text('Design team confirmed intentional revision exception.')
    expect(report_page.locator('#details')).to_contain_text('Jordan Blake')
    report_page.locator('[data-filter=pass]').click()
    expect(report_page.locator('#listing')).to_contain_text('Passed · exceptions')
    report_page.locator('[data-filter=exception]').click()
    expect(report_page.locator('#listing')).to_contain_text('A-002')
    if not solo: report_page.screenshot(path=shots/'qa-exceptions-report.jpg',type='jpeg',quality=85)
    page.locator('#open-issue-register').click()
    expect(page.locator('#issue-register-dialog')).to_contain_text('1 recorded exception')
    assert not errors,errors
    browser.close()
print('Existing unlinked shared review linked without editing pack or decisions; optional mismatches did not block final completion; another reviewer inherited project pin.')
