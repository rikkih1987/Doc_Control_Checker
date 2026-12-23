"""Standalone smoke check against real native text and raster OCR in four synthetic PDFs."""
import json
from pathlib import Path
import os
import tempfile
from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import expect, sync_playwright
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen.canvas import Canvas

root=Path(__file__).resolve().parents[1]
boxes={'number':dict(x=.59,y=.734,width=.37,height=.047),
       'title':dict(x=.59,y=.786,width=.37,height=.047)}
crop=dict(x=.55,y=.57,width=.39,height=.13)
layout=dict(version=4,name='Package test',boxes=boxes)
discovery=dict(name='Zone',source='auto',area='custom',discover=True,regions=[dict(layout='Package test',box=crop)])
profile=dict(type='hdr-doc-control-profile',version=1,name='Discovery verification',templates=[layout],
             rules=dict(drawingChecks=[dict(field='number',kind='required')],drawingPackages=[discovery]))

def make_pdf(dest,i,label,raster=False):
    c=Canvas(str(dest),pagesize=(840,595))
    c.setFont('Helvetica',16);c.drawString(500,145,f'PK-100{i}')
    c.drawString(500,115,'QA plan')
    if raster:
        im=Image.new('RGB',(1000,230),'white')
        font=ImageFont.truetype(os.environ.get('DCW_FIXTURE_FONT','/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'),155)
        ImageDraw.Draw(im).text((30,10),label,font=font,fill='black')
        c.drawImage(ImageReader(im),472,186,width=280,height=64)
    elif label:
        c.setFont('Helvetica',28);c.drawString(483,213,label)
    c.save()

with tempfile.TemporaryDirectory() as tmp:
    paths=[]
    for i,(value,raster) in enumerate([('ZONE 01',False),('zone   01',False),('ZONE O1',True),('',False)],1):
        file=Path(tmp)/f'PK-100{i}.pdf'
        make_pdf(file,i,value,raster);paths.append(file)
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.environ.get('DCW_CHROMIUM'),args=['--no-sandbox','--disable-dev-shm-usage'])
        ctx=browser.new_context(accept_downloads=True)
        ctx.add_init_script("window.showSaveFilePicker=undefined;")
        page=ctx.new_page();page.set_default_timeout(12000)
        page.on("dialog",lambda dialog:dialog.accept())
        page.on('pageerror',lambda err:print('Page error:',err,flush=True))
        page.goto((root/'release/DC_Wizard.html').as_uri())
        page.locator('#import-profile').set_input_files(dict(name='test.profile.json',mimeType='application/json',buffer=json.dumps(profile).encode()))
        expect(page.locator('#profile-file')).to_contain_text('Discovery verification')
        page.locator('#step-files').click()
        page.locator('#open-drawing-manager').click()
        page.locator('#extract-in-batches').uncheck()
        page.locator('#files').set_input_files(paths)
        expect(page.locator('#drawing-manager').get_by_role('row')).to_have_count(5,timeout=45000)
        page.locator('#drawing-manager').get_by_role('button',name='Done',exact=True).click()
        page.locator('#scan').click()
        expect(page.locator('#results-title')).to_be_visible(timeout=90000)
        with page.expect_download() as saved:
            page.locator('#open-review-recovery').click()
            page.locator('#save-session').click()
        backup=saved.value.path()
        payload=json.loads(Path(backup).read_text(encoding='utf-8'))
        inputs={item['key']:item['name'] for item in payload['inputs']}
        rows={inputs[row['inputKey']]:row for row in payload['rows']}
        print([(name,row.get('packages'),row.get('packageDiscoveries')) for name,row in sorted(rows.items())])
        assert rows['PK-1001.pdf']['packages']==rows['PK-1002.pdf']['packages']==['ZONE 01']
        assert rows['PK-1003.pdf']['packages']==['ZONE O1']
        assert rows['PK-1003.pdf']['packageDiscoveries'][0]['source']=='OCR'
        assert not rows['PK-1004.pdf'].get('packages')
        advisory=page.locator('#review-package-lookalikes')
        expect(advisory).to_be_visible()
        advisory.click()
        dialog=page.locator('#package-lookalikes-dialog')
        expect(dialog).to_contain_text('ZONE O1')
        expect(dialog).to_contain_text('ZONE 01')
        page.keyboard.press('Escape')
        another=ctx.new_page();another.on('dialog',lambda dialog:dialog.accept());another.goto((root/'release/DC_Wizard.html').as_uri())
        another.locator('#open-session').set_input_files(dict(name='verification.session.json',mimeType='application/json',buffer=Path(backup).read_bytes()))
        another.locator('#step-review').click()
        expect(another.locator('#review-package-lookalikes')).to_be_visible()
        print('Native case/spacing, raster OCR, blank crop, advisory and backup round trip passed.')
