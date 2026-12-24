"""New explicit Add layout flow, saved A0 plus an A1 and reused field names."""
import base64,io,json,os
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from reportlab.pdfgen.canvas import Canvas
root=Path(__file__).resolve().parents[1];pt=72/25.4
a0=(1189*pt,841*pt);a1=(841*pt,594*pt);custom='field-00000000-0000-4000-8000-000000000001'
profile={'type':'hdr-doc-control-project','version':1,'name':'Riverside layouts','templates':[
 {'name':'A0 Structural','version':4,'size':dict(width=a0[0],height=a0[1]),'sheetFormat':'A0',
  'fields':[{'id':'number','label':'Drawing number'},{'id':custom,'label':'Discipline'}],
  'boxes':{'number':dict(x=.70,y=.83,width=.25,height=.08),'titleBlock':dict(x=.65,y=.78,width=.33,height=.19)}}],
 'rules':{'drawingChecks':[{'field':'number','kind':'required'}]}}
def pdf(size=a1,name='Mechanical-A1.pdf',number='M-001',label='MECHANICAL'):
 b=io.BytesIO();c=Canvas(b,pagesize=size);w,h=size
 c.setFont('Helvetica-Bold',55);c.drawString(w*.72,h*.10,number)
 c.drawString(w*.72,h*.18,label);c.rect(.68*w,.04*h,.3*w,.20*h);c.save()
 return dict(name=name,mimeType='application/pdf',buffer=b.getvalue())
civil=pdf(a0,'Structural-A0.pdf','S-001','STRUCTURAL')
mech=pdf()
profile['setupDrawings']=[{'layout':'A0 Structural','drawing':{'name':civil['name'],'page':1,'data':base64.b64encode(civil['buffer']).decode()}}]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('DCW_CHROMIUM'),args=['--no-sandbox','--disable-dev-shm-usage'])
 ctx=b.new_context(viewport={'width':1440,'height':1000},accept_downloads=True)
 page=ctx.new_page()
 ctx.add_init_script("Object.defineProperty(window,'showSaveFilePicker',{value:undefined});")
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept())
 page.goto((root/'release/DC_Wizard.html').as_uri())
 page.locator('#import-profile').set_input_files(dict(name='project.json',mimeType='application/json',buffer=json.dumps(profile).encode()))
 expect(page.locator('#profile-file')).to_contain_text('Riverside layouts')
 page.locator('#step-template').click()
 expect(page.locator('#layout-summary')).to_contain_text('1 saved layout')
 expect(page.locator('#setup-pdf-status')).to_contain_text(civil['name'])
 expect(page.locator('#sheet')).to_be_visible()
 if os.environ.get('DCW_GUIDE_WORK'):
  out=Path(os.environ['DCW_GUIDE_WORK'])/'img';out.mkdir(parents=True,exist_ok=True)
  page.screenshot(path=out/'setup.jpg',type='jpeg',quality=85)
 expect(page.locator('#mapped-fields-ocr > p.hint')).to_have_text('QA check: used by Step 2 rules. Metadata: extracted for grouping, Compare or records.')
 page.locator('#add-layout').click()
 dlg=page.locator('#add-layout-dialog');expect(dlg).to_be_visible()
 dlg.locator('#new-layout-name').fill('A1 Mechanical')
 dlg.locator('#new-layout-pdf').set_input_files(mech)
 if os.environ.get('DCW_GUIDE_WORK'):
  out=Path(os.environ['DCW_GUIDE_WORK'])/'img';out.mkdir(parents=True,exist_ok=True)
  dlg.screenshot(path=out/'add-layout.jpg',type='jpeg',quality=85)
 dlg.get_by_role('button',name='Add & map fields').click()
 expect(dlg).not_to_be_visible(timeout=30000)
 expect(page.locator('#template-name')).to_have_value('A1 Mechanical')
 expect(page.locator('#template-size')).to_contain_text('841 × 594')
 expect(page.locator('#sheet-format')).to_have_value('A1')
 expect(page.locator('#fields').get_by_role('button',name='Edit Discipline')).to_be_visible()
 expect(page.locator('#save-template')).to_be_disabled()
 expect(page.locator('#sheet')).to_be_visible()
 # Map the drawing number directly on the representative page.
 page.locator('#fields .capture-select').first.click();region=page.locator('#regions')
 region.scroll_into_view_if_needed();bounds=region.bounding_box()
 page.mouse.move(bounds['x']+bounds['width']*.70,bounds['y']+bounds['height']*.84);page.mouse.down()
 page.mouse.move(bounds['x']+bounds['width']*.95,bounds['y']+bounds['height']*.94,steps=6);page.mouse.up()
 expect(page.locator('#save-template')).to_be_enabled()
 page.locator('#save-template').click();expect(page.locator('#layout-summary')).to_contain_text('2 saved layouts')
 expect(page.locator('#saved-templates')).to_have_value('saved:A1 Mechanical')
 if os.environ.get('DCW_GUIDE_WORK'):
  page.locator('#extraction-settings').scroll_into_view_if_needed()
  # layout area only, including both buttons, count, size
  start=page.locator('#layout-summary').bounding_box();end=page.locator('#layout-recognition-status').bounding_box()
  page.screenshot(path=out/'layout-selector.jpg',type='jpeg',quality=85,clip=dict(x=start['x']-8,y=start['y']-43,width=start['width']+16,height=end['y']+end['height']-start['y']+50))
 # Close and reopen from the welcome screen BEFORE clicking Save project.
 expect(page.locator('#layout-save-status')).to_contain_text('Saved on this computer')
 page.close()
 page=ctx.new_page();page.on('dialog',lambda d:d.accept());page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto((root/'release/DC_Wizard.html').as_uri())
 page.locator('#launch-recent').get_by_role('button',name='Open Riverside layouts').click()
 expect(page.locator('#layout-summary')).to_contain_text('2 saved layouts')
 expect(page.locator('#layout-save-status')).to_contain_text('Saved on this computer')
 expect(page.locator('#setup-pdf-status')).to_contain_text(mech['name'])
 page.locator('#saved-layout-list').get_by_role('button',name='Edit layout A0 Structural',exact=True).click()
 expect(page.locator('#setup-pdf-status')).to_contain_text(civil['name'])
 # Reopening exactly the original project file also recovers saved layouts.
 page.close()
 other=ctx.new_page();other.on('dialog',lambda d:d.accept());other.on('pageerror',lambda e:errors.append(str(e)))
 other.goto((root/'release/DC_Wizard.html').as_uri())
 different={**profile,'rules':{'drawingChecks':[{'field':'number','kind':'allowed','values':['X-001']}]}}
 other.locator('#import-profile').set_input_files(dict(name='different-version.json',mimeType='application/json',buffer=json.dumps(different).encode()))
 expect(other.locator('#layout-summary')).to_contain_text('1 saved layout')
 other.close()
 page=ctx.new_page();page.on('dialog',lambda d:d.accept());page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto((root/'release/DC_Wizard.html').as_uri())
 page.locator('#import-profile').set_input_files(dict(name='project.json',mimeType='application/json',buffer=json.dumps(profile).encode()))
 expect(page.locator('#layout-summary')).to_contain_text('2 saved layouts')
 page.locator('#saved-layout-list').get_by_role('button',name='Edit layout A1 Mechanical',exact=True).click()
 expect(page.locator('#setup-pdf-status')).to_contain_text(mech['name'])
 expect(page.locator('#layout-save-status')).to_contain_text('Saved on this computer')
 with page.expect_download() as d:page.locator('#save-all-layouts').click()
 saved=json.loads(Path(d.value.path()).read_text())
 assert {l['name'] for l in saved['templates']}=={'A0 Structural','A1 Mechanical'},saved['templates']
 original=next(l for l in saved['templates'] if l['name']=='A0 Structural');new=next(l for l in saved['templates'] if l['name']=='A1 Mechanical')
 assert original['boxes']['number']==profile['templates'][0]['boxes']['number']
 assert new['boxes']['number']!=original['boxes']['number']
 assert new['sheetFormat']=='A1' and not new.get('recognition')
 assert custom in [f['id'] for f in new['fields']]
 assert {x['layout']:x['drawing']['name'] for x in saved['setupDrawings']}=={'A0 Structural':civil['name'],'A1 Mechanical':mech['name']}
 assert {x['layout']:base64.b64decode(x['drawing']['data']) for x in saved['setupDrawings']}=={'A0 Structural':civil['buffer'],'A1 Mechanical':mech['buffer']}
 page.locator('#saved-layout-list').get_by_role('button',name='A0 Structural',exact=False).click()
 expect(page.locator('#setup-pdf-status')).to_contain_text(civil['name'])
 expect(page.locator('#sheet')).to_be_visible()
 page.locator('#saved-layout-list').get_by_role('button',name='Edit layout A1 Mechanical',exact=True).click()
 expect(page.locator('#setup-pdf-status')).to_contain_text(mech['name'])
 expect(page.locator('#sheet')).to_be_visible()
 # Fresh app: each PDF automatically restored; mixed submission still uses each mapping.
 fresh=b.new_page(viewport={'width':1440,'height':1000},accept_downloads=True)
 fresh.on('dialog',lambda d:d.accept());fresh.on('pageerror',lambda e:errors.append(str(e)))
 fresh.goto((root/'release/DC_Wizard.html').as_uri())
 fresh.locator('#import-profile').set_input_files(dict(name='saved.json',mimeType='application/json',buffer=json.dumps(saved).encode()))
 expect(fresh.locator('#profile-file')).to_contain_text('Riverside layouts')
 fresh.locator('#step-template').click()
 expect(fresh.locator('#setup-pdf-status')).to_contain_text(civil['name'])
 fresh.locator('#saved-layout-list').get_by_role('button',name='Edit layout A1 Mechanical',exact=True).click()
 expect(fresh.locator('#setup-pdf-status')).to_contain_text(mech['name'])
 fresh.locator('#step-files').click()
 fresh.locator('#open-drawing-manager').click()
 fresh.locator('#extract-in-batches').uncheck()
 fresh.locator('#files').set_input_files([civil,mech])
 expect(fresh.locator('#drawing-manager')).to_contain_text('2 PDFs connected',timeout=30000)
 fresh.locator('#drawing-manager').get_by_role('button',name='Done',exact=True).click()
 fresh.locator('#scan').click()
 expect(fresh.locator('#results-summary')).to_contain_text('2 sheets',timeout=90000)
 fresh.locator('#review-drawings-tab').click()
 rows=fresh.locator('#result-rows tr.drawing-summary')
 expect(rows.filter(has_text='Structural-A0.pdf')).to_contain_text('A0 Structural')
 expect(rows.filter(has_text='Mechanical-A1.pdf')).to_contain_text('A1 Mechanical')
 fresh.locator('#review-template').select_option('A1 Mechanical')
 expect(rows).to_have_count(1)
 expect(rows.first).to_contain_text('A1 Mechanical')
 fresh.locator('#review-template').select_option('A0 Structural')
 expect(rows).to_have_count(1)
 expect(rows.first).to_contain_text('A0 Structural')
 # Removing one example must not remove the other.
 page.locator('#remove-setup-pdf').click()
 expect(page.locator('#setup-pdf-status')).to_contain_text('No setup PDF')
 page.locator('#saved-layout-list').get_by_role('button',name='Edit layout A0 Structural',exact=True).click()
 expect(page.locator('#setup-pdf-status')).to_contain_text(civil['name'])

 assert not errors,errors
 b.close()
print('Saved layouts and exact PDFs survive close/reopen Recent project, original JSON import, explicit project export and fresh mixed extraction.')
