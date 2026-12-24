"""Corrected drawing workflow: local QA, equal-role shared review, preserved approvals and version audit."""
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

profile['rules']['referenceComparisonMode']='optional'
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('DCW_CHROMIUM'),args=['--no-sandbox','--disable-dev-shm-usage'])
    ctx=browser.new_context(accept_downloads=True)
    ctx.expose_binding('fs',io_fs);ctx.add_init_script(init)
    def app():
        page=ctx.new_page()
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('dialog',lambda d:d.accept())
        page.goto((root/'release/DC_Wizard.html').as_uri())
        page.set_default_timeout(15000)
        return page
    def backup(page):
        page.locator('#open-review-recovery').click()
        with page.expect_download() as event:page.locator('#save-session').click()
        return json.loads(Path(event.value.path()).read_text())
    def replace(page,new_pdf,solo=False,screenshot=False):
        page.locator('#review-submission-tab').click()
        page.locator('#upload-corrected-review').click()
        dlg=page.locator('#corrected-drawings-dialog')
        expect(dlg).to_be_visible()
        if solo:expect(dlg.get_by_label('Reviewed by')).to_have_value('Alex Morgan')
        dlg.locator('#corrected-pdf-files').set_input_files(new_pdf)
        expect(dlg.get_by_role('button',name='Replace & recheck')).to_be_enabled(timeout=30000)
        assert 'A-001' in dlg.get_by_label('Replace existing drawing').input_value()
        if screenshot and os.environ.get('DCW_GUIDE_WORK'):dlg.screenshot(path=shots/'corrected-drawings.jpg',type='jpeg',quality=83)
        dlg.get_by_role('button',name='Replace & recheck').click()
        expect(dlg).not_to_be_visible(timeout=30000)
        expect(page.locator('#status')).to_contain_text('corrected PDFs applied')
    page=app()
    page.locator('#import-profile').set_input_files(dict(name='project.profile.json',mimeType='application/json',buffer=json.dumps(profile).encode()))
    expect(page.locator('#profile-file')).to_contain_text('Riverside QA')
    page.locator('#step-files').click();page.locator('#open-drawing-manager').click()
    a=pdf('A-001.pdf','A-001','P02');b=pdf('A-002.pdf','A-002','P03')
    page.locator('#extract-in-batches').uncheck()
    page.locator('#files').set_input_files([a,b])
    expect(page.locator('#drawing-manager').get_by_text('2 PDFs connected',exact=False)).to_be_visible(timeout=30000)
    page.locator('#drawing-manager').get_by_role('button',name='Done',exact=True).click()
    page.locator('#scan').click()
    expect(page.locator('#results-summary')).to_contain_text('2 sheets',timeout=30000)
    expect(page.locator('#review-in-progress')).to_be_hidden(timeout=30000)
    page.locator('#reviewer-identity-select').select_option(label='Alex Morgan')
    page.locator('#review-drawings-tab').click()
    page.locator('#review-drawings-pane').get_by_role('checkbox',name='Select A-002 page 1',exact=True).check()
    page.locator('#bulk-confirm').click()
    before=backup(page)
    def by_number(saved,n):
        return next(r for r in saved['rows'] if r['values']['number']['value']==n)
    original=by_number(before,'A-002')['confirmed'];assert original
    replace(page,pdf('A-001.pdf','A-001','P03'),True,True)
    after=backup(page)
    assert len(after['rows'])==2 and by_number(after,'A-002')['confirmed']==original
    assert by_number(after,'A-001')['values']['revision']['value']=='P03' and not by_number(after,'A-001')['confirmed']
    assert after['replacementHistory'][0]['previous']['revision']=='P02'
    # Share the same submission; the second reviewer can replace a previously
    # reviewed drawing without changing the first reviewer's other decisions.
    page.locator('#review-drawings-tab').click()
    page.locator('#review-drawings-pane').get_by_role('checkbox',name='Select A-001 page 1',exact=True).check()
    page.locator('#bulk-confirm').click()
    page.locator('.shared-review-menu summary').click()
    page.get_by_role('button',name='Share this review',exact=True).click()
    controls=page.locator('#shared-review-tools')
    controls.get_by_role('combobox',name='Publishing as',exact=True).select_option(label='Alex Morgan')
    page.get_by_role('button',name='Choose folder & publish').click()
    expect(controls.get_by_text('Shared review · All drawings')).to_be_visible()
    original_shared=backup(page)
    reviewer=app();reviewer.locator('#launch-review-options > summary').click();reviewer.locator('#launch-shared-review').click()
    rc=reviewer.locator('#shared-review-tools')
    expect(rc.get_by_role('combobox',name='Reviewing as',exact=True)).to_be_visible()
    rc.get_by_role('combobox',name='Reviewing as',exact=True).select_option(label='Jordan Blake')
    expect(rc.get_by_text('Shared review · All drawings')).to_be_visible()
    corrected=pdf('A-001.pdf','A-001','P03');corrected['buffer']+=b'\n% second corrected version\n'
    replace(reviewer,corrected)
    rc.get_by_role('button',name='Refresh now').click()
    latest=backup(reviewer)
    assert len(latest['rows'])==2
    assert not by_number(latest,'A-001')['confirmed']
    assert by_number(latest,'A-002')['confirmed']['at']==by_number(original_shared,'A-002')['confirmed']['at']
    assert by_number(latest,'A-002')['confirmed']['issueKey']==by_number(original_shared,'A-002')['confirmed']['issueKey']
    assert len(latest['replacementHistory'])==2 and latest['replacementHistory'][-1]['actorName']=='Jordan Blake'
    controls.get_by_role('button',name='Refresh now').click()
    expect(controls.get_by_role('button',name='Refresh now')).to_be_enabled()
    expect(page.locator('#replacement-history')).to_be_enabled()
    synced=backup(page)
    assert by_number(synced,'A-001')['inputKey']==by_number(latest,'A-001')['inputKey']
    assert by_number(synced,'A-002')['confirmed']['at']==by_number(latest,'A-002')['confirmed']['at']
    assert sum(k.startswith('/DC Wizard changes/replacement-') for k in fs)==1
    reviewer.locator('#review-submission-tab').click()
    reviewer.locator('#replacement-history').click()
    expect(reviewer.locator('#correction-history-dialog')).to_contain_text('Jordan Blake')
    reviewer.locator('#correction-history-dialog').get_by_role('button',name='Close',exact=True).click()
    reviewer.locator('#review-submission-tab').click()
    reviewer.locator('#export-qa-report').click()
    with reviewer.expect_download() as download:reviewer.locator('#qa-export-save').click()
    assert 'Corrected drawing uploaded' in Path(download.value.path()).read_text()
    assert not errors,errors
    ctx.close();browser.close()
    print('Solo and shared corrected PDF replacement, previous failure history, unchanged approval, equal reviewer and sync passed.')
