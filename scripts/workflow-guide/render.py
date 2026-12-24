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
def callout(y,txt):
 p=paragraph(txt,usable-26,9.4,14);_,h=p.wrap(usable-26,1000)
 c.setFillColor(color(soft));c.roundRect(L,y-h-20,usable,h+20,7,fill=1,stroke=0)
 p.drawOn(c,L+13,y-h-10)
 return y-h-27
def step(y,number,txt):
 c.setFillColor(color(soft));c.circle(L+10,y-8,9,fill=1,stroke=0)
 c.setFillColor(color(accent));c.setFont('Bold',9);c.drawCentredString(L+10,y-11,str(number))
 return para(L+27,y,txt,usable-27)-9
# Numbered outlines point to real controls (normalised to capture size).
# Keep these coordinates aligned with capture.py and test screenshots.
annotations={
 'add-layout':[(1,.02,.32,.98,.42),(2,.015,.50,.38,.62),(3,.83,.86,.985,.97)],
 
 'compare':[(1,.012,.80,.455,.89),(2,.617,.87,.778,.96),(3,.797,.87,.98,.96)],

 'sheet-approval-review':[(1,.035,.18,.732,.23),(2,.75,.505,.967,.601),(3,.035,.551,.304,.590)]
}
def annotate(key,x,y,w,h):
 for n,a,b,d,e in annotations.get(key,[]):
  c.setStrokeColor(color('#1664A7'));c.setLineWidth(1.5)
  c.roundRect(x+a*w,y+(1-e)*h,(d-a)*w,(e-b)*h,3,stroke=1,fill=0)
  xx=x+a*w+5; yy=y+(1-b)*h+3
  c.setFillColor(color('#1664A7'));c.circle(xx,yy,7,stroke=0,fill=1)
  c.setFillColor(color('#FFFFFF'));c.setFont('Bold',8);c.drawCentredString(xx,yy-2.8,str(n))
def flow(y,text,arrows=True):
 items=text.split('|')
 assert len(items)%2==0
 n=len(items)//2; gap=18; ww=(usable-gap*(n-1))/n; hh=66
 for i in range(n):
  x=L+i*(ww+gap)
  c.setFillColor(color('#EAF3F1'));c.setStrokeColor(color('#BCD6CE'));c.roundRect(x,y-hh,ww,hh,7,fill=1,stroke=1)
  t=para(x+9,y-10,'**'+items[i*2]+'**',ww-18,10,13,accent)
  para(x+9,t-5,items[i*2+1],ww-18,9.2,12,ink)
  if arrows and i<n-1:
   a=x+ww+3; b=x+ww+gap-3; mid=y-hh/2
   c.setStrokeColor(color(accent));c.setLineWidth(1.4);c.line(a,mid,b,mid)
   c.line(b-4,mid+4,b,mid);c.line(b-4,mid-4,b,mid)
 return y-hh-15
def status(y,text):
 palette={'green':('#E2F4E8','#1B653B'),'red':('#FBE6E6','#9C2934'),'amber':('#FFF1D6','#805415'),'blue':('#E7F1FC','#255C99'),'grey':('#EDF1F3','#4B6065')}
 items=text.split('|');n=len(items)//2;gap=6;w=(usable-gap*(n-1))/n
 for i in range(n):
  x=L+i*(w+gap);bg,fg=palette[items[i*2+1]]
  c.setFillColor(color(bg));c.roundRect(x,y-34,w,34,5,fill=1,stroke=0)
  p=paragraph('**'+items[i*2]+'**',w-12,8.5,10.5,fg);_,h=p.wrap(w-12,100);p.drawOn(c,x+6,y-17-h/2)
 return y-44
# Focus long or wide captures on the relevant controls. Clip the original
# image in the PDF so its full-resolution source remains available for reuse.
crops={
 'retry-queue':(0,.54,1,.94),
 'field-purpose':(0,0,1,.49),
 'layout-selector':(0,0,1,.38),
 'review-coloured-grid':(.025,.535,.58,.718),
 'layout-recognition':(0,.18,1,.89),
 'sheet-rejected-checks':(.745,.215,.975,.755),
 'review-fixed-tabs-drawings':(.025,.138,.975,.36),
 'review-fixed-tabs-submission':(.025,.50,.975,.968),
}
def crop_geometry(key):
 path=root/'img'/f'{key}.jpg'
 with Image.open(path) as im: iw,ih=im.size
 a,b,d,e=crops.get(key,(0,0,1,1))
 return path,iw,ih,a,b,d,e
def draw_capture(key,x,top,span,cap):
 path,iw,ih,a,b,d,e=crop_geometry(key)
 k=min(span/(iw*(d-a)),cap/(ih*(e-b)))
 w,h=iw*k*(d-a),ih*k*(e-b)
 c.saveState()
 clip=c.beginPath();clip.rect(x,top-h,w,h);c.clipPath(clip,stroke=0,fill=0)
 full_x=x-a*iw*k;full_y=top+b*ih*k-ih*k
 c.drawImage(ImageReader(str(path)),full_x,full_y,width=iw*k,height=ih*k)
 annotate(key,full_x,full_y,iw*k,ih*k)
 c.restoreState()
 c.setStrokeColor(color('#C8D9D3'));c.setLineWidth(.7)
 c.rect(x-.4,top-h-.4,w+.8,h+.8,fill=0,stroke=1)
 return w,h
def dimensions(key,span,cap):
 _,iw,ih,a,b,d,e=crop_geometry(key)
 k=min(span/(iw*(d-a)),cap/(ih*(e-b)))
 return iw*k*(d-a),ih*k*(e-b)
def fig(y,key,note,cap=300):
 w,h=dimensions(key,usable,cap)
 draw_capture(key,L+(usable-w)/2,y,usable,cap)
 return para(L,y-h-9,note,usable,8.7,12,muted)-14
def pair(y,left,right,note):
    spans = [(left, usable*.73),(right, usable*.23)] if right == 'magnifier' else [(left, usable*.48),(right, usable*.48)]
    cap=270 if right=='sheet-rejected-checks' else 175 if left=='layout-selector' else 230 if right=='magnifier' else 190 if right in ['explicit-default-layout','layout-preflight'] else 178
    maxh=0
    for index,(key,span) in enumerate(spans):
        ww,hh=dimensions(key,span,cap)
        # Centre inside each column (rather than pinning narrow images to edges).
        x=L+(span-ww)/2 if index==0 else R-span+(span-ww)/2
        draw_capture(key,x,y,span,cap)
        maxh=max(maxh,hh)
    return para(L,y-maxh-7,note,usable,8.7,12,muted)-14

def chrome(page,total):
 line(L,45,R,45)
 word(L,29,'DC WIZARD  /  ILLUSTRATED WORKFLOW',8,'Bold',muted)
 c.setFont('Bold',8);c.setFillColor(color(muted));c.drawRightString(R,29,f'{page:02d} / {total:02d}')
 if page>2:
  word(R-104,29,'Contents',8,'Bold',accent);c.linkRect('','contents',(R-110,23,R-56,39),relative=0,thickness=0)
pages=[]
for heading,body in re.findall(r'^# ([^\n]+)\n(.*?)(?=^# |\Z)',source,re.M|re.S):
 pages.append((heading,body))
total=len(pages)+2
c.bookmarkPage('cover')
c.addOutlineEntry('Start here','cover')
c.setFillColor(color(dark));c.rect(0,H-218,W,218,fill=1,stroke=0)
word(L,H-53,'HDR  /  DIGITAL DELIVERY',11,'Bold','#A2DCCB')
word(L,H-112,'DC Wizard',48,'Bold','#FFFFFF')
word(L,H-152,'Step-by-step visual guide',22,'Body','#E0F1EB')
para(L,H-172,'Open DC Wizard using your desktop shortcut. Create a new project or open an existing one from the welcome screen.',usable,12,17,'#E0F1EB')
word(L,H-247,'THE WORKFLOW AT A GLANCE',10,'Bold',accent)
quick=[
 ('1','Open project','Choose your project and test the title block.',2),
 ('2','Set up checks','Create or apply rules and optional packages.',6),
 ('3','Add PDFs','Load the submission, extract fields and track progress.',10),
 ('4','Review drawings','Resolve findings and verify unread fields.',14),
 ('5','Compare','Optional reference register or previous submission.',17),
 ('6','Export and complete','Send findings, recheck corrections, record QA.',16)]
y=H-262
for number,title,desc,idx in quick:
 c.setFillColor(color(soft));c.roundRect(L,y-48,usable,48,6,fill=1,stroke=0)
 c.setFillColor(color(accent));c.circle(L+19,y-24,12,fill=1,stroke=0)
 c.setFillColor(color('#FFFFFF'));c.setFont('Bold',11);c.drawCentredString(L+19,y-28,number)
 word(L+40,y-17,title,12,'Bold')
 para(L+40,y-23,desc,usable-80,9.2,12,muted)
 word(R-26,y-28,'>',12,'Bold',accent)
 c.linkRect('',f'p{idx}',(L,y-48,R,y),relative=0,thickness=0)
 y-=54
y=callout(y-4,'**Already set up?** Start at Add PDFs. Reviewing with others? Open the shared review instead. Click any step above to jump to its instructions.')
c.setFillColor(color(accent));c.roundRect(L,y-32,118,30,6,fill=1,stroke=0)
word(L+15,y-21,'Find a topic',10.5,'Bold','#FFFFFF')
c.linkRect('','contents',(L,y-32,L+118,y-2),relative=0,thickness=0)
# Internal contents link rather than relying on an external navigation link.
commit=json.loads((root/'build.json').read_text())['commit']
today=datetime.now(UTC)
date=f'{today.day} {today.strftime("%B %Y")}'
word(L,61,f'User guide · {date} · Fictional sample data',8.2,'Body',muted)
chrome(1,total);c.showPage()
c.bookmarkPage('contents');c.addOutlineEntry('Find a topic','contents')
word(L,H-47,'QUICK REFERENCE',10,'Bold',accent)
word(L,H-85,'Find a topic',31,'Bold')
y=para(L,H-105,'Open DC Wizard and choose the project you want to work on. Use this index to jump to any task. If your project is already set up, start at **Add PDFs** or join a shared review.',usable,10.5,15)-13
groups=[('SET UP ONCE',0,9),('REVIEW EACH SUBMISSION',9,19),('SHARED PROJECTS AND COMPLETION',19,26),('ADVANCED CHECKS',26,27)]
for label,first,last in groups:
 word(L,y,label,9,'Bold',accent);y-=19
 for i in range(first,last):
  heading=pages[i][0]
  word(L+8,y,heading,10,'Bold')
  c.setFont('Body',9);c.setFillColor(color(muted));c.drawRightString(R-5,y,str(i+3))
  c.linkRect('',f'p{i+1}',(L,y-5,R,y+11),relative=0,thickness=0)
  line(L,y-6,R,y-6,'#DCE6E0');y-=16
 y-=11
chrome(2,total);c.showPage()
workflow_tags=['0','1','1a','1b','1c','2','2a','2b','2c','3','3a','3b','3c','4','4a','4b','5','5a','5b','A','B','C','D','E','F','G','H']
caps={'project-create':115,'field-purpose':145,'standards-editor':196,'standards-usage':175,'layout-recognition':170,'layout-preflight':150,'qa-report':195,'setup':275,'check':245,'check-examples':205,'revision-format':305,'filename-composition':305,'rules-applied':55,'phrases':155,'package':190,'package-area':180,'expected':275,'ocr-workers':204,'ocr-live':61,'manual-ocr':290,'intake-dashboard':210,'intake-dashboard-reconnect':200,'retry-queue':210,'retry-settings':204,'progress-checklist':190,'progress-details':170,'intake':155,'start-submission':160,'compare-status':45,'timing-download':23,'review':140,'review-recovery':185,'save-review':40,'review-filter-empty':80,'reviewer-identity':42,'review-fixed-tabs-drawings':88,'review-fixed-tabs-quick':185,'quick-verify-next':145,'qa-email-draft':142,'review-fixed-tabs-submission':142,'review-grouped':155,'named-verification':145,'manual-skipped':180,'review-status':50,'review-signoff':82,'drawing-grid':120,'quick-review':120,'exports':90,'compare':225,'saved-reference':125,'directory':180,'team':185,'assign':195,'publish':95,'queue':165,'project-launch':305,'complete-submission':185,'complete-submission-exceptions':245,'issue-register':235,'corrected-drawings':270,'review-coloured-grid':104,'sheet-rejected-checks':222,'sheet-review-compact':215,'sheet-approval-review':221,'add-layout':218,'layout-selector':190,'setup-readiness':160,'manual-layout':180,'reading-conflict':330,'previous-submission':285,'advanced-conditional':245}
for i,(heading,body) in enumerate(pages,1):
 c.bookmarkPage(f'p{i}');c.addOutlineEntry(heading,f'p{i}')
 word(L,H-44,('CORE WORKFLOW  /  STEP ' if workflow_tags[i-1][0].isdigit() else 'OPTIONAL RECOVERY  /  ' if workflow_tags[i-1]=='G' else 'SUBMISSION RECORD  /  ' if workflow_tags[i-1] in ('E','F') else 'ADVANCED CHECKS  /  ' if workflow_tags[i-1]=='H' else 'SHARED REVIEW  /  ')+workflow_tags[i-1],9,'Bold',accent)
 word(L,H-86,heading,min(27,27*usable/max(usable,pdfmetrics.stringWidth(heading,'Bold',27))),'Bold',ink)
 line(L,H-103,R,H-103)
 y=H-122
 for raw in body.splitlines():
  t=raw.strip()
  if not t: continue
  if t.startswith('{flow '):
   y=flow(y-3,t[6:-1])
  elif t.startswith('{cards '):
   y=flow(y-3,t[7:-1],arrows=False)
  elif t.startswith('{status '):
   y=status(y-3,t[8:-1])
  elif t.startswith('{pair '):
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
 if y<51: raise ValueError(f'Page {i+2} {heading} overflows: {y}')
 chrome(i+2,total);c.showPage()
c.save()
print('Saved',dest,dest.stat().st_size)
