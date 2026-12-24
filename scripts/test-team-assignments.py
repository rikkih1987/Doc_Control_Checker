"""Dedicated team tab, personal scope, cross-reviewer filters and shared sync."""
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
fail_read=[False]
def io_fs(source,method,path,arg=None):
    if method=='children':
        if fail_read[0]:raise RuntimeError('Folder unavailable')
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
    ctx=browser.new_context(accept_downloads=True,viewport={'width':1500,'height':1000})
    ctx.expose_binding('fs',io_fs);ctx.add_init_script(init)
    def app():
        page=ctx.new_page()
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('dialog',lambda d:d.accept())
        page.goto((root/'release/DC_Wizard.html').as_uri())
        page.set_default_timeout(15000)
        return page
    page=app()
    page.locator('#import-profile').set_input_files(dict(name='project.json',mimeType='application/json',buffer=json.dumps(profile).encode()))
    expect(page.locator('#profile-file')).to_contain_text('Riverside QA')
    page.locator('#step-files').click();page.locator('#open-drawing-manager').click()
    page.locator('#extract-in-batches').uncheck()
    files=[pdf(f'A-{n:03}.pdf',f'A-{n:03}',rev) for n,rev in [(1,'P02'),(2,'P03'),(3,'P01'),(4,'P03')]]
    page.locator('#files').set_input_files(files)
    expect(page.locator('#drawing-manager').get_by_text('4 PDFs connected',exact=False)).to_be_visible()
    page.locator('#drawing-manager').get_by_role('button',name='Done').click()
    page.locator('#scan').click()
    expect(page.locator('#results-summary')).to_contain_text('4 sheets',timeout=30000)
    expect(page.locator('#review-team-tab')).to_be_hidden()
    page.locator('#shared-review-tools .shared-review-menu summary').click()
    page.get_by_role('button',name='Share this review',exact=True).click()
    controls=page.locator('#shared-review-tools')
    controls.get_by_role('combobox',name='Publishing as').select_option(label='Alex Morgan')
    page.get_by_role('button',name='Choose folder & publish').click()
    expect(controls.get_by_text('Shared review · All drawings')).to_be_visible()
    dropdown=controls.get_by_role('combobox',name='Reviewing as')
    refresh=controls.get_by_role('button',name='Refresh now')
    menu=controls.locator('.shared-review-menu summary')
    boxes=[control.bounding_box() for control in (dropdown,refresh,menu)]
    assert all(abs(box['height']-boxes[0]['height'])<=2 for box in boxes),boxes
    assert all(abs(box['y']+box['height']-boxes[0]['y']-boxes[0]['height'])<=2 for box in boxes),boxes
    expect(controls.locator('.shared-review-scope-count')).to_have_text('Viewing all 4 drawings')
    expect(controls.locator('.shared-assignments')).to_have_count(0)
    page.locator('#review-team-tab').click()
    team=page.locator('#review-team-pane')
    expect(team).to_be_visible()
    expect(page.locator('#drawing-pdf-viewer')).to_be_hidden()
    expect(team.locator('.team-workload-metrics')).to_contain_text('4Unassigned')
    expect(team.locator('tbody tr')).to_have_count(4)
    for n in [1,2]:
        team.get_by_role('checkbox',name=f'Select A-{n:03} page 1').check()
    expect(team.locator('.team-selection-count')).to_have_text('2 selected')
    team.get_by_label('Assign to',exact=True).select_option(label='Alex Morgan')
    team.get_by_role('button',name='Assign selected').click()
    expect(team.locator('tbody tr').filter(has_text='A-001')).to_contain_text('Alex Morgan')
    team.get_by_role('checkbox',name='Select A-003 page 1').check()
    team.get_by_label('Assign to',exact=True).select_option(label='Jordan Blake')
    team.get_by_role('button',name='Assign selected').click()
    expect(team.locator('tbody tr').filter(has_text='A-003')).to_contain_text('Jordan Blake')
    team.get_by_label('Assignee filter').select_option(label='Jordan Blake')
    expect(team.locator('tbody tr')).to_have_count(1)
    expect(team.locator('tbody tr')).to_contain_text('A-003')
    team.get_by_label('Open issues filter').select_option('clear')
    expect(team.locator('tbody tr')).to_have_count(0)
    team.get_by_role('button',name='Reset',exact=True).click()
    expect(team.locator('tbody tr')).to_have_count(4)
    # The header scope is not a permission or team assignment filter.
    controls.get_by_role('button',name='My assigned drawings',exact=True).click()
    expect(controls.locator('.shared-review-scope-count')).to_have_text('Viewing 2 of 4 drawings · Personal filter')
    expect(page.locator('#review-team-tab')).to_have_attribute('aria-pressed','true')
    expect(team.locator('tbody tr')).to_have_count(4)
    expect(page.locator('#review-personal-scope-label')).to_contain_text('Team view shows everyone')
    if os.environ.get('DCW_GUIDE_WORK'):
        team.screenshot(path=shots/'assign.jpg',type='jpeg',quality=82)
    page.locator('#review-drawings-tab').click()
    expect(page.locator('#results-summary')).to_contain_text('2 sheets of 4')
    expect(page.locator('#review-personal-scope-label')).to_contain_text('2 of 4')
    expect(page.locator('#result-rows tr.drawing-summary')).to_have_count(2)
    expect(page.locator('#result-headers')).to_contain_text('Assigned to')
    if os.environ.get('DCW_GUIDE_WORK'):
        page.locator('#review-workspace-tabs').screenshot(path=shots/'queue.jpg',type='jpeg',quality=82)
    page.locator('#review-team-tab').click()
    team.locator('.team-reviewer-row').filter(has_text='Jordan Blake').click()
    expect(team.locator('tbody tr')).to_have_count(1)
    expect(team.locator('tbody tr')).to_contain_text('A-003')
    # Another reviewer sees all members, including others while working scoped.
    second=app();second.locator('#launch-review-options > summary').click();second.locator('#launch-shared-review').click()
    rc=second.locator('#shared-review-tools')
    rc.get_by_label('Reviewing as',exact=True).select_option(label='Jordan Blake')
    second.locator('#review-team-tab').click()
    other=second.locator('#review-team-pane')
    other.get_by_label('Assignee filter').select_option(label='Alex Morgan')
    expect(other.locator('tbody tr')).to_have_count(2)
    other.get_by_role('checkbox',name='Select A-002 page 1').check()
    other.get_by_label('Assign to').select_option(label='Jordan Blake')
    other.get_by_role('button',name='Assign selected').click()
    expect(other.locator('tbody tr')).to_have_count(1)
    controls.get_by_role('button',name='Refresh now').click()
    expect(team.locator('tbody tr')).to_have_count(2,timeout=20000)
    expect(controls.locator('.shared-review-scope-count')).to_have_text('Viewing 1 of 4 drawings · Personal filter')
    page.locator('#review-show-all-scope').click()
    page.locator('#review-drawings-tab').click()
    expect(page.locator('#result-rows tr.drawing-summary')).to_have_count(4)
    # Save review verifies the shared folder without rewriting other reviewers' decisions.
    before=dict(fs)
    fail_read[0]=True
    page.locator('#save-review-now').click()
    expect(page.locator('#review-save-status')).to_have_attribute('data-save-state','error')
    expect(page.locator('#status')).to_contain_text('could not be verified')
    fail_read[0]=False
    page.locator('#save-review-now').click()
    expect(page.locator('#review-save-status')).to_contain_text('Shared folder checked')
    assert fs==before
    assert not errors,errors
    ctx.close();browser.close()
print('Dedicated tab, all-team counts, individual filters, personal scope and two-reviewer assignment sync verified.')
