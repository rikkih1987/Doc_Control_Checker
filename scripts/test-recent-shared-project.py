"""A recent shared project must never open a different folder by accident."""
import hashlib, json, os, uuid
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
root=Path(__file__).resolve().parents[1]
def folder(name):
    project_id=str(uuid.uuid4())
    profile={'type':'hdr-doc-control-project','version':1,'name':name,'templates':[],'rules':{'drawingChecks':[]}}
    publication={'version':1,'projectId':project_id,'publishedAt':'2026-12-23T00:00:00Z','profile':profile}
    content=json.dumps(publication,separators=(',',':'))
    sha=hashlib.sha256(content.encode()).hexdigest()
    return {'name':name,'profile':profile,'pin':{'projectId':project_id,'version':1,'hash':sha,'name':name},'filename':f'profile-1-{sha}.json','content':content}
a,b=folder('Project A'),folder('Project B')
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('DCW_CHROMIUM'),args=['--no-sandbox','--disable-dev-shm-usage'])
    ctx=browser.new_context()
    ctx.add_init_script(script="""(() => {
      const fixtures=FIXTURES;
      window.picked='Project B';
      window.showDirectoryPicker=async()=>{
        const f=fixtures.find(x=>x.name===window.picked);
        const file={kind:'file',async getFile(){return new File([f.content],f.filename);}};
        const profiles={kind:'directory',async *entries(){yield[f.filename,file]},async getFileHandle(n){if(n===f.filename)return file;throw new DOMException('Missing','NotFoundError');}};
        return {kind:'directory',name:f.name,async getDirectoryHandle(n){return n==='Project Profile'?profiles:{kind:'directory',async *entries(){}};}};
      };
    })()""".replace('FIXTURES',json.dumps([a,b])))
    page=ctx.new_page()
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    url=(root/'release'/'DC_Wizard.html').as_uri()
    page.goto(url)
    page.evaluate("""async row=>{await new Promise((resolve,reject)=>{const o=indexedDB.open('hdr-doc-control',1);o.onerror=reject;o.onsuccess=()=>{const t=o.result.transaction('workspace','readwrite');t.objectStore('workspace').put([row],'profiles');t.oncomplete=resolve;t.onerror=reject;};});}""",dict(**a['profile'],projectPin=a['pin']))
    page.close()
    page=ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(url)
    recent=page.get_by_role('button',name='Open Project A')
    expect(recent).to_be_visible()
    recent.click()
    expect(page.locator('#status')).to_contain_text('This folder belongs to “Project B”, not “Project A”')
    expect(page.locator('#project-launch')).to_be_visible()
    expect(page.locator('#workspace')).to_be_hidden()
    expect(page.locator('#launch-recent li')).to_have_count(1)
    page.evaluate("window.picked='Project A'")
    recent.click()
    expect(page.locator('#profile-file')).to_contain_text('Project A')
    expect(page.locator('#project-launch')).to_be_hidden()
    assert not errors,errors
    browser.close()
    print('Recent A rejects folder B before opening the workspace; correct folder A opens.')
