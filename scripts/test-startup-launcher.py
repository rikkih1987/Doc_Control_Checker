"""Exercise the grouped home screen through the standalone build."""
import json, os
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

root=Path(__file__).resolve().parents[1]
shots=Path(os.environ.get('DCW_GUIDE_WORK','/tmp/no-guide'))/'img'
if os.environ.get('DCW_GUIDE_WORK'): shots.mkdir(parents=True,exist_ok=True)
def payload(name):
    return dict(name=name+'.project.json',mimeType='application/json',buffer=json.dumps({
        'type':'hdr-doc-control-project','version':1,'name':name,'templates':[],
        'rules':{'drawingChecks':[]}
    }).encode())

with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('DCW_CHROMIUM'),args=['--no-sandbox','--disable-dev-shm-usage'])
    ctx=b.new_context(viewport={'width':1440,'height':900},accept_downloads=True)
    ctx.add_init_script("""window.showDirectoryPicker=async (options)=>{
        window.lastFolderRequest=options; throw new DOMException('Cancelled','AbortError');
    }; window.showSaveFilePicker=undefined;""")
    page=ctx.new_page()
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept())
    url=(root/'release/DC_Wizard.html').as_uri()
    def home():
        page.goto(url)
        expect(page.locator('#project-launch')).to_be_visible()
        expect(page.locator('#workspace')).to_be_hidden()
        expect(page.locator('#launch-review-options')).not_to_have_attribute('open','')
    home()
    expect(page.locator('#launch-recent-empty')).to_be_visible()
    expect(page.locator('#launch-resume')).to_be_hidden()
    expect(page.locator('#launch-shared-review')).to_be_hidden()
    expect(page.locator('#launch-backup')).to_be_hidden()
    page.locator('#launch-shared').click()
    expect(page.locator('#launch-shared')).to_be_enabled()
    assert page.evaluate('window.lastFolderRequest.id')=='dc-wizard-project'
    page.locator('#launch-standards').click()
    expect(page.locator('#standards-manager')).to_be_visible()
    page.locator('#standards-manager').get_by_role('button',name='Done',exact=True).click()
    page.locator('#launch-new').click()
    expect(page.locator('#new-profile-dialog')).to_be_visible()
    page.locator('#cancel-new-profile').click()
    with page.expect_file_chooser() as f: page.locator('#launch-import').click()
    f.value.set_files(payload('Riverside Works'))
    expect(page.locator('#profile-file')).to_contain_text('Riverside Works')
    expect(page.locator('#status')).to_contain_text('opened')
    with page.expect_download() as d: page.locator('#save-session').click()
    backup=Path(d.value.path()).read_bytes()
    home()
    expect(page.locator('#launch-recent').get_by_role('button',name='Open Riverside Works')).to_be_visible()
    with page.expect_file_chooser() as f: page.locator('#launch-import').click()
    f.value.set_files(payload('Example project'))
    expect(page.locator('#status')).to_contain_text('opened')
    home()
    expect(page.locator('#launch-recent li')).to_have_count(2)
    expect(page.locator('#launch-recent li').first).to_contain_text('Example project')
    if os.environ.get('DCW_GUIDE_WORK'): page.locator('#project-launch').screenshot(path=shots/'project-launch.jpg',type='jpeg',quality=83)
    page.set_viewport_size({'width':390,'height':850})
    assert page.evaluate('document.documentElement.scrollWidth<=window.innerWidth')
    expect(page.locator('#launch-standards')).to_be_visible()
    page.set_viewport_size({'width':1440,'height':900})
    page.locator('#launch-recent').get_by_role('button',name='Open Riverside Works').click()
    expect(page.locator('#profile-file')).to_contain_text('Riverside Works')
    home()
    page.locator('#launch-review-options summary').click()
    expect(page.locator('#launch-shared-review')).to_be_visible()
    page.locator('#launch-shared-review').click()
    page.wait_for_function("window.lastFolderRequest?.id && window.lastFolderRequest.id!=='dc-wizard-project'")
    with page.expect_file_chooser() as f: page.locator('#launch-backup').click()
    f.value.set_files(dict(name='drawing-review-backup.json',mimeType='application/json',buffer=backup))
    expect(page.locator('#project-launch')).to_be_hidden()
    expect(page.locator('#status')).to_contain_text('Review restored')
    # A real saved checkpoint makes resume visible and only resumes on click.
    page.locator('#step-files').click()
    page.locator('#open-expected-pdfs').click()
    dialog=page.locator('#expected-drawings-dialog')
    dialog.get_by_role('button',name='Paste list').click()
    dialog.locator('textarea').fill('A-100.pdf')
    dialog.get_by_role('button',name='Add 1 valid entry').click()
    dialog.get_by_role('button',name='Save expected list').click()
    page.wait_for_function("""async()=>{const cp=await new Promise((resolve,reject)=>{const o=indexedDB.open('hdr-doc-control',1);o.onerror=reject;o.onsuccess=()=>{let tx=o.result.transaction('workspace');let r=tx.objectStore('workspace').get('checkpoint');tx.oncomplete=()=>resolve(r.result);r.onerror=reject;};});return !!cp;}""")
    page.close()
    page=ctx.new_page()
    page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept())
    home()
    expect(page.locator('#launch-resume')).to_be_visible()
    page.locator('#launch-resume').click()
    expect(page.locator('#project-launch')).to_be_hidden()
    expect(page.locator('#status')).to_contain_text('Review restored')
    expect(page.locator('#expected-pdfs-summary')).to_contain_text('1 PDF filename')
    assert not errors,errors
    b.close()
    print('Grouped cards, project picker, profile manager, recent projects, collapsed recovery, backup restore, checkpoint resume and narrow layout passed.')
