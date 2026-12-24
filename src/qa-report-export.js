import shell from './qa-report-shell.html?raw';
import css from './qa-report.css?inline';
import script from './qa-report-client.js?raw';
import { makeQaReport, serialiseQaReport } from './qa-report-model.js';
import { renderRegionPreview, waitForRender } from './extraction.js';
import { whileDrawingActive, withDrawingDeadline } from './drawing-deadline.js';
import { download } from './templates.js';

// Avoid an oversized HTML attachment on very large or heavily failed drawing
// sets. All issue rows and their text survive either evidence limit.
const imageLimit = 300, payloadLimit = 20 * 1024 * 1024;
function borderedCrop(box) {
  if (![box.x,box.y,box.width,box.height].every(Number.isFinite) || box.width<=0 || box.height<=0) return null;
  const padX=Math.min(.035, Math.max(.004,box.width*.1));
  const padY=Math.min(.035, Math.max(.003,box.height*.28));
  const x=Math.max(0,box.x-padX), y=Math.max(0,box.y-padY);
  const right=Math.min(1,box.x+box.width+padX), bottom=Math.min(1,box.y+box.height+padY);
  if (right<=x || bottom<=y) return null;
  return {x,y,width:right-x,height:bottom-y};
}
export async function captureQaEvidence(row,box,acquire) {
  const expanded=borderedCrop(box);
  if (!expanded) return null;
  return withDrawingDeadline(async signal=>{
    const lease=await acquire(signal);
    let canvas;
    try{
      const page=await whileDrawingActive(signal,()=>lease.pdf.getPage(row.number));
      canvas=document.createElement('canvas');
      await waitForRender(renderRegionPreview(page,canvas,expanded,1050),signal);
      const ctx=canvas.getContext('2d');
      if(!ctx) return null;
      const x=(box.x-expanded.x)/expanded.width*canvas.width;
      const y=(box.y-expanded.y)/expanded.height*canvas.height;
      const w=box.width/expanded.width*canvas.width,h=box.height/expanded.height*canvas.height;
      ctx.strokeStyle='#af1929';ctx.lineWidth=Math.max(2,Math.round(Math.min(w,h)*.06));
      const inset=ctx.lineWidth/2;
      ctx.strokeRect(Math.max(inset,x),Math.max(inset,y),
        Math.max(0,Math.min(w,canvas.width-x-ctx.lineWidth)),Math.max(0,Math.min(h,canvas.height-y-ctx.lineWidth)));
      const jpeg=canvas.toDataURL('image/jpeg',.86);
      return jpeg.startsWith('data:image/jpeg;base64,') ? jpeg : null;
    } finally{
      if(canvas)canvas.width=canvas.height=0;
      lease.release();
    }
  },8000);
}

export async function exportQaReport(options, { getPdf, acquirePdf, progress = () => {}, filename, save, evidenceMode='all' }) {
  const {report,captures}=makeQaReport(options);
  if(!['failures','all','none'].includes(evidenceMode))evidenceMode='all';
  report.evidenceMode=evidenceMode;
  const jobs=new Map();
  for(const {row,box,item} of captures) {
    if(evidenceMode==='none'||(evidenceMode==='failures'&&item.state!=='fail')){item.evidenceNote='Screenshot not requested by the report evidence setting. The full finding and its values remain included.';continue;}
    const key=JSON.stringify([row.input.key,row.number,box.x,box.y,box.width,box.height]);
    let job=jobs.get(key);
    if(!job) {job={row,box,items:[]};jobs.set(key,job);}
    job.items.push(item);
  }
  let eligible=0, bytes=0, done=0;
  const queue=[];
  for(const job of jobs.values()) {
    job.entry=getPdf(job.row);
    if(!job.entry) {
      for(const item of job.items)item.evidenceNote='Source PDF was not connected at export. Reconnect the PDF to include a crop.';
    } else if (eligible++>=imageLimit) {
      for(const item of job.items)item.evidenceNote='Crop omitted to keep this report shareable. The check and its values are still included.';
    } else queue.push(job);
  }
  // Keep two documents at most in active crop rendering, ordered by QA result.
  let cursor=0;
  async function worker(){
    while(cursor<queue.length){
      const job=queue[cursor++];
      let jpeg;
      if(bytes<payloadLimit) {
        try{jpeg=await captureQaEvidence(job.row,job.box,signal=>acquirePdf(job.entry,signal));}catch{ /* Text remains available when source evidence cannot render. */ }
      }
      if(jpeg && bytes+jpeg.length<=payloadLimit){
        const idx=report.images.push(jpeg)-1;
        bytes+=jpeg.length;
        for(const item of job.items)item.image=idx;
      } else for(const item of job.items)item.evidenceNote=jpeg || bytes>=payloadLimit ?
        'Crop omitted to keep this report shareable. The check and its values are still included.' :
        'The PDF crop could not be rendered. The check and its values are still included.';
      progress(++done,queue.length);
    }
  }
  progress(0,queue.length);
  await Promise.all([worker(),worker()]);
  const parts={CSS:css, DATA:serialiseQaReport(report), SCRIPT:script};
  const html=shell.replace(/%%QA_(CSS|DATA|SCRIPT)%%/g,(_,key)=>parts[key]);
  if (save) await save(html);
  else download(filename+'.html',html,'text/html;charset=utf-8');
  return {images:report.images.length, drawings:report.rows.length, omitted:captureMissing(report)};
}
function captureMissing(report) {
  return report.rows.reduce((sum,row)=>sum+row.issues.filter(issue=>!Number.isSafeInteger(issue.image) && Boolean(issue.evidenceNote) &&
    /^(Source PDF was not connected|Crop omitted|The PDF crop could not)/.test(issue.evidenceNote)).length,0);
}
