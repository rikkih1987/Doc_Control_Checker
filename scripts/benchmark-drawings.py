"""Offline browser benchmark with fictional PDFs, no HDR data.
pip install playwright reportlab pillow; set DCW_CHROMIUM for a local Chromium.
python scripts/benchmark-drawings.py --baseline /path/to/old/DC_Wizard.html
Use --delay-ms 40 as a read-latency simulation, not a network throughput result.
"""
import argparse
import csv
from collections import Counter
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from time import perf_counter

from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import expect, sync_playwright
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen.canvas import Canvas

root = Path(__file__).resolve().parents[1]
profile = dict(type='hdr-doc-control-profile', version=1, name='Throughput benchmark', templates=[
    dict(version=4, name='Benchmark layout', boxes=dict(number=dict(x=.60,y=.73,width=.38,height=.16)))
], rules=dict(drawingChecks=[dict(field='number',kind='required'),dict(field='number',kind='unique')]))


def pdf(path, number, raster=False, package=None, native_package=None):
    c = Canvas(str(path), pagesize=(500,350))
    if raster:
        img = Image.new('RGB',(1000,250),'white')
        font = ImageFont.truetype(os.environ.get('DCW_FIXTURE_FONT','/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'),140)
        ImageDraw.Draw(img).text((30,30),number,fill='black',font=font)
        c.drawImage(ImageReader(img),310,47,155,38)
    else:
        c.setFont('Helvetica',16)
        c.drawString(310,69,number)
    if native_package:
        c.setFont('Helvetica',16)
        c.drawString(65,67,native_package)
    if package:
        img = Image.new('RGB',(850,210),'white')
        font = ImageFont.truetype(os.environ.get('DCW_FIXTURE_FONT','/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'),130)
        ImageDraw.Draw(img).text((20,15),package,fill='black',font=font)
        c.drawImage(ImageReader(img),60,47,145,35)
    c.showPage()
    c.save()


def open_manager(page, html, profile=profile):
    page.on("dialog", lambda dialog: dialog.accept())
    page.goto(html.resolve().as_uri())
    page.locator('#import-profile').set_input_files(dict(name='benchmark.profile.json',mimeType='application/json',buffer=json.dumps(profile).encode()))
    try:
        expect(page.locator('#profile-file')).to_contain_text(profile['name'])
    except AssertionError as error:
        raise AssertionError('Profile import failed: '+page.locator('#status').inner_text()) from error
    page.locator('#step-files').click()
    page.get_by_role('button',name='Manage drawings',exact=True).click()
    manager=page.locator('#drawing-manager')
    manager.locator('#extract-in-batches').check()
    return manager


def wait_intake(page, manager):
    expect(manager.get_by_role('button',name='Review loaded drawings',exact=True)).to_be_visible(timeout=180000)
    manager.get_by_role('button',name='Review loaded drawings',exact=True).click()


def timings(page, directory):
    with page.expect_download() as download:
        page.locator('#download-drawing-timings').click()
    path = directory/'timings.json'
    download.value.save_as(path)
    return json.loads(path.read_text())


def run(browser, html, folder, count, delay_ms):
    page = browser.new_page(accept_downloads=True)
    page.set_default_timeout(180000)
    if delay_ms:
        page.add_init_script("""(() => {
          const original = FileReader.prototype.readAsArrayBuffer;
          FileReader.prototype.readAsArrayBuffer = function(file) {
            if (!file.name?.endsWith('.pdf')) return original.call(this,file);
            setTimeout(() => original.call(this,file), %d);
          };
        })()""" % delay_ms)
    manager = open_manager(page,html)
    start = perf_counter()
    page.locator('#pdf-folder').set_input_files(folder)
    wait_intake(page,manager)
    first = perf_counter() - start
    expect(page.locator('#review-in-progress')).to_be_hidden(timeout=180000)
    expect(page.locator('#results-summary')).to_contain_text(f'{count} sheets')
    elapsed = perf_counter() - start
    report = timings(page,folder.parent) if page.locator('#download-drawing-timings').count() else None
    with page.expect_download() as download:
        page.locator('#export-csv').click()
    path=folder.parent/'register.csv'
    download.value.save_as(path)
    with path.open(encoding='utf-8-sig',newline='') as file:
        values=Counter(row['Drawing number'].strip() for row in csv.DictReader(file))
    expected=Counter(f'A-{i:05}' for i in range(count))
    exact=sum((expected & values).values())
    page.close()
    return {'build':str(html),'pdfs':count,'delay_per_read_ms':delay_ms,
            'browser_first_review_seconds':round(first,3),'browser_total_seconds':round(elapsed,3),
            'exact_drawing_numbers':exact,'instrumentation':report}


def launch(p):
    return p.chromium.launch(executable_path=os.environ.get('DCW_CHROMIUM'),args=['--no-sandbox','--disable-dev-shm-usage'])


def main():
    args=argparse.ArgumentParser()
    args.add_argument('--html',type=Path,default=root/'release/DC_Wizard.html')
    args.add_argument('--baseline',type=Path)
    args.add_argument('--count',type=int,default=1000)
    args.add_argument('--raster',type=int,default=0,help='Spread this many raster PDFs through the set')
    args.add_argument('--delay-ms',type=int,default=0)
    opt=args.parse_args()
    if not 0 <= opt.raster <= opt.count or not 1 <= opt.count <= 5000:
        args.error('count must be 1–5000 and raster cannot exceed it')
    with TemporaryDirectory() as temp, sync_playwright() as p:
        folder=Path(temp)/'fictional-drawing-set'
        folder.mkdir()
        raster_indices={int(i*opt.count/opt.raster) for i in range(opt.raster)}
        for i in range(opt.count):
            pdf(folder/f'sheet-{i:05}.pdf',f'A-{i:05}',i in raster_indices)
        browser=launch(p)
        for html in (opt.baseline,opt.html):
            if html:
                for delay in sorted({0,opt.delay_ms}):
                    print(json.dumps(run(browser,html,folder,opt.count,delay)),flush=True)
        browser.close()


if __name__ == '__main__':
    main()
