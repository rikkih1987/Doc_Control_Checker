"""Two sheet sizes, same-size discipline rules, raster fallback and no-guess Review."""
import io
import json
import os
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import expect, sync_playwright
from reportlab.lib.units import mm
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen.canvas import Canvas

root=Path(__file__).resolve().parents[1]
label_box={'x':.70,'y':.69,'width':.28,'height':.12}
number_box={'x':.70,'y':.84,'width':.27,'height':.10}
A1=(841,594); A0=(1189,841)
def layout(name,size,code,label):
    return {'name':name,'version':4,'size':dict(width=size[0]*mm,height=size[1]*mm),'sheetFormat':code,
            'boxes':{'number':number_box,'titleBlock':dict(x=.68,y=.68,width=.31,height=.29)},
            'recognition':[{'source':'area','value':label,'box':label_box}]}
profile={'type':'hdr-doc-control-profile','version':1,'name':'Layout preflight fixture',
    'templates':[layout('Structural A1',A1,'A1','STRUCTURAL'),layout('Mechanical A1',A1,'A1','MECHANICAL'),
                 layout('Structural A0',A0,'A0','STRUCTURAL')],
    'rules':{'drawingChecks':[{'field':'number','kind':'mask','values':['@-###']}]}}
def pdf(number,label,size=A1,raster=False):
    f=io.BytesIO();w,h=(x*mm for x in size);c=Canvas(f,pagesize=(w,h))
    c.setFont('Helvetica-Bold',40)
    c.drawString(.72*w,.1*h,number)
    if raster:
        im=Image.new('RGB',(440,75),'white');d=ImageDraw.Draw(im)
        d.text((12,8),label,fill='black',font=ImageFont.truetype('DejaVuSans-Bold.ttf',48))
        c.drawImage(ImageReader(im),.72*w,.22*h,width=.19*w,height=.041*h)
    else:
        c.drawString(.72*w,.22*h,label)
    c.save();return dict(name=number+'.pdf',mimeType='application/pdf',buffer=f.getvalue())

with sync_playwright() as p:
    expect.set_options(timeout=20000)
    b=p.chromium.launch(executable_path=os.environ.get('DCW_CHROMIUM'),args=['--no-sandbox','--disable-dev-shm-usage'])
    page=b.new_page(viewport={'width':1390,'height':990},accept_downloads=True)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept())
    page.goto((root/'release'/'DC_Wizard.html').as_uri())
    page.locator('#import-profile').set_input_files(dict(name='recognition.profile.json',mimeType='application/json',buffer=json.dumps(profile).encode()))
    expect(page.locator('#profile-file')).to_contain_text('Layout preflight fixture')
    page.locator('#step-template').click()
    page.locator('#saved-layout-list').get_by_role('button',name='Edit layout Mechanical A1',exact=True).click()
    page.locator('#setup-pdf').set_input_files(pdf('M-002','MECHANICAL'))
    expect(page.locator('#sheet')).to_be_visible()
    page.locator('#edit-layout-recognition').click()
    dlg=page.locator('#layout-recognition-dialog')
    expect(dlg).to_contain_text('Area mapped')
    dlg.get_by_label('Reuse a mapped area',exact=True).select_option(label='Structural A1 · Recognition area 1')
    dlg.get_by_role('button',name='Reuse area',exact=True).click()
    expect(dlg).to_contain_text('Area copied from Structural A1')
    dlg.get_by_role('button',name='Redraw area',exact=True).click()
    area=page.get_by_role('dialog',name='Map layout recognition area')
    expect(area.get_by_role('button',name='Save recognition area')).to_be_enabled()
    for i,value in enumerate(['70','69','28','12']):
        area.locator('.package-area-coordinates input').nth(i).fill(value)
    area.get_by_role('button',name='Save recognition area').click()
    expect(area).not_to_be_visible()
    dlg.get_by_role('button',name='Add recognition rule').click()
    dlg.get_by_label('Look in',exact=True).last.select_option('filename')
    dlg.get_by_label('Filename prefix',exact=True).fill('M-')
    if os.environ.get('DCW_GUIDE_WORK'):
        shots=Path(os.environ['DCW_GUIDE_WORK'])/'img';shots.mkdir(parents=True,exist_ok=True)
        dlg.screenshot(path=shots/'layout-recognition.jpg',type='jpeg',quality=83)
    dlg.get_by_role('button',name='Save recognition rules').click()
    expect(dlg).not_to_be_visible()
    page.locator('#save-template').click()
    expect(page.locator('#layout-recognition-status')).to_contain_text('2 specialist rules')
    page.locator('#open-profile-preflight').click()
    pre=page.locator('#profile-preflight-dialog')
    expect(pre.locator('#profile-preflight-summary')).to_contain_text('0 check/layout combinations need mapping')
    first=pdf('S-001','STRUCTURAL')
    second=pdf('M-002','MECHANICAL')
    third=pdf('FAIL-003','STRUCTURAL',A0)
    fourth=pdf('X-004','CIVIL')
    raster=pdf('M-005','MECHANICAL',raster=True)
    pre.locator('#preflight-pdfs').set_input_files([first,second,third,fourth])
    for i,expected in enumerate(['Structural A1','Mechanical A1','Structural A0','']):
        pre.get_by_label('Expected layout',exact=True).nth(i).select_option(expected)
    for i,expected in enumerate(['pass','pass','fail','layout']):
        pre.get_by_label('Expected outcome',exact=True).nth(i).select_option(expected)
    pre.get_by_role('button',name='Run sample tests').click()
    out=pre.locator('#preflight-results')
    expect(out.get_by_text('As expected',exact=False)).to_have_count(3,timeout=65000)
    expect(out).to_contain_text('No layout assigned')
    expect(out).to_contain_text('Blocking check failed')
    expect(out).to_contain_text('Layout selected: Structural A0')
    if os.environ.get('DCW_GUIDE_WORK'):
        pre.locator('#preflight-results').screenshot(path=shots/'layout-preflight.jpg',type='jpeg',quality=82)
    pre.get_by_role('button',name='Done',exact=True).click()
    page.locator('#step-files').click()
    expect(page.locator('#drawing-intake-summary')).to_contain_text('0 PDFs connected')
    page.locator('#open-drawing-manager').click()
    page.locator('#extract-in-batches').uncheck()
    page.locator('#files').set_input_files([first,second,third,fourth,raster])
    mgr=page.locator('#drawing-manager')
    expect(mgr.get_by_text('5 PDFs connected',exact=False)).to_be_visible()
    mgr.get_by_role('button',name='Done',exact=True).click()
    page.locator('#scan').click()
    expect(page.locator('#results-summary')).to_contain_text('5 sheets',timeout=95000)
    page.locator('#review-drawings-tab').click()
    rows=page.locator('#result-rows tr.drawing-summary')
    expect(rows.filter(has_text='S-001')).to_contain_text('Structural A1')
    expect(rows.filter(has_text='M-002')).to_contain_text('Mechanical A1')
    expect(rows.filter(has_text='FAIL-003')).to_contain_text('Structural A0')
    expect(rows.filter(has_text='M-005')).to_contain_text('Mechanical A1')
    page.locator('#review-template').select_option('Unassigned')
    expect(rows).to_have_count(1)
    expect(rows.first).to_contain_text('Needs layout')
    page.locator('#review-template').select_option('Mechanical A1')
    expect(rows).to_have_count(2)
    page.locator('#review-template').select_option('')
    unmatched=rows.filter(has_text='X-004.pdf')
    expect(unmatched).to_contain_text('Needs layout')
    unmatched.get_by_role('button',name='Show details',exact=False).click()
    detail=page.locator('.drawing-detail-row')
    expect(detail).to_contain_text('No layout matches')
    detail.get_by_role('button',name='Show recognition crop').first.click()
    expect(detail.get_by_role('img',name='Recognition crop',exact=False).first).to_be_visible()
    unmatched.get_by_role('checkbox').check()
    page.locator('#bulk-template').select_option(label='Structural A1')
    page.locator('#bulk-extract').click()
    expect(rows.filter(has_text='X-004')).to_contain_text('Structural A1',timeout=25000)
    expect(rows.filter(has_text='X-004')).not_to_contain_text('Needs layout')
    assert not errors,errors
    b.close()
print('Profile preflight, shared recognition crops, A0/A1 disciplines, actual raster OCR, and unassigned evidence passed.')
