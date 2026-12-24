"""Exercise shared profiles, strict QA and the register through the offline build."""
import json, os, io
from openpyxl import load_workbook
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
profile['rules']['referenceComparisonMode']='required'
profile['standardsProfile']={'type':'hdr-doc-control-standards','version':1,'id':'11111111-1111-4111-8111-111111111111',
 'revision':2,'name':'Riverside client standards','fields':[],
 'rules':{'drawingChecks':profile['rules']['drawingChecks'],'referenceComparisonMode':'required'}}
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('DCW_CHROMIUM'),args=['--no-sandbox','--disable-dev-shm-usage'])
    ctx=browser.new_context(accept_downloads=True)
    ctx.expose_binding('fs',io_fs);ctx.add_init_script(init)
    def app():
        page=ctx.new_page()
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('dialog',lambda d:d.accept())
        page.goto((root/'release/DC_Wizard.html').as_uri())
        page.set_default_timeout(12000)
        expect(page.locator('#project-launch')).to_be_visible()
        expect(page.locator('#workspace')).not_to_be_visible()
        return page
    first=app()
    first.locator('#project-launch').screenshot(path=shots/'project-launch.jpg',type='jpeg',quality=73)
    first.locator('#import-profile').set_input_files(dict(name='project.profile.json',mimeType='application/json',buffer=json.dumps(profile).encode()))
    expect(first.locator('#profile-file')).to_contain_text('Riverside QA')
    first.locator('#publish-project-profile').click()
    expect(first.locator('#status')).to_contain_text('Published project setup v1')
    page=app()
    page.locator('#launch-shared').click()
    expect(page.locator('#profile-file')).to_contain_text('v1')
    # Legacy/ad-hoc drawing sets still support late completion labels.
    page.locator('#step-files').click()
    expect(page.locator('#files-panel')).to_be_visible()
    page.locator('#open-expected-pdfs').click()
    d=page.locator('#expected-drawings-dialog')
    d.get_by_role('button',name='Paste list').click();d.locator('textarea').fill(expected)
    d.get_by_role('button',name='Add 1 valid entry').click()
    d.get_by_role('button',name='Save expected list').click()
    page.locator('#open-drawing-manager').click()
    drawing=pdf(expected,'A-002','P03')
    page.locator('#extract-in-batches').uncheck()
    page.locator('#files').set_input_files(drawing)
    manager=page.locator('#drawing-manager')
    expect(manager.get_by_text('1 PDF connected',exact=False)).to_be_visible()
    manager.get_by_role('button',name='Done',exact=True).click()
    page.locator('#scan').click()
    expect(page.locator('#results-summary')).to_contain_text('1 sheet',timeout=30000)
    page.locator('#reviewer-identity-select').select_option(label='Alex Morgan')
    page.locator('#review-submission-tab').click()
    page.locator('#complete-submission').click()
    dlg=page.locator('#complete-submission-dialog')
    expect(dlg).to_contain_text('not been reviewed')
    expect(dlg).to_contain_text('reference register')
    dlg.get_by_role('button',name='Back to review').click()
    page.locator('#review-drawings-tab').click()
    page.locator('#review-drawings-pane').get_by_role('checkbox',name='Select A-002 page 1',exact=True).check()
    page.locator('#bulk-confirm').click()
    page.locator('#step-compare').click()
    page.locator('#previous-register').set_input_files(csv(reference.replace('P03','P04')))
    expect(page.locator('#compare-source')).to_contain_text('Read')
    page.locator('#step-review').click()
    expect(page.locator('#review-register-check-status')).to_contain_text('Required · 1 not matched')
    page.locator('#review-submission-tab').click()
    page.locator('#complete-submission').click()
    expect(dlg).to_contain_text('do not fully match')
    dlg.get_by_role('button',name='Back to review').click()
    page.locator('#step-compare').click()
    page.locator('#previous-register').set_input_files(csv(reference))
    expect(page.locator('#compare-policy-status')).to_contain_text('All submitted drawings match')
    page.locator('#step-review').click()
    def completion():
        page.locator('#review-submission-tab').click()
        page.locator('#complete-submission').click()
        expect(dlg).to_be_visible()
        dlg.get_by_label('Submission name / package').fill('Structures 01')
        dlg.get_by_label('Issue purpose').fill('Coordination')
        expect(dlg.get_by_label('Completed by')).to_have_value('Alex Morgan')
        return dlg.get_by_role('button',name='Save QA completion')
    save=completion()
    local=dlg.locator('input[type=file]')
    local.set_input_files(csv(reference.replace('P03','P04')))
    save.click()
    expect(dlg).to_contain_text('reference register changed')
    dlg.get_by_role('button',name='Close dialog',exact=True).click()
    expect(page.locator('#review-register-check-status')).to_contain_text('Refresh needed')
    page.locator('#step-compare').click()
    page.locator('#previous-register').set_input_files(csv(reference))
    expect(page.locator('#compare-policy-status')).to_contain_text('All submitted drawings match')
    page.locator('#step-review').click()
    save=completion()
    local.set_input_files(csv(reference))
    dlg.screenshot(path=shots/'complete-submission.jpg',type='jpeg',quality=73)
    fail[0]=True
    save.click()
    expect(dlg).to_contain_text('Network write interrupted')
    assert not any(v for k,v in fs.items() if k.startswith('/Issue Register/'))
    save.click()
    expect(dlg).not_to_be_visible()
    expect(page.locator('#status')).to_contain_text('QA complete')
    completion()
    local.set_input_files(csv(reference));dlg.get_by_role('button',name='Save QA completion').click()
    expect(page.locator('#status')).to_contain_text('Already recorded')
    assert sum(bool(v) for k,v in fs.items() if k.startswith('/Issue Register/'))==1
    page.locator('#open-issue-register').click()
    reg=page.locator('#issue-register-dialog')
    expect(reg).to_contain_text('A-002')
    expect(reg).to_contain_text('P03')
    reg.screenshot(path=shots/'issue-register.jpg',type='jpeg',quality=73)
    reg.get_by_role('button',name='Submission history').click()
    expect(reg).to_contain_text('Structures 01')
    with page.expect_download() as event: reg.get_by_role('button',name='Download final QA report').click()
    content=Path(event.value.path()).read_text()
    assert 'QA complete · not proof of issue' in content
    assert 'Riverside client standards' in content
    assert all(json.loads(v)['standardsProfile']['revision']==2 for k,v in fs.items() if k.startswith('/Issue Register/') and v)
    reg.get_by_role('button',name='Close dialog').click()
    # A second publisher may update the shared rules without repinning the first review.
    # A no-op publishing action must retain v1.
    first.locator('#step-template').click()
    first.locator('#publish-project-profile').click()
    expect(first.locator('#status')).to_contain_text('Published project setup v1')
    reread=app();reread.locator('#launch-shared').click()
    expect(reread.locator('#profile-file')).to_contain_text('v1')
    reread.locator('#open-issue-register').click()
    expect(reread.locator('#issue-register-dialog')).to_contain_text('A-002')
    # Attach named details to an existing legacy review before publishing its snapshot.
    page.locator('#edit-submission-details').click()
    sub=page.locator('#submission-details-dialog')
    for key,value in [('reference','Structures 02'),('milestone','Stage 4'),('package','Structures'),('purpose','Coordination')]:
        sub.locator('#submission-detail-'+key).fill(value)
    sub.get_by_role('button',name='Start submission',exact=True).click()
    page.locator('.shared-review-menu summary').click()
    page.get_by_role('button',name='Share this review',exact=True).click()
    controls=page.locator('#shared-review-tools')
    controls.get_by_role('combobox',name='Publishing as',exact=True).select_option(label='Alex Morgan')
    page.get_by_role('button',name='Choose folder & publish').click()
    expect(controls.get_by_text('Shared review · All drawings')).to_be_visible()
    page.locator('#step-files').click();page.locator('#open-drawing-manager').click()
    page.locator('#files').set_input_files(drawing)
    expect(manager.get_by_role('status').filter(has_text='1 already connected')).to_be_visible()
    manager.get_by_role('button',name='Done',exact=True).click()
    page.locator('#step-review').click()
    controls.get_by_role('combobox',name='Reviewing as',exact=True).select_option(label='Jordan Blake')
    expect(page.locator('#complete-submission')).to_be_enabled()
    # Jordan has the same capabilities as Alex; complete the entire review as Jordan.
    controls.locator('.shared-review-menu summary').click()
    expect(controls.get_by_role('button',name='Assignments',exact=True)).to_be_visible()
    expect(controls.get_by_role('button',name='Team members',exact=True)).to_be_visible()
    controls.locator('.shared-review-menu summary').click()
    controls.get_by_role('button',name='My assigned drawings',exact=True).click()
    expect(controls.get_by_text('Shared review · My assigned drawings')).to_be_visible()
    expect(page.locator('#complete-submission')).to_be_enabled()
    controls.get_by_role('button',name='Show all drawings',exact=True).click()
    page.locator('#review-drawings-tab').click()
    page.locator('#review-drawings-pane').get_by_role('checkbox',name='Select A-002 page 1',exact=True).check()
    if page.locator('#bulk-confirm').is_enabled(): page.locator('#bulk-confirm').click()
    expect(page.locator('#export-final-register')).to_be_enabled()
    page.locator('#review-submission-tab').click()
    page.locator('#complete-submission').click()
    expect(dlg.get_by_label('Submission name / package')).to_have_value('Structures 02')
    expect(dlg.get_by_label('Issue purpose')).to_have_value('Coordination')
    expect(dlg.get_by_label('Completed by')).to_be_disabled()
    expect(dlg.get_by_label('Completed by')).to_have_value('Jordan Blake')
    dlg.locator('input[type=file]').set_input_files(csv(reference))
    dlg.get_by_role('button',name='Save QA completion').click()
    expect(page.locator('#status')).to_contain_text('QA complete')
    assert sum(bool(v) for k,v in fs.items() if k.startswith('/Issue Register/'))==2
    # A colleague opens the same shared review in another browser tab, stages
    # only a matching PDF into their own separate local folder and clears it.
    reviewer=app();reviewer.locator('#launch-review-options > summary').click()
    reviewer.locator('#launch-shared-review').click()
    expect(reviewer.locator('#shared-review-tools')).to_contain_text('Shared review',timeout=20000)
    expect(reviewer.locator('#submission-details-banner')).to_contain_text('Structures 02')
    expect(reviewer.locator('#submission-details-banner')).to_contain_text('Stage 4')
    expect(reviewer.locator('#edit-submission-details')).to_be_hidden()
    reviewer.locator('#step-files').click()
    reviewer.locator('#extraction-performance > summary').click()
    reviewer.locator('#local-staging-settings summary').click()
    reviewer.locator('#local-staging-start').click()
    expect(reviewer.locator('#local-staging-status')).to_contain_text('Local staging active')
    reviewer.locator('#open-drawing-manager').click()
    reviewer.locator('#files').set_input_files([drawing,pdf('unrelated.pdf','A-999','P03')])
    expect(reviewer.locator('#status')).to_contain_text('1 published PDFs reconnected',timeout=30000)
    staged=[v for k,v in fs.items() if k.startswith('/local-scratch/') and k.endswith('.pdf')]
    assert len(staged)==1 and bytes(staged[0])==drawing['buffer']
    reviewer.locator('#drawing-manager').get_by_role('button',name='Done',exact=True).click()
    reviewer.locator('#local-staging-clear').click()
    expect(reviewer.locator('#local-staging-status')).to_contain_text('Local staging off')
    assert not any(k.startswith('/local-scratch/') for k in fs)
    assert sum(bool(v) for k,v in fs.items() if k.startswith('/Issue Register/'))==2


    # Central completed-submission baseline remains separate from the required
    # register and works against a fresh drawing set with no carried decisions.
    page.locator('#step-compare').click()
    page.locator('#compare-previous-tab').click()
    page.locator('#load-previous-submissions').click()
    pick=page.locator('#previous-submission-picker')
    expect(pick.locator('option').filter(has_text='Structures 01')).to_have_count(1,timeout=30000)
    prior=pick.locator('option').filter(has_text='Structures 01').get_attribute('value')
    pick.select_option(prior)
    expect(page.locator('#previous-submission-rows')).to_contain_text('Unchanged')
    expect(page.locator('#previous-submission-details')).to_contain_text('Identical recorded PDF SHA-256 hash and page')
    with page.expect_download() as previous_workbook:
        page.locator('#previous-submission-export-excel').click()
    report=load_workbook(io.BytesIO(previous_workbook.value.path().read_bytes()))
    assert report.sheetnames==['Summary','Drawing details','Field details','Processing details'], report.sheetnames
    details=report['Drawing details']
    assert details['A2'].value=='A-002' and details['B2'].value=='Unchanged'
    assert details.freeze_panes=='C2' and details.auto_filter.ref=='A1:J2'
    page.locator('#compare-reference-tab').click()
    expect(page.locator('#compare-policy-status')).to_contain_text('All submitted drawings match')

    fresh=app()
    fresh.locator('#launch-shared').click()
    expect(fresh.locator('#profile-file')).to_contain_text('v1')
    fresh.locator('#start-new-submission').click()
    submission=fresh.locator('#submission-details-dialog')
    expect(submission).to_be_visible()
    submission.get_by_role('button',name='Start new submission',exact=True).click()
    expect(submission).to_contain_text('submission reference')
    for key,value in [('reference','Structures 03'),('milestone','Stage 4'),('package','Structures'),('purpose','For Construction')]:
        submission.locator('#submission-detail-'+key).fill(value)
    if os.environ.get('DCW_GUIDE_WORK'):
        submission.screenshot(path=shots/'start-submission.jpg',type='jpeg',quality=90)
    submission.get_by_role('button',name='Start new submission',exact=True).click()
    expect(fresh.locator('#submission-details-banner')).to_contain_text('Structures 03')
    expect(fresh.locator('#submission-details-banner')).to_contain_text('Stage 4')
    fresh.locator('#open-expected-pdfs').click()
    expected_dialog=fresh.locator('#expected-drawings-dialog')
    expected_dialog.get_by_role('button',name='Paste list').click()
    expected_dialog.locator('textarea').fill('A-003.pdf')
    expected_dialog.get_by_role('button',name='Add 1 valid entry').click()
    expected_dialog.get_by_role('button',name='Save expected list').click()
    fresh.locator('#open-drawing-manager').click()
    fresh.locator('#extract-in-batches').uncheck()
    fresh.locator('#files').set_input_files(pdf('A-003.pdf','A-003','P03'))
    expect(fresh.locator('#drawing-manager').get_by_text('1 PDF connected',exact=False)).to_be_visible()
    fresh.locator('#drawing-manager').get_by_role('button',name='Done',exact=True).click()
    fresh.locator('#scan').click()
    expect(fresh.locator('#results-summary')).to_contain_text('1 sheet',timeout=30000)
    fresh.locator('#step-compare').click()
    fresh.locator('#compare-previous-tab').click()
    expect(fresh.locator('#previous-submission-results')).not_to_be_visible()
    fresh.locator('#load-previous-submissions').click()
    expect(fresh.locator('#previous-submission-picker option').filter(has_text='Structures 01')).to_have_count(1)
    fresh.locator('#previous-submission-picker').select_option(prior)
    expect(fresh.locator('#previous-submission-rows')).to_contain_text('New drawing')
    expect(fresh.locator('#previous-submission-rows')).to_contain_text('Missing from current set')
    if os.environ.get('DCW_GUIDE_WORK'):
        fresh.locator('#compare-panel').screenshot(path=shots/'previous-submission.jpg',type='jpeg',quality=90)
    fresh.locator('#compare-reference-tab').click()
    expect(fresh.locator('#compare-policy-status')).to_contain_text('Required')
    assert sum(bool(v) for k,v in fs.items() if k.startswith('/Issue Register/'))==2
    expect(fresh.locator('#submission-details-banner')).to_contain_text('For Construction')
    # Backup/reopen preserves the same submission identity and values.
    fresh.locator('#open-review-recovery').click()
    with fresh.expect_download() as backup:fresh.locator('#save-session').click()
    backup_data=json.loads(Path(backup.value.path()).read_text())
    assert backup_data['submissionDetails']['milestone']=='Stage 4'
    restored=app()
    restored.locator('#launch-review-options > summary').click()
    restored.locator('#open-session').set_input_files(dict(name='review.backup.json',mimeType='application/json',buffer=json.dumps(backup_data).encode()))
    expect(restored.locator('#submission-details-banner')).to_contain_text('Structures 03')
    restored.close()
    fresh.locator('#previous-register').set_input_files(csv('Drawing number,Revision\nA-003,P03\n'))
    expect(fresh.locator('#compare-policy-status')).to_contain_text('All submitted drawings match')
    fresh.locator('#step-review').click()
    fresh.locator('#reviewer-identity-select').select_option(label='Alex Morgan')
    fresh.locator('#review-drawings-tab').click()
    fresh.get_by_role('checkbox',name='Select A-003 page 1',exact=True).check()
    fresh.locator('#bulk-confirm').click()
    fresh.locator('#review-submission-tab').click()
    fresh.locator('#complete-submission').click()
    named=fresh.locator('#complete-submission-dialog')
    expect(named.get_by_label('Submission name / package')).to_have_value('Structures 03')
    expect(named.get_by_label('Issue purpose')).to_have_value('For Construction')
    expect(named).to_contain_text('Stage 4')
    assert named.get_by_role('button',name='Save QA completion').is_visible(), named.inner_text()
    named.locator('input[type=file]').set_input_files(csv('Drawing number,Revision\nA-003,P03\n'))
    named.get_by_role('button',name='Save QA completion').click()
    expect(fresh.locator('#status')).to_contain_text('QA complete')
    records=[json.loads(v) for k,v in fs.items() if k.startswith('/Issue Register/') and v]
    declared=next(record for record in records if record['name']=='Structures 03')
    assert declared['submissionDetails']==backup_data['submissionDetails']
    assert declared['purpose']=='For Construction'
    assert 'Stage 4' in fs['/HTML Reports/'+declared['reportName']]
    assert len(records)==3
    fresh.locator('#open-issue-register').click()
    issue=fresh.locator('#issue-register-dialog')
    issue.get_by_role('button',name='Submission history').click()
    expect(issue).to_contain_text('Structures 03')
    expect(issue).to_contain_text('Stage 4')
    if os.environ.get('DCW_GUIDE_WORK'):
        issue.screenshot(path=shots/'issue-register.jpg',type='jpeg',quality=82)
    assert not errors,errors
    ctx.close();browser.close()
    print('Shared profile, Compare freshness, fail/retry, idempotency, register and final report passed.')
