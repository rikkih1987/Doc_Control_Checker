"""Large mixed-layout offline-browser stress fixture, entirely fictional PDFs.
Run: DCW_CHROMIUM=/tmp/chromium python stress-browser.py --html /path/release/DC_Wizard.html --count 1000
Set --count 5000 if practical. Timings cover loading/reading local synthetic PDFs,
not HDR network files, scans, or real CAD drawing complexity. 10 native text fields,
four layouts (A0/A1, default/civil title-block fields in different areas), 20 invalid
statuses, 10 incompatible A2 sizes. Dense unrelated PDF text is configurable.
"""
import argparse, json, os
from collections import Counter
from pathlib import Path
from tempfile import TemporaryDirectory
from time import perf_counter
from playwright.sync_api import expect, sync_playwright
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.units import mm

fields=[('number','Drawing number'),('title','Drawing title'),('revision','Revision'),('status','Status')]
for i in range(1,7):
    fields.append(("field-00000000-0000-4000-8000-%012d"%i,"Synthetic field %d"%i))
sizes={'A1':(841*mm,594*mm),'A0':(1189*mm,841*mm),'A2':(594*mm,420*mm)}
label_box={'x':.42,'y':.06,'width':.20,'height':.06}
def box(index,specialist):
    return {'x':.66 if specialist else .07,'y':.20+index*.065,'width':.27,'height':.05}

def layout(size,specialist):
    w,h=sizes[size]
    return {'version':4,'name':size+(' Civils' if specialist else ' Default'),
            'size':{'width':w,'height':h},'sheetFormat':size,
            'fields':[{'id':id,'label':label,'readMode':'text'} for id,label in fields],
            'boxes':{id:box(i,specialist) for i,(id,label) in enumerate(fields)},
            'recognition':[{'source':'area','value':'CIVILS','box':label_box}] if specialist else []}
profile={'type':'hdr-doc-control-project','version':1,'name':'Synthetic large mixed layout benchmark',
         'templates':[layout(size,specialist) for size in ('A0','A1') for specialist in (False,True)],
         'rules':{'drawingChecks':[{'field':id if not id.startswith('field-') else 'custom:'+label.upper(),
                                  'kind':'allowed' if id=='status' else 'required',
                                  **({'values':['S1']} if id=='status' else {})}
                                 for id,label in fields]+[{'field':'number','kind':'unique'}]}}

def fixture(path,i,count,dense):
    unknown=i>=count-10
    bad_status=i<20
    specialist=(i%2==1)
    size='A2' if unknown else ('A0' if i%4<2 else 'A1')
    w,h=sizes[size]
    number='S-%05d'%i
    values={'number':number,'title':'DRAWING %05d'%i,'revision':'P01','status':'INVALID' if bad_status else 'S1'}
    for k in range(1,7): values[fields[k+3][0]]='F%d-%05d'%(k,i)
    c=Canvas(str(path),pagesize=(w,h),pageCompression=1,invariant=1)
    c.setFont('Helvetica',w*.009)
    c.drawString(w*.46,h*(1-.085),'CIVILS' if specialist else 'STANDARD')
    for index,(id,label) in enumerate(fields):
        region=box(index,specialist)
        c.drawString(w*(region['x']+.015),h*(1-region['y']-.032),values[id])
    c.setFont('Helvetica',w*.0025)
    for j in range(dense):
        # unrelated text never overlaps the title-block fields or layout label
        c.drawString(w*(.39+(j%10)*.02),h*(.30+(j//10)*.006),f'T{j:04d}')
    c.showPage();c.save()
    return {'name':number+'.pdf','values':values,'layout':None if unknown else size+(' Civils' if specialist else ' Default'),
            'bad_status':bad_status,'unknown':unknown}

def run(opt):
    with TemporaryDirectory(prefix='dcw-mixed-fixtures-') as tmp,sync_playwright() as p:
        folder=Path(tmp)/'pdfs';folder.mkdir()
        start=perf_counter()
        wanted=[fixture(folder/('S-%05d.pdf'%i),i,opt.count,opt.dense_text) for i in range(opt.count)]
        generation=perf_counter()-start
        total_bytes=sum(path.stat().st_size for path in folder.glob('*.pdf'))
        browser=p.chromium.launch(executable_path=os.environ.get('DCW_CHROMIUM'),
                                  args=['--no-sandbox','--disable-dev-shm-usage'])
        page=browser.new_page(viewport={'width':1440,'height':1000},accept_downloads=True)
        page.set_default_timeout(opt.timeout_seconds*1000)
        errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept())
        page.goto(opt.html.resolve().as_uri())
        page.locator('#import-profile').set_input_files(dict(name='mixed.profile.json',mimeType='application/json',buffer=json.dumps(profile).encode()))
        expect(page.locator('#profile-file')).to_contain_text(profile['name'],timeout=30000)
        page.locator('#step-files').click()
        if page.locator('#text-worker-count').count():
            page.locator('#extraction-performance > summary').click()
            page.locator('#text-worker-count').select_option(str(opt.workers))
        page.locator('#open-drawing-manager').click()
        manager=page.locator('#drawing-manager')
        manager.locator('#extract-in-batches').check()
        start=perf_counter()
        page.locator('#pdf-folder').set_input_files(folder)
        manager.get_by_role('button',name='Review loaded drawings',exact=True).click(timeout=opt.timeout_seconds*1000)
        first=perf_counter()-start
        expect(page.locator('#review-in-progress')).to_be_hidden(timeout=opt.timeout_seconds*1000)
        expect(page.locator('#results-summary')).to_contain_text(f'{opt.count} sheets',timeout=opt.timeout_seconds*1000)
        seconds=perf_counter()-start
        summary=page.locator('#results-summary').inner_text()
        with page.expect_download() as d:
            page.locator('#download-drawing-timings').click()
        report=json.loads(Path(d.value.path()).read_text())
        with page.expect_download(timeout=opt.timeout_seconds*1000) as d:
            page.locator('#save-session').click()
        session=json.loads(Path(d.value.path()).read_text())
        # Verify every sheet/field in the actual app's persisted extraction backup.
        by_input={item['key']:item for item in session['inputs']}
        by_name={by_input[row['inputKey']]['name']:row for row in session['rows']}
        assert len(by_input)==opt.count and len(by_name)==opt.count
        assert len(session['rows'])==opt.count
        counts=Counter();wrong=[]
        for item in wanted:
            row=by_name[item['name']]
            index=row.get('templateIndex')
            selected=session['snapshots'][index]['name'] if isinstance(index,int) else None
            if selected==item['layout']: counts['layout_correct']+=1
            else: wrong.append((item['name'],'layout',selected,item['layout']))
            if item['unknown']:
                if selected is None: counts['safe_unassigned']+=1
            else:
                for id,value in item['values'].items():
                    actual=row['values'].get(id,{}).get('value')
                    if actual==value: counts['field_exact']+=1
                    else: wrong.append((item['name'],id,actual,value))
            if row.get('error'): wrong.append((item['name'],'error',row['error']))
        expect(page.locator('#results-summary')).to_contain_text('30 with open checks')
        counts['qa_flagged']=30
        out={'scope':'Actual standalone Chromium local synthetic single-page PDFs; native text only',
             'count':opt.count,'pdf_bytes':total_bytes,'pdf_generation_seconds':round(generation,3),
             'workers':opt.workers,'dense_unrelated_text_items_per_pdf':opt.dense_text,
             'first_review_seconds':round(first,3),'total_intake_and_extraction_seconds':round(seconds,3),
             'counts':dict(counts),'expected_fields':(opt.count-10)*len(fields),'mismatches':len(wrong),
             'example_mismatches':wrong[:5],'summary':summary,'page_errors':errors,'instrumentation':report}
        print(json.dumps(out,indent=2),flush=True)
        assert counts['layout_correct']==opt.count and counts['safe_unassigned']==10 and counts['field_exact']==(opt.count-10)*len(fields)
        assert not wrong and not errors
        browser.close()

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--html',required=True,type=Path)
    parser.add_argument('--count',type=int,default=1000)
    parser.add_argument('--dense-text',type=int,default=50)
    parser.add_argument('--workers',type=int,choices=[2,4,6],default=6)
    parser.add_argument('--timeout-seconds',type=int,default=600)
    args=parser.parse_args()
    if not 40<=args.count<=5000 or not 0<=args.dense_text<=500:parser.error('Choose 40–5000 PDFs and 0–500 text items')
    run(args)

