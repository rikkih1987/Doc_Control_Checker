import test from 'node:test';
import assert from 'node:assert/strict';
import { createSheetRegionRenderer, graphicRegionScale, ocrRegionScale, planSheetRegionGroups } from '../src/sheet-region-renderer.js';
const box=(x,y,width=.1,height=.04)=>({x,y,width,height});
function fixture({failAtlas=false,failCrop=false}={}) {
  const renders=[],atlases=[],events=[];
  let fail=failAtlas;
  const page={
    getViewport:({scale})=>({width:1000*scale,height:700*scale}),
    render({canvas,viewport,transform}) {
      renders.push({width:canvas.width,height:canvas.height,viewport,transform,canvas});
      if(fail && canvas.atlas) { fail=false;throw Error('atlas render failed'); }
      return Promise.resolve();
    },
  };
  const createCanvas=()=>{const canvas={width:0,height:0,atlas:true};atlases.push(canvas);return canvas;};
  const destination=()=>({width:0,height:0,getContext:()=>({drawImage(...args) {
    if(failCrop)throw Error('canvas crop failed');
    events.push(args);
  }})});
  const timings={record(label){events.push(label);},measure(label,fn){events.push(label);return fn();}};
  const renderer=(options={})=>createSheetRegionRenderer(page,{createCanvas,timings,waitForRender:task=>task,...options});
  return {page,renders,atlases,events,renderer,destination};
}
test('nearby same-resolution crops render once, preserving resolution and dimensions; independent sheet scopes clean up separately',async()=>{
  const f=fixture(),first=box(.1,.1),second=box(.1,.15);
  const scope=f.renderer(),another=f.renderer();
  for(const s of [scope,another])s.configure([{box:first,kind:'ocr'},{box:second,kind:'ocr'}]);
  const scale=ocrRegionScale(f.page,first),out=f.destination(),out2=f.destination();
  await scope.render(out,first,scale);
  await scope.render(out2,second,scale);
  assert.equal(f.renders.length,1);assert.equal(out.width,500);assert.equal(out.height,140);
  assert.equal(out2.width,500);assert.equal(out2.height,140);
  assert.equal(f.events.filter(e=>e==='sharedAtlasCrop').length,2);
  await another.render(f.destination(),first,scale);
  assert.equal(f.renders.length,2);
  scope.release();assert.equal(f.atlases[0].width,0);assert.notEqual(f.atlases[1].width,0);
  another.release();assert.equal(f.atlases[1].width,0);
});
test('fallback preserves ordinary crop on render failure, crop failure, compatibility mode or memory budget',async()=>{
  const a=box(.1,.1),b=box(.1,.15),requests=[{box:a,kind:'ocr'},{box:b,kind:'ocr'}];
  for(const [options,fixtureOptions,count,event] of [
    [{},{failAtlas:true},2,'sharedAtlasFallback'],[{},{failCrop:true},2,'sharedAtlasFallback'],
    [{enabled:false},{},1,null],[{pixelBudget:10},{},1,'sharedAtlasBudgetFallback'],
  ]) {
    const f=fixture(fixtureOptions),r=f.renderer(options),out=f.destination();
    r.configure(requests);
    await r.render(out,a,ocrRegionScale(f.page,a));
    assert.equal(out.width,500);assert.equal(out.height,140);
    assert.equal(f.renders.length,count);
    assert.equal(f.renders.at(-1).canvas,out);
    if(event)assert.ok(f.events.includes(event));
    r.release();assert.ok(f.atlases.every(c=>!c.width&&!c.height));
  }
});
test('distant, near-cap, mixed-purpose and unequal-resolution crops are not grouped',()=>{
  const {page}=fixture();
  for(const requests of [
    [{box:box(.1,.1),kind:'ocr'},{box:box(.9,.9),kind:'ocr'}],
    [{box:box(.1,.1,.55,.4),kind:'ocr'},{box:box(.1,.55,.55,.4),kind:'ocr'}],
    [{box:box(.1,.1),kind:'ocr'},{box:box(.1,.15),kind:'graphic'}],
    [{box:box(.1,.1),kind:'graphic'},{box:box(.1,.15,.2,.04),kind:'graphic'}],
  ]) assert.equal(planSheetRegionGroups(page,requests).length,2);
  assert.equal(graphicRegionScale(page,box(.1,.1)),3.2);
});
test('cancelled atlas aborts without a second render and releases its canvas',async()=>{
  const f=fixture(),a=box(.1,.1),b=box(.1,.15),controller=new AbortController(),r=f.renderer({
    waitForRender:()=>{controller.abort();return Promise.reject(Error('cancelled'));},
  });
  r.configure([{box:a,kind:'ocr'},{box:b,kind:'ocr'}]);
  await assert.rejects(r.render(f.destination(),a,ocrRegionScale(f.page,a),controller.signal),{name:'AbortError'});
  assert.equal(f.renders.length,1);assert.equal(f.atlases[0].width,0);
  r.release();
});
test('title block permits sparse same-scale OCR crops without expanding to full title block',async()=>{
  const f=fixture(),a=box(.11,.1,.12,.01),b=box(.11,.36,.12,.01);
  const titleBlock=box(.1,.05,.2,.85),requests=[{box:a,kind:'ocr'},{box:b,kind:'ocr'}];
  assert.equal(planSheetRegionGroups(f.page,requests).length,2);
  assert.equal(planSheetRegionGroups(f.page,requests,titleBlock).length,1);
  const r=f.renderer();r.configure(requests,titleBlock);
  await r.render(f.destination(),a,ocrRegionScale(f.page,a));await r.render(f.destination(),b,ocrRegionScale(f.page,b));
  assert.equal(f.renders.length,1);
  assert.ok(f.renders[0].height<700*5*titleBlock.height);
  r.release();
});
test('title block never bypasses per-region cap, out-of-box checks or graphic grouping restrictions',()=>{
  const {page}=fixture(),a=box(.11,.1,.12,.01),b=box(.11,.9,.12,.01);
  const titleBlock=box(.1,.05,.2,.5);
  const requests=(first,second,kind='ocr')=>[{box:first,kind},{box:second,kind}];
  assert.equal(planSheetRegionGroups(page,requests(a,b),titleBlock).length,2);
  assert.equal(planSheetRegionGroups(page,requests(a,b,'graphic'),box(0,0,1,1)).length,2);
  // Even two in-title-block regions cannot exceed the per-render memory cap.
  assert.equal(planSheetRegionGroups(page,requests(box(.01,.01,.99,.01),box(.01,.98,.99,.01)),box(0,0,1,1)).length,2);
});
