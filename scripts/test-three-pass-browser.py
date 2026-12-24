"""Real browser, real PDF text and OCR engine; deliberately hold first recognition."""
import importlib.util, os
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import expect, sync_playwright
spec=importlib.util.spec_from_file_location('benchmark',Path(__file__).with_name('benchmark-drawings.py'))
b=importlib.util.module_from_spec(spec);spec.loader.exec_module(b)
html=Path(os.environ.get('DCW_HTML',b.root/'release/DC_Wizard.html'))
exhaust=os.environ.get('DCW_EXHAUST_OCR')=='1'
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
    if exhaust:
        expect(page.locator('#retry-skipped-extraction')).to_be_visible()
    else:
        expect(page.locator('#retry-skipped-extraction')).to_be_hidden()
        page.get_by_role('button',name='All drawings',exact=True).click()
        page.locator('#review-search').fill('A-00000')
        expect(page.locator('#result-rows')).to_contain_text('A-00000')
    stats=b.timings(page,folder)
    assert stats['stages']['ocrExtraction']['count']>=(3 if exhaust else 2),stats
    assert stats['extractionSkipped']==(1 if exhaust else 0),stats
    assert not errors,errors
    browser.close()
print('Held OCR exhausted all three attempts and was flagged once.' if exhaust else 'Held OCR timed out in pass 1 and succeeded automatically; 11 native drawings were available meanwhile; no final failed extraction.')
