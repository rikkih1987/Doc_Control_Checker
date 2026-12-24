"""Complete an unlinked solo review: exact duplicate diagnostics, persistent reference, no manual sheet acknowledgement."""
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


profile['rules']['drawingChecks']=[{'field':'revision','kind':'allowed','values':['P03']},{'field':'title','kind':'required'}]
profile['rules']['referenceComparisonMode']='optional'
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('DCW_CHROMIUM'),args=['--no-sandbox','--disable-dev-shm-usage'])
    ctx=browser.new_context(accept_downloads=True,viewport={'width':1440,'height':1000})
    ctx.expose_binding('fs',io_fs);ctx.add_init_script(init)
    page=ctx.new_page();page.set_default_timeout(15000)
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('dialog',lambda d:d.accept())
    page.goto((root/'release/DC_Wizard.html').as_uri())
    page.locator('#import-profile').set_input_files(dict(name='project.profile.json',mimeType='application/json',buffer=json.dumps(profile).encode()))
    expect(page.locator('#profile-file')).to_contain_text('Riverside QA')
    page.locator('#step-files').click();page.locator('#open-drawing-manager').click();page.locator('#extract-in-batches').uncheck()
    page.locator('#files').set_input_files([pdf('first.pdf','A-002','P03'),pdf('copy.pdf','A-002','P03'),pdf('exception.pdf','A-003','P02')])
    manager=page.locator('#drawing-manager');expect(manager).to_contain_text('3 PDF',timeout=30000)
    manager.get_by_role('button',name='Done',exact=True).click()
    page.locator('#scan').click();expect(page.locator('#results-summary')).to_contain_text('3 sheets',timeout=30000)
    page.locator('#reviewer-identity-select').select_option(label='Jordan Blake')
    page.locator('#review-drawings-tab').click()
    page.locator('#result-rows').get_by_role('button',name='A-003',exact=True).click()
    page.get_by_role('button',name='Open sheet review').click()
    rev=page.locator('[data-inspection-field=revision]');rev.locator('.inspector-review-action').click()
    check=page.locator('#check-review');check.locator('textarea').fill('Design team confirmed acceptable revision.')
    check.get_by_role('button',name='Approve exception').click()
    expect(page.locator('#inspection-qa')).to_contain_text('Passed · approved exceptions')
    page.locator('#close-inspector').click()
    page.locator('#review-submission-tab').click()
    expect(page.locator('#complete-submission')).to_be_enabled()
    page.locator('#complete-submission').click();dlg=page.locator('#complete-submission-dialog')
    expect(dlg).to_contain_text('2 drawing(s) share 1 duplicate')
    expect(dlg).to_contain_text('first.pdf');expect(dlg).to_contain_text('copy.pdf')
    expect(dlg).not_to_contain_text('not been reviewed')
    expect(dlg.get_by_role('button',name='Save QA completion')).to_have_count(0)
    dlg.get_by_label('Milestone / Submission ref').fill('Stage 4 · QA 02')
    dlg.get_by_label('Issue purpose').fill('Coordination')
    if os.environ.get('DCW_GUIDE_WORK'):dlg.screenshot(path=shots/'complete-submission-duplicates.jpg',type='jpeg',quality=90)
    dlg.get_by_role('button',name='Open copy.pdf page 1 drawing number').click()
    expect(page.locator('#inspection-title')).to_have_text('Sheet review')
    expect(page.locator('[data-inspection-field=number] input')).to_have_value('A-002')
    expect(page.locator('[data-inspection-field=number]').get_by_role('button',name='Verify manually: Drawing number')).to_be_visible()
    page.locator('#close-inspector').click();page.locator('#review-submission-tab').click();page.locator('#complete-submission').click()
    expect(dlg.get_by_label('Milestone / Submission ref')).to_have_value('Stage 4 · QA 02')
    dlg.get_by_role('row').filter(has_text='copy.pdf').get_by_role('button',name='Remove PDF…').click()
    expect(dlg).not_to_be_visible();expect(page.locator('#status')).to_contain_text('Unintended duplicate removed')
    expect(page.locator('#results-summary')).to_contain_text('2 sheets')
    expect(page.locator('#review-signoff-title')).to_contain_text('Ready to link and complete')
    page.locator('#complete-submission').click()
    expect(dlg.get_by_label('Milestone / Submission ref')).to_have_value('Stage 4 · QA 02')
    expect(dlg.get_by_label('Issue purpose')).to_have_value('Coordination')
    expect(dlg).to_contain_text('review stays solo')
    expect(dlg).to_contain_text('Passing checks and accepted exceptions are ready automatically')
    expect(dlg).to_contain_text('Expected PDF list not supplied (optional)')
    expect(dlg.get_by_role('button',name='Save QA completion')).to_be_enabled()
    if os.environ.get('DCW_GUIDE_WORK'):dlg.screenshot(path=shots/'complete-solo-ready.jpg',type='jpeg',quality=90)
    dlg.get_by_role('button',name='Save QA completion').click()
    expect(page.locator('#status')).to_contain_text('QA complete',timeout=30000)
    records=[json.loads(v) for k,v in fs.items() if k.startswith('/Issue Register/') and v]
    assert len(records)==1 and records[0]['sharedReview'] is None
    record=records[0];assert record['actor']=='Jordan Blake'
    assert record['submissionDetails']['reference']=='Stage 4 · QA 02'
    assert len(record['drawings'])==2 and not any('reviewAcknowledgement' in item for item in record['drawings'])
    assert [item['qaDisposition'] for item in record['drawings']]==['passed-configured-checks','accepted-exceptions']
    assert record['drawings'][1]['exceptions'][0]['reviewer']=='Jordan Blake'
    assert not any('DCW-pack-' in key for key in fs)
    report=fs['/HTML Reports/'+record['reportName']]
    path=Path('/tmp/dcw-solo-completed-report.html');path.write_text(report)
    result=ctx.new_page();result.goto(path.as_uri())
    expect(result.locator('#metric-passed')).to_have_text('2')
    expect(result.locator('#report-footer')).to_contain_text('Completed by Jordan Blake')
    expect(result.locator('#report-footer')).to_contain_text('Solo review')
    expect(result.locator('#details')).to_contain_text('no separate manual sheet acknowledgement recorded')
    result.close()
    # Retrying the same review is idempotent.
    page.locator('#complete-submission').click();dlg.get_by_role('button',name='Save QA completion').click()
    expect(page.locator('#status')).to_contain_text('Already recorded',timeout=30000)
    assert sum(1 for k,v in fs.items() if k.startswith('/Issue Register/') and v)==1
    page.locator('#open-issue-register').click()
    expect(page.locator('#issue-register-dialog')).to_contain_text('A-002')
    expect(page.locator('#issue-register-dialog')).to_contain_text('A-003')
    assert not errors,errors
    browser.close()
print('Unlinked solo review completed without sharing or manual sheet acknowledgement; duplicate diagnostics, ref persistence, approved exception, report and idempotent retry verified.')
