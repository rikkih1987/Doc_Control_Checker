"""Publish multiple actual setup PDFs and reopen via shared project in standalone browser."""
import base64,io,json,os
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from reportlab.pdfgen.canvas import Canvas
root=Path(__file__).resolve().parents[1]
def pdf(label,size):
 b=io.BytesIO();c=Canvas(b,pagesize=size);c.drawString(size[0]*.75,size[1]*.1,label);c.save();return b.getvalue()
examples=[('Civil A0',(3370,2384),'civil.pdf'),('MEP A1',(2384,1684),'mep.pdf')]
profile={'type':'hdr-doc-control-project','version':1,'name':'Shared examples','templates':[
 {'name':label,'version':4,'size':{'width':size[0],'height':size[1]},'boxes':{'number':{'x':.7,'y':.8,'width':.25,'height':.15}}}
 for label,size,_ in examples], 'rules':{'drawingChecks':[{'field':'number','kind':'required'}]},
 'setupDrawings':[{'layout':label,'drawing':{'name':name,'page':1,'data':base64.b64encode(pdf(label,size)).decode()}} for label,size,name in examples]}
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
      async createWritable(){let value;return {async write(x){value=x instanceof Blob?Array.from(new Uint8Array(await x.arrayBuffer())):ArrayBuffer.isView(x)?Array.from(x):x},async close(){if(!await fs('write',p,value))throw new Error('Network write interrupted');},async abort(){}}}});
    window.showDirectoryPicker=async opts=>dir(opts?.id==='dc-wizard-local-staging'?'/local-scratch':'/');
})()"""

with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('DCW_CHROMIUM'),args=['--no-sandbox','--disable-dev-shm-usage'])
 ctx=b.new_context(accept_downloads=True);ctx.expose_binding('fs',io_fs);ctx.add_init_script(init)
 def app():
  page=ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept());page.goto((root/'release/DC_Wizard.html').as_uri());return page
 page=app()
 page.locator('#import-profile').set_input_files(dict(name='project.json',mimeType='application/json',buffer=json.dumps(profile).encode()))
 expect(page.locator('#profile-file')).to_contain_text('Shared examples')
 page.locator('#publish-project-profile').click()
 expect(page.locator('#status')).to_contain_text('Published project setup v1',timeout=30000)
 saved=[json.loads(v)['profile'] for k,v in fs.items() if '/Project Profile/profile-' in k][0]
 assert len(saved['setupExamples'])==2
 assert 'setupDrawings' not in saved
 for entry in saved['setupExamples']:
  key='/Example Drawings/'+entry['example']['file']
  original=next(x['drawing']['data'] for x in profile['setupDrawings'] if x['layout']==entry['layout'])
  assert bytes(fs[key])==base64.b64decode(original)
 page=app();page.locator('#launch-shared').click()
 expect(page.locator('#profile-file')).to_contain_text('v1',timeout=30000)
 expect(page.locator('#setup-pdf-status')).to_contain_text('civil.pdf')
 page.locator('#saved-layout-list').get_by_role('button',name='Edit layout MEP A1',exact=True).click()
 expect(page.locator('#setup-pdf-status')).to_contain_text('mep.pdf')
 page.locator('#saved-layout-list').get_by_role('button',name='Edit layout Civil A0',exact=True).click()
 expect(page.locator('#setup-pdf-status')).to_contain_text('civil.pdf')
 page.locator('#publish-project-profile').click()
 expect(page.locator('#status')).to_contain_text('Published project setup v1')
 # Saved local shared-project edits survive reopening the exact publication,
 # but the network publication remains unchanged until Publish is clicked.
 page.locator('#set-default-layout').click()
 expect(page.locator('#layout-save-status')).to_contain_text('Saved on this computer')
 assert len([k for k in fs if '/Project Profile/profile-' in k])==1
 page.close()
 page=app();page.locator('#launch-shared').click()
 expect(page.locator('#layout-save-status')).to_contain_text('Saved on this computer')
 expect(page.locator('#set-default-layout')).to_have_text('Clear default')
 expect(page.locator('#saved-layout-list')).to_contain_text('MEP A1')
 assert len([k for k in fs if '/Project Profile/profile-' in k])==1
 page.locator('#save-all-layouts').click()
 expect(page.locator('#status')).to_contain_text('Published project setup v2')
 page.close();page=app();page.locator('#launch-shared').click()
 expect(page.locator('#profile-file')).to_contain_text('v2')
 expect(page.locator('#set-default-layout')).to_have_text('Clear default')
 expect(page.locator('#layout-save-status')).to_contain_text('published project')
 # Missing example appears unavailable; other layout remains usable.
 civil=next(x['example'] for x in saved['setupExamples'] if x['layout']=='Civil A0')
 fs.pop('/Example Drawings/'+civil['file'])
 page=app();page.locator('#launch-shared').click()
 expect(page.locator('#profile-file')).to_contain_text('v2',timeout=30000)
 expect(page.locator('#setup-pdf-status')).to_contain_text('unavailable')
 page.locator('#saved-layout-list').get_by_role('button',name='Edit layout MEP A1',exact=True).click()
 expect(page.locator('#setup-pdf-status')).to_contain_text('mep.pdf')
 assert not errors,errors
 b.close()
print('Shared publication kept both independent setup PDFs; reopen and missing-example isolation passed.')
