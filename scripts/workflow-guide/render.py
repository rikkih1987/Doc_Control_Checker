import re
import os
import json
from datetime import UTC, datetime
from pathlib import Path
from xml.sax.saxutils import escape, quoteattr
from PIL import Image
from reportlab import rl_config
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.pagesizes import A4
from reportlab.lib.colors import HexColor
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.utils import ImageReader
from reportlab.platypus import Paragraph
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
project=Path(__file__).resolve().parents[2]
root=Path(os.environ.get('DCW_GUIDE_WORK',project/'tmp'/'workflow-guide'))
repo=project/'ZZ_Documents'
source=(repo/'DC Wizard - Workflow guide source.md').read_text()
dest=repo/'DC Wizard - Illustrated workflow guide.pdf'
W,H=A4
L=42; R=W-L; usable=R-L
ink='#142D31'; muted='#4F656A'; accent='#006B59'; dark='#123737'; soft='#E9F4EF'; background='#F7F9F8'
for name, filename in [('Body','DejaVuSans.ttf'),('Bold','DejaVuSans-Bold.ttf'),('Code','DejaVuSansMono.ttf')]:
 pdfmetrics.registerFont(TTFont(name,str(Path(os.environ.get('DCW_GUIDE_FONTS','/usr/share/fonts/truetype/dejavu'))/filename)))
pdfmetrics.registerFontFamily('Body',normal='Body',bold='Bold')
rl_config.useA85 = 0
c=Canvas(str(dest),pagesize=A4,pageCompression=1)
c.setTitle('DC Wizard | Illustrated workflow guide')
c.setAuthor('HDR Digital Delivery')
def color(value): return HexColor(value)
def word(x,y,value,size=10,font='Body',tone=ink):
 c.setFillColor(color(tone));c.setFont(font,size);c.drawString(x,y,value)
def line(x1,y1,x2,y2,tone='#CADCD5'):
 c.setStrokeColor(color(tone));c.setLineWidth(.7);c.line(x1,y1,x2,y2)
def inline(value):
 value=escape(value)
 value=re.sub(r'\[([^\]]+)\]\((https://[^)]+)\)', lambda m:f'<link href={quoteattr(m[2])} color="{accent}"><u>{m[1]}</u></link>',value)
 value=re.sub(r'\*\*(.+?)\*\*',r'<b>\1</b>',value)
 return re.sub(r'`([^`]+)`',r'<font name="Code">\1</font>',value)
def paragraph(text,width,size=10.2,leading=15,tone=ink):
 return Paragraph(inline(text),ParagraphStyle('g',fontName='Body',fontSize=size,leading=leading,textColor=color(tone)))
def para(x,y,text,width=usable,size=10.2,leading=15,tone=ink):
 p=paragraph(text,width,size,leading,tone);_,h=p.wrap(width,1000);p.drawOn(c,x,y-h);return y-h
def button(x,top,txt,href):
 width=pdfmetrics.stringWidth(txt,'Bold',10.5)+30
 c.setFillColor(color(accent));c.roundRect(x,top-30,width,30,6,fill=1,stroke=0)
 word(x+15,top-19,txt,10.5,'Bold','#FFFFFF')
 c.linkURL(href,(x,top-30,x+width,top),relative=0)
def callout(y,txt):
 p=paragraph(txt,usable-26,9.4,14);_,h=p.wrap(usable-26,1000)
 c.setFillColor(color(soft));c.roundRect(L,y-h-20,usable,h+20,7,fill=1,stroke=0)
 p.drawOn(c,L+13,y-h-10)
 return y-h-27
def step(y,number,txt):
 c.setFillColor(color(soft));c.circle(L+10,y-8,9,fill=1,stroke=0)
 c.setFillColor(color(accent));c.setFont('Bold',9);c.drawCentredString(L+10,y-11,str(number))
 return para(L+27,y,txt,usable-27)-9
def fig(y,key,note,cap=300):
 path=root/'img'/f'{key}.jpg'
 with Image.open(path) as im: iw,ih=im.size
 k=min(usable/iw,cap/ih)
 size=(iw*k,ih*k)
 x=L+(usable-size[0])/2
 c.setStrokeColor(color('#C8D9D3'));c.setLineWidth(.7)
 c.rect(x-.4,y-size[1]-.4,size[0]+.8,size[1]+.8,fill=0,stroke=1)
 c.drawImage(ImageReader(str(path)),x,y-size[1],width=size[0],height=size[1],mask=None)
 return para(L,y-size[1]-7,note,usable,8.7,12,muted)-14
def pair(y,left,right,note):
    spans = [(left, usable*.73),(right, usable*.23)] if right == 'magnifier' else [(left, usable*.48),(right, usable*.48)]
    maxh = 0
    for index,(key,span) in enumerate(spans):
        path = root/'img'/f'{key}.jpg'
        with Image.open(path) as im: iw,ih = im.size
        k = min(span/iw,(230 if right == "magnifier" else 125 if right == "field-purpose" else 150 if right == "explicit-default-layout" else 178)/ih)
        ww,hh = iw*k,ih*k
        x = L if index == 0 else R-ww
        c.setStrokeColor(color('#C8D9D3'));c.setLineWidth(.7)
        c.rect(x-.4,y-hh-.4,ww+.8,hh+.8,fill=0,stroke=1)
        c.drawImage(ImageReader(str(path)),x,y-hh,width=ww,height=hh)
        maxh=max(maxh,hh)
    return para(L,y-maxh-7,note,usable,8.7,12,muted)-14

def chrome(page,total):
 line(L,45,R,45)
 word(L,29,'DC WIZARD  /  ILLUSTRATED WORKFLOW',8,'Bold',muted)
 c.setFont('Bold',8);c.setFillColor(color(muted));c.drawRightString(R,29,f'{page:02d} / {total:02d}')
pages=[]
for heading,body in re.findall(r'^# ([^\n]+)\n(.*?)(?=^# |\Z)',source,re.M|re.S):
 pages.append((heading,body))
total=len(pages)+1
c.bookmarkPage('cover')
c.addOutlineEntry('Start here','cover')
c.setFillColor(color(dark));c.rect(0,H-264,W,264,fill=1,stroke=0)
word(L,H-65,'HDR  /  DIGITAL DELIVERY',11,'Bold','#A2DCCB')
word(L,H-131,'DC Wizard',51,'Bold','#FFFFFF')
word(L,H-173,'Illustrated workflow guide',22,'Body','#E0F1EB')
para(L,H-199,'Map a title block, check individual drawings, and review a drawing set on your own or with a team.',usable,12,18,'#E0F1EB')
button(L,H-286,'Download a build', 'https://github.com/rikkih1987/Doc_Control_Checker/actions/workflows/standalone-html.yml')
y=para(L,H-333,'Choose the latest successful run on <b>main</b>, download the <b>DC Wizard</b> artifact, unzip it and open <b>DC_Wizard.html</b> in desktop Edge. For a team pilot, give everyone the same verified build.'.replace('<b>','**').replace('</b>','**'),usable,10.2,15)
word(L,y-30,'JUMP TO A STAGE',9,'Bold',accent)
y-=53
workflow_tags=['0','1','1a','1b','1c','2','2a','2b','2c','3','3a','3b','3c','4','4a','4b','5','5a','5b','A','B','C','D','E','F','G']
for i,(heading,_) in enumerate(pages,1):
 word(L,y,workflow_tags[i-1],9,'Bold',accent)
 word(L+34,y,heading,10,'Bold')
 c.setFont('Body',9);c.setFillColor(color(muted));c.drawRightString(R,y,str(i+1))
 c.linkRect('',f'p{i}',(L,y-5,R,y+12),relative=0,thickness=0)
 line(L,y-9,R,y-9,'#DCE6E0')
 y-=11.4
y=callout(y-5,'**Standards** = reusable checks. **Project** = pinned standards, mappings and team. **Submission** = PDFs and review decisions. A review backup is an optional local recovery copy.')
commit=json.loads((root/'build.json').read_text())['commit']
today=datetime.now(UTC)
date=f'{today.day} {today.strftime("%B %Y")}'
word(L,61,f'Workflow build {commit} · {date} · Fictional sample data',8.2,'Body',muted)
chrome(1,total);c.showPage()
caps={'standards-editor':196,'standards-usage':182,'layout-recognition':132,'layout-preflight':141,'qa-report':255,'setup':275,'check':245,'check-examples':205,'revision-format':305,'filename-composition':305,'rules-applied':55,'phrases':155,'package':190,'package-area':180,'expected':275,'ocr-workers':208,'ocr-live':155,'manual-ocr':290,'intake-dashboard':180,'progress-checklist':190,'progress-details':180,'intake':115,'timing-download':23,'review':140,'review-recovery':285,'review-filter-empty':107,'review-status':50,'review-signoff':82,'drawing-grid':120,'quick-review':120,'exports':90,'compare':250,'saved-reference':125,'directory':145,'team':175,'assign':195,'publish':95,'queue':165,'project-launch':230,'complete-submission':185,'complete-submission-exceptions':295,'issue-register':235,'corrected-drawings':270,'review-coloured-grid':90,'sheet-review-compact':215,'sheet-approval-review':175,'add-layout':235,'layout-selector':190,'setup-readiness':160,'manual-layout':180,'reading-conflict':300,'previous-submission':285}
for i,(heading,body) in enumerate(pages,1):
 c.bookmarkPage(f'p{i}');c.addOutlineEntry(heading,f'p{i}')
 word(L,H-44,('CORE WORKFLOW  /  STEP ' if workflow_tags[i-1][0].isdigit() else 'OPTIONAL RECOVERY  /  ' if workflow_tags[i-1]=='G' else 'SHARED REVIEW  /  ')+workflow_tags[i-1],9,'Bold',accent)
 word(L,H-86,heading,27,'Bold',ink)
 line(L,H-103,R,H-103)
 y=H-122
 for raw in body.splitlines():
  t=raw.strip()
  if not t: continue
  if t.startswith('{pair '):
   keys,caption=t[6:-1].split('|',1)
   y=pair(y-3,*keys.split(),caption)
  elif t.startswith('{img '):
   key,caption=t[5:-1].split('|',1)
   y=fig(y-3,key,caption,caps[key])
  elif t.startswith('> '):
   y=callout(y-2,t[2:])
  elif re.match(r'^\d+\. ',t):
   n,txt=t.split('. ',1);y=step(y,n,txt)
  else:
   y=para(L,y,t,usable,10.7,16,muted)-15
 if y<51: raise ValueError(f'Page {i+1} overflows: {y}')
 chrome(i+1,total);c.showPage()
c.save()
print('Saved',dest,dest.stat().st_size)
