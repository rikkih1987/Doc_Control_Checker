"""Automatic saved-setup preflight reads saved pages and reports missing or wrong examples."""
import base64, io, json, os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from reportlab.lib.units import mm
from reportlab.pdfgen.canvas import Canvas

root=Path(__file__).resolve().parents[1]
a1=(841,594); a0=(1189,841); a2=(594,420); a3=(420,297)
num_box=dict(x=.68,y=.84,width=.30,height=.12)
label_box=dict(x=.68,y=.67,width=.30,height=.14)
def layout(name,size,code,label=None):
    result={'name':name,'version':4,'size':dict(width=size[0]*mm,height=size[1]*mm),
            'sheetFormat':code,'boxes':{'number':num_box}}
    if label:result['recognition']=[{'source':'area','value':label,'box':label_box}]
    return result
def pdf_attachment(name,size,pages,index=1):
    out=io.BytesIO()
    w,h=(v*mm for v in size)
    canvas=Canvas(out,pagesize=(w,h))
    for label,number in pages:
        canvas.setFont('Helvetica-Bold',32)
        if label:canvas.drawString(w*.72,h*.22,label)
        if number:canvas.drawString(w*.72,h*.10,number)
        canvas.showPage()
    canvas.save()
    return dict(name=name+'.pdf',page=index,data=base64.b64encode(out.getvalue()).decode())
templates=[layout('Structures',a1,'A1','STRUCTURAL'),layout('Mechanical',a1,'A1','MECHANICAL'),
           layout('Missing sample',a0,'A0'),layout('Unreadable value',a2,'A2'),layout('Unreadable PDF',a3,'A3')]
templates[3]['fields']=[{'id':'number','label':'Drawing number','readMode':'text'}]
profile={'type':'hdr-doc-control-project','version':1,'name':'Saved setup readiness','templates':templates,
         'rules':{'drawingChecks':[{'field':'number','kind':'unique'},{'field':'number','kind':'required'}]},
         'setupDrawings':[
           {'layout':'Structures','drawing':pdf_attachment('S-001',a1,[('MECHANICAL','M-001'),('STRUCTURAL','S-001')],2)},
           {'layout':'Mechanical','drawing':pdf_attachment('wrong',a1,[('STRUCTURAL','S-002')])},
           {'layout':'Unreadable value','drawing':pdf_attachment('blank',a2,[('', '')])},
           {'layout':'Unreadable PDF','drawing':dict(name='bad.pdf',page=1,data=base64.b64encode(b'not a PDF').decode())}]}
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('DCW_CHROMIUM'),args=['--no-sandbox','--disable-dev-shm-usage'])
    page=browser.new_page(viewport={'width':1390,'height':990},accept_downloads=True)
    errors=[]
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.on('dialog',lambda dialog:dialog.accept())
    page.goto((root/'release'/'DC_Wizard.html').as_uri())
    page.locator('#import-profile').set_input_files(dict(name='profile.json',mimeType='application/json',buffer=json.dumps(profile).encode()))
    expect(page.locator('#profile-file')).to_contain_text('Saved setup readiness')
    page.locator('#step-template').click()
    page.locator('#open-profile-preflight').click()
    dialog=page.locator('#profile-preflight-dialog')
    expect(dialog.locator('#preflight-setup-summary')).to_contain_text('5 of 5 assessed',timeout=90000)
    results=dialog.locator('#preflight-setup-results')
    for layout,status in [('Structures','ready'),('Mechanical','attention'),('Missing sample','missing'),
                          ('Unreadable value','attention'),('Unreadable PDF','unreadable')]:
        expect(results.locator('[data-setup-layout='+json.dumps(layout)+']')).to_have_attribute('data-readiness',status)
    if os.environ.get('DCW_GUIDE_WORK'):
        results.screenshot(path=Path(os.environ['DCW_GUIDE_WORK'])/'img'/'setup-readiness.jpg',type='jpeg',quality=90)
    structures=results.locator('[data-setup-layout="Structures"]')
    structures.locator('summary').click()
    expect(structures).to_contain_text('Page 2')
    expect(structures).to_contain_text('S-001')
    wrong=results.locator('[data-setup-layout="Mechanical"]')
    wrong.locator('summary').click()
    expect(wrong).to_contain_text('Layout selected: Structures')
    blank=results.locator('[data-setup-layout="Unreadable value"]')
    blank.locator('summary').click()
    expect(blank).to_contain_text('No readable value')
    dialog.get_by_role('button',name='Done',exact=True).click()
    page.locator('#step-files').click()
    expect(page.locator('#drawing-intake-summary')).to_contain_text('0 PDFs connected')
    assert not errors,errors
    browser.close()
print('Saved-setup readiness automatically tested all layouts including correct saved page, wrong detection, missing, blank and unreadable PDF.')
