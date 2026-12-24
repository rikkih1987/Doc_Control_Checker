"""Real browser, real PDF text and OCR engine; deliberately hold first recognition."""
import importlib.util, os
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import expect, sync_playwright
spec=importlib.util.spec_from_file_location('benchmark',Path(__file__).with_name('benchmark-drawings.py'))
b=importlib.util.module_from_spec(spec);spec.loader.exec_module(b)
html=Path(os.environ.get('DCW_HTML',b.root/'release/DC_Wizard.html'))
exhaust=True
with TemporaryDirectory() as temp,sync_playwright() as p:
    folder=Path(temp)
    b.pdf(folder/'00-scan.pdf','A-00000',True)
    for i in range(1,12):
        b.pdf(folder/f'{i:03}.pdf',f'A-{i:05}')
    browser=b.launch(p);page=browser.new_page(accept_downloads=True)
    errors=[];page.on('pageerror',lambda error:errors.append(str(error)))
    page.add_init_script("""((exhaust) => {
      const real=Worker.prototype.postMessage;
      let held=false;
      Worker.prototype.postMessage=function(message,...rest){
        if((!held||exhaust)&&message?.action==='recognize'){
          held=true;document.documentElement.dataset.heldOcr='yes';return;
        }
        return real.call(this,message,...rest);
      };
      const timer=setTimeout;
      window.setTimeout=(fn,delay,...args)=>timer(fn,delay===15000||(exhaust&&(delay===60000||delay===120000))?4500:delay,...args);
    })("""+('true' if exhaust else 'false')+' )')
    manager=b.open_manager(page,html,b.profile)
    page.locator('#pdf-folder').set_input_files(folder)
    b.wait_intake(page,manager)
    expect(page.locator('html')).to_have_attribute('data-held-ocr','yes',timeout=25000)
    expect(page.locator('#results-summary')).to_contain_text('12 sheets',timeout=15000)
    expect(page.locator('#review-in-progress')).to_be_visible()
    expect(page.locator('#review-in-progress')).to_be_hidden(timeout=90000)
    expect(page.locator('#retry-skipped-extraction')).to_be_visible()
    page.locator('#review-manual-skipped').click()
    dlg=page.locator('#manual-skipped-dialog')
    expect(dlg).to_contain_text('00-scan.pdf')
    expect(dlg.locator('canvas')).to_be_visible(timeout=15000)
    dlg.get_by_label('Verified by').fill('Manual QA reviewer')
    dlg.get_by_label('Drawing number',exact=True).fill('A-00000')
    save=dlg.get_by_role('button',name='Verify & next drawing')
    expect(save).to_be_disabled()
    dlg.get_by_text('Verified from PDF',exact=True).click()
    expect(dlg.get_by_text('Verify confirms you inspected the original PDF',exact=False)).to_be_visible()
    assert dlg.get_by_text('I have inspected the original PDF',exact=False).count()==0
    open_pdf=dlg.get_by_role('link',name='Open original PDF')
    expect(open_pdf).to_have_attribute('target','_blank')
    assert open_pdf.get_attribute('href').startswith('blob:')
    assert open_pdf.get_attribute('href').endswith('#page=1')
    # Headless Chromium may download rather than open its built-in viewer.
    # A browser with a native PDF viewer may open a new tab instead.
    opened=[];popups=[]
    page.on('download',lambda item:opened.append(item))
    page.on('popup',lambda item:popups.append(item))
    open_pdf.click()
    page.wait_for_timeout(1000)
    assert opened or popups,'Opening the original PDF produced no viewer or download'
    if opened:
        opened_path=folder/'open-original-copy.pdf';opened[0].save_as(opened_path)
        assert opened_path.read_bytes()==(folder/'00-scan.pdf').read_bytes()
    # Browser's PDF policy may open a viewer or download; use the explicit
    # download fallback to prove the exact original bytes are available.
    with page.expect_download() as original:
        dlg.get_by_role('link',name='Download original PDF').click()
    target=folder/'original-copy.pdf';original.value.save_as(target)
    assert target.read_bytes()==(folder/'00-scan.pdf').read_bytes()
    expect(save).to_be_enabled()
    if os.environ.get('DCW_GUIDE_WORK'):
        images=Path(os.environ['DCW_GUIDE_WORK'])/'img';images.mkdir(parents=True,exist_ok=True)
        dlg.screenshot(path=str(images/'manual-skipped.jpg'),type='jpeg',quality=82)
    save.click()
    expect(dlg).to_have_count(0)
    expect(page.locator('#review-manual-skipped')).to_be_hidden()
    expect(page.locator('#retry-skipped-extraction')).to_be_hidden()
    page.locator('#review-drawings-tab').click()
    page.locator('#review-search').fill('A-00000')
    expect(page.locator('#result-rows')).to_contain_text('A-00000')
    expect(page.locator('#result-rows')).to_contain_text('Passed')
    stats=b.timings(page,folder)
    assert stats['stages']['ocrExtraction']['count']>=(3 if exhaust else 2),stats
    assert stats['extractionSkipped']==(1 if exhaust else 0),stats
    assert not errors,errors
    browser.close()
print('Final skipped scan recovered by manual verification; 12 sheets in the register.')
