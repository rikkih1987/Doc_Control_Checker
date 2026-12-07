from pathlib import Path
import json
import os
import subprocess
from playwright.sync_api import sync_playwright, expect
from reportlab.pdfgen.canvas import Canvas
root=Path(__file__).resolve().parents[2]
out=Path(os.environ.get('DCW_GUIDE_WORK',root/'tmp'/'workflow-guide'))
(out/'img').mkdir(parents=True,exist_ok=True)
width,height=840,595
def make(n,name,phase,revision):
 f=out/name; c=Canvas(str(f),pagesize=(width,height))
 c.setStrokeColorRGB(.30,.43,.47); c.rect(25,24,790,545)
 c.setFont('Helvetica-Bold',17); c.drawString(42,540,'RIVERSIDE WORKS / STRUCTURAL PLAN')
 c.setStrokeColorRGB(.73,.79,.79)
 for x in range(95,745,82): c.line(x,210,x,475)
 for y in range(216,476,60): c.line(62,y,775,y)
 c.setStrokeColorRGB(.13,.28,.29);c.setLineWidth(2)
 c.rect(95,216,574,240)
 for x in range(95,700,82):
  for y in range(216,457,60): c.rect(x-3,y-3,6,6,fill=1,stroke=0)
 c.setLineWidth(.6); c.rect(410,24,405,150)
 for y in [54,82,110,138,165]: c.line(410,y,815,y)
 c.line(485,24,485,165)
 for yp,label,val in [(145,'Drawing no.',n),(117,'Title','Level 01 general arrangement'),(89,'Revision',revision),(61,'Status',phase),(34,'History',f'{revision} 2026-12-04 Review issue')]:
  c.setFont('Helvetica',9);c.drawString(424,yp,label);c.setFont('Helvetica',14);c.drawString(502,yp,val)
 c.save();return f
number1='S-2000A-A100.5.0'; number2='S-2000B-A101.5.0'
file1=make(number1,number1+'_P01.pdf','S2','P01')
file2=make(number2,number2+'_P02.pdf','S3','P01')
def box(y): return dict(x=.59,y=(595-y-15)/595,width=.37,height=20/595)
layout=dict(version=4,name='Riverside A3 title block',boxes={k:box(y) for k,y in [('number',145),('title',117),('revision',89),('status',61),('history',34)]})
layout['boxes']['titleBlock']=dict(x=.488,y=.706,width=.482,height=.253)
segments=[
 dict(name='Discipline',rule=dict(kind='allowed',value='S,A')),
 dict(name='Sequence',separator='-',suffixes='A,B',rule=dict(kind='range',digits=4,min=1000,max=1999),
      conditions=[dict(source=0,values='S',rule=dict(kind='range',digits=4,min=1000,max=2000))]),
 dict(name='Type',separator='-',rule=dict(kind='mask',value='@###')),
 dict(name='Zone',separator='.',rule=dict(kind='range',digits=1,min=0,max=9)),
 dict(name='Part',separator='.',rule=dict(kind='range',digits=1,min=0,max=9))
]
checks=[{'field':f,'kind':k} for f,k in [('pdfPages','singlePage'),('number','required'),('number','unique'),('title','required'),('revision','required'),('filename','filenameRevision')]]
checks.append(dict(field='number',kind='segments',segments=segments))
profile=dict(type='hdr-doc-control-profile',version=1,name='Riverside Works',templates=[layout],rules=dict(drawingChecks=checks,drawingPackages=[dict(name='Structures',phrases=['Structural plan','Riverside Works','Level 01 general arrangement'],match='any',source='auto',area='page')]))
profile['rules']['referenceMapping']=dict(sheet='CSV',header=1,first=2,last=3,columns={
 'number':dict(index=1,heading='Drawing number'),
 'title':dict(index=2,heading='Drawing title',mode='normalised'),
 'revision':dict(index=3,heading='Revision',mode='exact'),
 'status':dict(index=4,heading='Status',mode='normalised'),
},scope=dict(index=4,heading='Status',values=['S2']))
reference="Drawing number,Drawing title,Revision,Status\n"+f"{number1},Level 01 general arrangement,P01,S2\n{number2},Level 01 general arrangement,P02,S2\n"
share={'/':None}
def io(source,method,path,arg=None):
 if method=='children':
  prefix=path.strip('/')+'/' if path!='/' else ''
  return [[raw[len(prefix):],value is None] for raw,value in list(share.items()) if raw.startswith(prefix) and raw!=path and '/' not in raw[len(prefix):] and raw[len(prefix):]]
 if method=='exists':
  if path not in share and arg:share[path]=None if arg=='directory' else ''
  return path in share
 if method=='get':return share[path]
 if method=='write':share[path]=arg
 if method=='remove':share.pop(path,None)
init="""(() => {
let dir=path=>({kind:'directory',name:'Riverside QA share',
async *entries(){for(const [name,folder] of await fs('children',path)){const sub=path==='/'?name:path+'/'+name;yield [name,folder?dir(sub):file(sub)];}},
async getDirectoryHandle(name,opts){const sub=path==='/'?name:path+'/'+name;if(!await fs('exists',sub,opts?.create?'directory':null))throw new DOMException('Missing','NotFoundError');return dir(sub);},
async getFileHandle(name,opts){const sub=path==='/'?name:path+'/'+name;if(!await fs('exists',sub,opts?.create?'file':null))throw new DOMException('Missing','NotFoundError');return file(sub);},
async removeEntry(name){return fs('remove',path==='/'?name:path+'/'+name);}});
let file=path=>({kind:'file',async getFile(){return new File([await fs('get',path)],path.split('/').pop());},async createWritable(){let text;return {write(t){text=t},async close(){await fs('write',path,text)},abort(){}}}});
window.showDirectoryPicker=async()=>dir('/');window.showSaveFilePicker=undefined;
})()"""
def run():
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path=os.environ.get('DCW_CHROMIUM'),args=['--no-sandbox','--disable-dev-shm-usage'])
  ctx=browser.new_context(accept_downloads=True,viewport={'width':1390,'height':1000},device_scale_factor=1)
  ctx.expose_binding('fs',io);ctx.add_init_script(init)
  page=ctx.new_page();page.set_default_timeout(8000)
  page.on('dialog',lambda d:d.accept())
  page.goto((root/'release/DC_Wizard.html').as_uri())
  def role(name, scope=page):return scope.get_by_role('button',name=name,exact=True)
  def click(name, scope=page):role(name,scope).click()
  def shot(name,selector=None):
   path=str(out/'img'/f'{name}.jpg')
   if selector:
    section=page.locator(selector);expect(section).to_be_visible()
    section.screenshot(path=path,type='jpeg',quality=73)
   else:
    page.evaluate('window.scrollTo(0,0)')
    page.screenshot(path=path,type='jpeg',quality=73)
   print(name,flush=True)
  page.locator('#import-profile').set_input_files(dict(name='demo.profile.json',mimeType='application/json',buffer=json.dumps(profile).encode()))
  expect(page.locator('#profile-file')).to_contain_text('Riverside Works')
  page.locator('#setup-pdf').set_input_files(file1)
  expect(page.locator('#sheet')).to_be_visible(timeout=10000)
  shot('setup')
  click('Manage project')
  d=page.locator('#manage-project-dialog')
  shot('manage','#manage-project-dialog')
  click('Team',d)
  d=page.locator('#team-directory-dialog')
  click('Paste list',d);d.locator('textarea').fill('Alex Morgan\nPriya Shah\nJordan Blake')
  click('Add 3 valid entries',d)
  shot('directory','#team-directory-dialog')
  click('Save team list',d)
  row=page.locator('#manage-project-dialog').get_by_role('row').filter(has_text='Riverside Works')
  click('Edit team',row)
  d=page.locator('#profile-team-dialog')
  for name,rolevalue in [('Alex Morgan','lead'),('Priya Shah','lead'),('Jordan Blake','reviewer')]:
   d.get_by_label('Role for '+name).select_option(rolevalue)
  shot('team','#profile-team-dialog')
  click('Save profile team',d)
  click('Done',page.locator('#manage-project-dialog'))
  page.locator('#step-verification').click()
  page.locator('#reference-section > summary').click()
  saved_reference=page.locator('#saved-reference-mapping')
  saved_reference.locator('summary').click()
  expect(saved_reference).to_contain_text('CSV')
  expect(saved_reference).to_contain_text('Exact text')
  shot('saved-reference','#saved-reference-mapping')
  page.locator('#reference-section > summary').click()
  check=page.locator('#extra-checks tr').filter(has_text='DISCIPLINE')
  check.get_by_role('button',name='Edit Drawing number check',exact=True).click()
  d=page.locator('#drawing-check-dialog')
  d.locator('#drawing-check-test-controls input').fill(number1)
  click('Run sample test',d)
  d.locator('#drawing-check-test-controls input').fill('A-2000A-A100.5.0')
  click('Run sample test',d)
  shot('check','#drawing-check-dialog')
  click('Cancel',d)
  page.locator('#drawing-packages-settings > summary').click()
  click('Matching phrases for Structures')
  shot('phrases','#matching-phrases-dialog')
  click('Cancel',page.locator('#matching-phrases-dialog'))
  package=page.locator('.drawing-package').filter(has_text='Package: Structures')
  look=package.get_by_label('Look in',exact=True)
  look.select_option('field:title')
  click('Apply project rules')
  look.select_option('custom')
  area=page.get_by_role('dialog',name='Map package area')
  expect(area.get_by_role('status')).to_contain_text('Drag a box')
  for label,value in [('Left (%)','4'),('Top (%)','5'),('Width (%)','65'),('Height (%)','10')]:
   area.get_by_label(label,exact=True).fill(value)
  expect(area.locator('.package-area-rect')).to_be_visible()
  shot('package-area','.package-area-dialog')
  click('Save package area',area)
  expect(look).to_have_value('custom')
  look.select_option('field:title')
  click('Apply project rules')
  page.locator('#step-files').click()
  click('Expected drawings')
  d=page.locator('#expected-drawings-dialog')
  click('Paste list',d); d.locator('textarea').fill(file1.name+'\n'+file2.name+'\n'+file1.name)
  shot('expected','#expected-drawings-dialog')
  click('Add 2 valid entries',d);click('Save expected list',d)
  click('Manage drawings')
  manager=page.locator('#drawing-manager')
  page.locator('#files').set_input_files(file1)
  expect(manager.get_by_text('1 PDF connected',exact=False)).to_be_visible()
  page.locator('#files').set_input_files(file2)
  expect(manager.get_by_role('row')).to_have_count(3)
  manager.get_by_role('searchbox').fill('A100')
  manager.get_by_role('combobox',name='Drawing status').select_option('Awaiting extraction')
  expect(manager.get_by_role('row')).to_have_count(2)
  click('Select all filtered',manager)
  manager.get_by_label('Manual package name').fill('Zone A')
  click('Assign package',manager)
  expect(manager.get_by_text('Manual: Zone A',exact=True)).to_be_visible()
  manager.get_by_role('searchbox').fill('')
  manager.get_by_role('combobox',name='Drawing status').select_option('')
  click('Done',manager)
  page.locator('#scan').click()
  expect(page.locator('#results-title')).to_be_visible(timeout=25000)
  page.locator('#step-files').click()
  click('Manage drawings')
  expect(manager.get_by_text('Automatic: Structures',exact=True)).to_have_count(2)
  click('Done',manager)
  page.locator('#step-verification').click()
  section=page.locator('#drawing-packages-settings')
  if not section.evaluate('(el) => el.open'): section.locator('summary').click()
  look.select_option('custom')
  click('Apply project rules')
  click('Refresh package groups')
  expect(page.get_by_text('Package groups refreshed. Review decisions unchanged.',exact=True)).to_be_visible(timeout=25000)
  page.locator('#step-files').click()
  click('Manage drawings')
  manager.get_by_role('combobox',name='Drawing package').select_option(label='Zone A')
  expect(manager.get_by_text('Automatic: Structures',exact=True)).to_be_visible()
  expect(manager.get_by_text('Manual: Zone A',exact=True)).to_be_visible()
  manager.get_by_role('combobox',name='Drawing package').select_option('')
  manager.get_by_role('checkbox',name='Select '+file1.name,exact=True).check()
  shot('intake','#drawing-manager')
  manager.get_by_label('Manual package name').fill('Zone A')
  click('Remove manual package',manager)
  expect(manager.get_by_text('Manual: Zone A',exact=True)).to_have_count(0)
  expect(manager.get_by_text('Automatic: Structures',exact=True)).to_have_count(2)
  click('Assign package',manager)
  expect(manager.get_by_text('Manual: Zone A',exact=True)).to_be_visible()
  click('Done',manager)
  page.locator('#step-review').click()
  page.get_by_role('row').filter(has_text='Filename revision').get_by_role('button',name=number2,exact=True).click()
  page.wait_for_timeout(700)
  shot('review')
  panel=page.locator('#check-review')
  panel.locator('textarea').fill('Verified fixture exception')
  click('Approve exception',panel)
  expect(panel).to_be_hidden()
  page.locator('#review-state').select_option('approve')
  page.get_by_role('row').filter(has_text='Filename revision').get_by_role('button',name=number2,exact=True).click()
  expect(panel).to_contain_text('Decision · Approved')
  click('Clear decision',panel)
  page.locator('#review-state').select_option('attention')
  open_filename=page.get_by_role('row').filter(has_text='Filename revision').get_by_role('button',name=number2,exact=True)
  open_filename.click()
  page.locator('#review-select-page').click()
  page.locator('#review-preview-bulk').click()
  page.locator('#review-bulk-reason').fill('Verified via batch review')
  page.locator('#review-bulk-apply').click()
  expect(panel).to_be_hidden()
  page.locator('#review-state').select_option('approve')
  open_filename.click()
  click('Clear decision',panel)
  page.locator('#review-state').select_option('attention')
  page.locator('#manage-exports').click()
  exports=page.locator('#manage-exports-dialog')
  expect(exports).to_be_visible()
  expect(exports.get_by_label('Export heading for Drawing number',exact=True)).to_be_visible()
  shot('exports','#manage-exports-dialog')
  click('Cancel',exports)
  page.locator('#step-verification').click()
  page.locator('#reference-section > summary').click()
  page.locator('#reference-file').set_input_files(dict(name='Riverside issue register.csv',mimeType='text/csv',buffer=reference.encode()))
  expect(page.locator('#apply-reference')).to_be_enabled()
  page.locator('#apply-reference').click()
  page.locator('#step-compare').click()
  expect(page.get_by_role('cell',name='Partial match',exact=True)).to_be_visible()
  shot('compare','#compare-panel')
  page.locator('#step-review').click()
  click('Share this review')
  page.locator('#shared-review-tools').get_by_role('combobox',name='Publishing as',exact=True).select_option(label='Alex Morgan')
  shot('publish','#shared-review-tools')
  click('Choose folder & publish')
  sh=page.locator('#shared-review-tools')
  expect(sh.get_by_text('Shared review · lead view')).to_be_visible()
  click('Select this page',sh)
  sh.get_by_role('combobox',name='Assign to',exact=True).select_option(label='Jordan Blake')
  click('Assign selected',sh)
  expect(sh.get_by_role('cell',name='Jordan Blake',exact=True).first).to_be_visible()
  shot('assign','#shared-review-tools')
  sh.get_by_role('combobox',name='Reviewing as',exact=True).select_option(label='Jordan Blake')
  expect(sh.get_by_text('Shared review · My queue')).to_be_visible()
  shot('queue','#shared-review-tools')
  page.locator('#step-files').click()
  click('Manage drawings')
  expect(manager.get_by_text('This shared drawing set is locked.',exact=False)).to_be_visible()
  expect(role('Assign package',manager)).not_to_be_visible()
  expect(role('Remove selected PDFs',manager)).not_to_be_visible()
  click('Done',manager)
  build = os.environ.get('DCW_GUIDE_BUILD_COMMIT') or subprocess.check_output(
   ['git','rev-parse','--short=7','HEAD'],cwd=root,text=True).strip()
  (out/'build.json').write_text(json.dumps({'commit':build}))
  browser.close()
run()
