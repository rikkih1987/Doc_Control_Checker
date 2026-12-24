"""Offline, actual scratch files via a test adapter for browser filesystem handles.
The picker is replaced to avoid the OS folder dialog; no HDR files.
"""
import csv, importlib.util, os
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import expect,sync_playwright
spec=importlib.util.spec_from_file_location('benchmark',Path(__file__).with_name('benchmark-drawings.py'))
b=importlib.util.module_from_spec(spec);spec.loader.exec_module(b)
with TemporaryDirectory() as temp,sync_playwright() as p:
    folder=Path(temp)
    for i in range(15):b.pdf(folder/f'drawing{i:02}.pdf',f'A-{i:05}')
    browser=b.launch(p);page=browser.new_page(accept_downloads=True)
    scratch=folder/'scratch';scratch.mkdir()
    def fs(source,action,path='',data=None):
        target=scratch/path
        if action=='mkdir':target.mkdir(exist_ok=True);return True
        if action=='list':return [x.name for x in target.iterdir()]
        if action=='write':target.write_bytes(bytes(data));return True
        if action=='read':return list(target.read_bytes())
        if action=='remove':
            if target.is_dir():__import__('shutil').rmtree(target)
            else:target.unlink(missing_ok=True)
            return True
    page.expose_binding('stageFs',fs)
    page.add_init_script("""(() => {
      const join=(p,n)=>p?p+'/'+n:n;
      const dir=p=>({kind:'directory',async getDirectoryHandle(n){const k=join(p,n);await stageFs('mkdir',k);return dir(k);},
        async getFileHandle(n){const k=join(p,n);return {async getFile(){return new File([new Uint8Array(await stageFs('read',k))],n);},
          async createWritable(){let bytes;return {async write(v){bytes=Array.from(new Uint8Array(await v.arrayBuffer()));},async close(){await stageFs('write',k,bytes);},async abort(){}};}};},
        async removeEntry(n){await stageFs('remove',join(p,n));}});
      window.showDirectoryPicker=async()=>dir('');
    })()""")
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('dialog',lambda d:d.accept())
    page.goto((b.root/'release/DC_Wizard.html').as_uri())
    page.locator('#import-profile').set_input_files(dict(name='staging.profile.json',mimeType='application/json',buffer=__import__('json').dumps(b.profile).encode()))
    expect(page.locator('#profile-file')).to_contain_text(b.profile['name'])
    page.locator('#step-files').click();page.locator('#extraction-performance > summary').click()
    expect(page.locator('#pdf-parser-count')).to_have_value('3')
    expect(page.locator('#text-worker-count')).to_have_value('6')
    page.locator('#pdf-byte-cache').select_option('0')
    page.locator('#local-staging-settings summary').click()
    page.locator('#local-staging-start').click()
    expect(page.locator('#local-staging-status')).to_contain_text('Local staging active')
    page.locator('#open-drawing-manager').click();manager=page.locator('#drawing-manager')
    manager.locator('#extract-in-batches').uncheck()
    page.locator('#files').set_input_files(sorted(folder.glob('*.pdf')))
    expect(manager.get_by_text('15 PDFs connected',exact=False)).to_be_visible(timeout=30000)
    manager.get_by_role('button',name='Done',exact=True).click()
    files=list(scratch.glob('DCWizard-staging-*/*.pdf'))
    assert len(files)==15,files
    # Corrupt seven cached copies without altering the original PDFs. Reopen
    # must use the original instead of trusting same-sized local data.
    for file in files[:7]:
        data=bytearray(file.read_bytes());data[10]^=1;file.write_bytes(data)
    page.locator('#scan').click();expect(page.locator('#results-summary')).to_contain_text('15 sheets',timeout=30000)
    expect(page.locator('#review-in-progress')).to_be_hidden()
    timing=b.timings(page,folder)
    assert timing['stages']['pdfBytes']['count']>=1,timing
    assert timing['stages']['pdfDiskStageHit']['count']>=1,timing
    page.locator('#review-submission-tab').click()
    with page.expect_download() as event:page.locator('#export-csv').click()
    with Path(event.value.path()).open(encoding='utf-8-sig') as fh:values=sorted(row['Drawing number'] for row in csv.DictReader(fh))
    assert values==[f'A-{i:05}' for i in range(15)]
    page.locator('#step-files').click()
    page.locator('#local-staging-clear').click()
    expect(page.locator('#local-staging-status')).to_contain_text('Local staging off')
    assert not list(scratch.glob('DCWizard-staging-*'))
    assert not errors,errors
    browser.close()
    print('15 native local staged PDFs, same-size corruption rejected, exact source values, scratch folder cleared.')
