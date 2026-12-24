"""Synthetic CAD-like PDF render reuse experiment, compare exact extracted values
and presence statuses, no HDR data. Run on instrumented trial standalone HTML."""
import os,sys,json,base64,io,random,argparse
from pathlib import Path
from tempfile import TemporaryDirectory
from time import perf_counter
from PIL import Image,ImageDraw,ImageFont
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.utils import ImageReader
from playwright.sync_api import sync_playwright,expect
W,H=1200,850
root=Path(__file__).resolve().parents[1]
font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',55)
ids=['number']+[f'field-00000000-0000-4000-8000-{i:012d}' for i in range(1,6)]
def box(x,y,w,h):return dict(x=x/W,y=(H-y-h)/H,width=w/W,height=h/H)
fields={id:box(800+200*(i%2),35+i*128,185,16) for i,id in enumerate(ids)}
graphics={'keyPlanPresence':box(835,740,56,56),'northArrow':box(905,740,56,56)}
def symbol(which):
    im=Image.new('RGB',(320,320),'white');d=ImageDraw.Draw(im)
    if which=='keyPlanPresence':
        d.rectangle((40,50,280,270),outline='black',width=15)
        d.line((160,50,160,270),fill='black',width=12);d.rectangle((60,70,150,155),fill='black')
    else:
        d.line((160,270,160,48),fill='black',width=18);d.polygon([(160,38),(90,135),(230,135)],fill='black')
    return im
def uri(im):
    b=io.BytesIO();im.save(b,format='PNG');return 'data:image/png;base64,'+base64.b64encode(b.getvalue()).decode()
refs={id:uri(symbol(id)) for id in graphics}
profile={'type':'hdr-doc-control-project','version':1,'name':'Render reuse trial','templates':[{'version':4,'name':'CAD title block','boxes':{'titleBlock':box(790,20,400,800),**fields,**graphics},'fields':[{'id':id,'label':'Drawing number' if i==0 else 'Field '+str(i),'readMode':'auto'} for i,id in enumerate(ids)],'presenceReferences':refs}],'rules':{'drawingChecks':[{'field':'number','kind':'required'}]+[{'field':'custom:FIELD '+str(i),'kind':'required'} for i in range(1,6)]+[{'field':id,'kind':'exists'} for id in graphics]}}
def make_pdf(path,index,raster,complexity):
    c=Canvas(str(path),pagesize=(W,H),pageCompression=1)
    rand=random.Random(index)
    c.setLineWidth(.35);c.setStrokeColorRGB(.2,.2,.2)
    # Individually stroked CAD-like linework distributed across sheet; title block untouched.
    for i in range(complexity):
        x=rand.uniform(12,730);y=rand.uniform(120,825);c.line(x,y,x+rand.uniform(1,50),y+rand.uniform(-28,28))
    for i,id in enumerate(ids):
        value=f'A-{index:04}' if i==0 else f'CODE-{index:04}-{i}'
        y=35+i*128;x=800+200*(i%2)
        if raster:
            im=Image.new('RGB',(925,80),'white');ImageDraw.Draw(im).text((10,0),value,font=font,fill='black')
            c.drawImage(ImageReader(im),x,y,185,16)
        else:c.setFont('Helvetica',15);c.drawString(x+5,y+1,value)
    for j,id in enumerate(graphics):
        # Deliberately omit one graphic every fifth drawing.
        if index%5==0 and j==1:continue
        c.drawImage(ImageReader(symbol(id)),835+70*j,740,56,56)
    c.save()
def run(browser,folder,reuse,workers=1):
    page=browser.new_page(accept_downloads=True)
    page.on('dialog',lambda d:d.accept());errors=[];page.on('pageerror',lambda error:errors.append(str(error)))
    pass # production uses the visible compatibility control
    page.goto(Path(os.environ.get('DCW_HTML',root/'release/DC_Wizard.html')).as_uri())
    page.locator('#import-profile').set_input_files(dict(name='trial.project.json',mimeType='application/json',buffer=json.dumps(profile).encode()))
    expect(page.locator('#profile-file')).to_contain_text('Render reuse trial')
    page.locator('#step-files').click();page.locator('#extraction-performance > summary').click()
    page.locator('#ocr-worker-count').select_option(str(workers))
    page.locator('#render-reuse').select_option(str(reuse))
    page.locator('#open-drawing-manager').click()
    page.locator('#extract-in-batches').uncheck()
    files=sorted(folder.glob('*.pdf'))
    page.locator('#files').set_input_files(files)
    expect(page.locator('#drawing-manager').get_by_text(f'{len(files)} PDFs connected',exact=False)).to_be_visible(timeout=180000)
    page.locator('#drawing-manager').get_by_role('button',name='Done',exact=True).click()
    start=perf_counter();page.locator('#scan').click()
    expect(page.locator('#results-summary')).to_contain_text(f'{len(files)} sheets',timeout=300000)
    expect(page.locator('#review-in-progress')).to_be_hidden(timeout=300000)
    elapsed=perf_counter()-start
    with page.expect_download() as download:page.locator('#download-drawing-timings').click()
    timing=json.loads(Path(download.value.path()).read_text())
    with page.expect_download() as download:page.locator('#save-session').evaluate('(button)=>button.click()')
    data=json.loads(Path(download.value.path()).read_text())
    inputs={r['key']:r['name'] for r in data['inputs']}
    values={};exact=0;graphic={};graphic_exact=0
    for row in data['rows']:
        name=inputs[row['inputKey']];index=int(name.split('.')[0]);read=[row.get('values',{}).get(id,{}).get('value','') for id in ids]
        expected=[f'A-{index:04}']+[f'CODE-{index:04}-{i}' for i in range(1,6)]
        exact+=sum(a==b for a,b in zip(read,expected));values[name]=read
        p=row.get('presence',{});graphic[name]=[p.get(id,{}) for id in graphics]
        graphic_exact+=sum(p.get(id,{}).get('status')==('missing' if j==1 and index%5==0 else 'present') for j,id in enumerate(graphics))
    assert not errors,errors
    page.close()
    return {'reuse':reuse,'count':len(files),'elapsed':round(elapsed,3),'exact':exact,'expected':len(files)*6,'graphic_exact':graphic_exact,'graphic_expected':len(files)*2,'timing':timing,'values':values,'graphic':graphic}
if __name__=='__main__':
    a=argparse.ArgumentParser();a.add_argument('--count',type=int,default=20);a.add_argument('--complexity',type=int,default=6000);a.add_argument('--type',choices=['raster','text','mixed'],default='raster');a.add_argument('--baseline-html',type=Path,required=True);a.add_argument('--candidate-html',type=Path,default=root/'release/DC_Wizard.html');a.add_argument('--workers',type=int,default=1);opt=a.parse_args()
    with TemporaryDirectory() as d,sync_playwright() as p:
        folder=Path(d)
        for i in range(1,opt.count+1):make_pdf(folder/f'{i:04}.pdf',i,opt.type=='raster' or opt.type=='mixed' and i%3==0,opt.complexity)
        browser=p.chromium.launch(executable_path=os.environ.get('DCW_CHROMIUM'),args=['--no-sandbox','--disable-dev-shm-usage'])
        for html,mode in [(str(opt.baseline_html.resolve()),1), (str(opt.candidate_html.resolve()),2)]:
            os.environ['DCW_HTML']=html
            result=run(browser,folder,mode,opt.workers)
            result['html']=html
            print(json.dumps(result),flush=True)
        browser.close()
