"""Run after DCW_BUILD_VERSION=0.0.2 DCW_BUILD_CHANNEL=release npm run build:html.
Uses a fictional release manifest and verifies actual standalone header states.
No HDR server access or publishing occurs.
"""
import os
from pathlib import Path
from urllib.parse import quote
from playwright.sync_api import sync_playwright, expect
root=Path(__file__).resolve().parents[1]
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('DCW_CHROMIUM'),args=['--no-sandbox'])
    page=browser.new_page()
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    url=(root/'release/DC_Wizard.html').as_uri()
    header=page.locator('#build-info')
    page.goto(url)
    expect(header).to_contain_text('Build 0.0.2 · Not checked')
    header.get_by_role('button').click()
    d=page.locator('dialog[open]')
    expect(d).to_contain_text('Launch DC Wizard.cmd')
    expect(d.get_by_label('Central release folder')).to_have_value(r'\\omesrv3\ASMECServiceCenter\BIMdev\DC Wizard')
    page.evaluate("""window.showDirectoryPicker=async()=>({getFileHandle:async()=>({getFile:async()=>({text:async()=>JSON.stringify({schema:1,version:'0.0.3',publishedUtc:'2026-12-24T00:00:00Z',html:{path:'Releases/0.0.3/DC_Wizard.html',sha256:'a'.repeat(64)},guide:{path:'Releases/0.0.3/DC Wizard - Illustrated workflow guide.pdf',sha256:'b'.repeat(64)}})})})})""")
    d.get_by_role('button',name='Check central folder').click()
    expect(header).to_contain_text('Update available (0.0.3)')
    d.get_by_role('button',name='Close',exact=True).click()
    for text,status in [('0.0.2|current|0.0.2|2026-12-24T09:00:00Z','Current at last check'),
                        ('0.0.2|update|0.0.3|2026-12-24T09:00:00Z','Update available'),
                        ('0.0.2|offline||2026-12-24T09:00:00Z','Central check unavailable')]:
        page.goto(url+'#dcw-launch='+quote(text,safe=''))
        page.reload()
        expect(header).to_contain_text(status)
    assert not errors,errors
    browser.close()
print('Standalone release header, latest manifest check, launcher status and offline fallback messaging verified.')
