// Reuse nearby crops at their existing pixel scale for one sheet only.
// There is deliberately no global page/canvas cache: a page may be rendered
// concurrently by the PDF preview, different review jobs, or OCR retries.
export const REGION_PIXEL_CAP = 8_000_000;
const SHEET_PIXEL_CAP = 12_000_000;
const MAX_EDGE = 12_000;
const right = box => box.x + box.width;
const bottom = box => box.y + box.height;
const area = box => box.width * box.height;

function union(a, b) {
  const x = Math.min(a.x,b.x), y = Math.min(a.y,b.y);
  return { x, y, width: Math.max(right(a),right(b))-x, height: Math.max(bottom(a),bottom(b))-y };
}
const boxKey = box => [box.x, box.y, box.width, box.height].join(':');
const sameScale = (a,b) => Math.abs(a-b)<=1e-10*Math.max(a,b);
const dims = (viewport, box, pad=0) => ({
  width:Math.max(1,Math.ceil(viewport.width*box.width))+pad,
  height:Math.max(1,Math.ceil(viewport.height*box.height))+pad,
});

export function ocrRegionScale(page, box) {
  const view=page.getViewport({scale:1}), width=view.width*box.width, height=view.height*box.height;
  return Math.min(360/72,Math.sqrt(REGION_PIXEL_CAP/(width*height)),MAX_EDGE/Math.max(width,height));
}
export function graphicRegionScale(page,box) {
  const view=page.getViewport({scale:1});
  return 320/Math.max(view.width*box.width,view.height*box.height);
}

function contains(bounds,box) {
  return bounds && [bounds.x,bounds.y,bounds.width,bounds.height].every(Number.isFinite) &&
    bounds.width>0 && bounds.height>0 && box.x>=bounds.x-1e-8 && box.y>=bounds.y-1e-8 &&
    right(box)<=right(bounds)+1e-8 && bottom(box)<=bottom(bounds)+1e-8;
}

export function planSheetRegionGroups(page, requests, titleBlock=null) {
  const groups=[];
  for (const {box,kind} of requests) {
    if(!box || ![box.x,box.y,box.width,box.height].every(Number.isFinite) || box.width<=0 || box.height<=0) continue;
    const scale=kind==='graphic' ? graphicRegionScale(page,box) : ocrRegionScale(page,box);
    if(!Number.isFinite(scale) || scale<=0)continue;
    // Identical region requests need not contribute twice to union eligibility.
    if(groups.some(group=>group.kind===kind&&sameScale(group.scale,scale)&&group.keys.has(boxKey(box))))continue;
    const candidate=groups.find(group=>{
      if(group.kind!==kind||!sameScale(group.scale,scale))return false;
      const merged=union(group.box,box);
      const {width,height}=dims(page.getViewport({scale:group.scale}),merged,1);
      return width<=MAX_EDGE && height<=MAX_EDGE && width*height<=REGION_PIXEL_CAP &&
        (area(merged)<=6*(group.area+area(box)) ||
          // Sparse OCR regions in the explicitly mapped title block can share
          // a bounded, same-resolution atlas. Graphics retain their ordinary
          // grouping and pixel scale. Never expand to the entire title block.
          (kind==='ocr' && contains(titleBlock,merged)));
    });
    if(candidate) {
      candidate.box=union(candidate.box,box);candidate.keys.add(boxKey(box));candidate.area+=area(box);
    } else groups.push({kind,scale,box,area:area(box),keys:new Set([boxKey(box)])});
  }
  return groups;
}

export function createSheetRegionRenderer(page, {
  enabled=true, timings, waitForRender, annotationMode=0,
  createCanvas=()=>document.createElement('canvas'), pixelBudget=SHEET_PIXEL_CAP,
}={}) {
  let groups=[], used=0, released=false;
  const measure=(label,work)=>timings?timings.measure(label,work):work();
  const record=label=>timings?.record(label,0);
  function dispose(group) {
    if(group.canvas) {
      try{group.canvas.width=group.canvas.height=0;}catch{/* canvas is already unusable */}
      used-=group.pixels;group.canvas=null;group.pixels=0;
    }
  }
  function clear() {for(const group of groups)dispose(group);groups=[];}
  async function direct(canvas,box,scale,signal,pad=0) {
    signal?.throwIfAborted();
    const viewport=page.getViewport({scale});
    Object.assign(canvas,dims(viewport, box,pad));
    await measure('pdfRegionRender',()=>waitForRender(page.render({
      canvas,viewport,annotationMode,
      transform:[1,0,0,1,-viewport.width*box.x,-viewport.height*box.y],
    }),signal));
  }
  return {
    measure,
    configure(requests,titleBlock=null) {
      if(released)return;
      clear();
      if(enabled)groups=planSheetRegionGroups(page,requests,titleBlock);
    },
    release() {released=true;clear();},
    async render(canvas,box,scale,signal,kind='ocr') {
      signal?.throwIfAborted();
      const group=!released&&enabled&&groups.find(g=>!g.failed&&g.kind===kind&&g.keys.size>1&&
        sameScale(g.scale,scale)&&g.keys.has(boxKey(box)));
      if(!group) return direct(canvas,box,scale,signal);
      const viewport=page.getViewport({scale:group.scale});
      const atlasDimensions=dims(viewport,group.box,1);
      const pixels=atlasDimensions.width*atlasDimensions.height;
      if(!group.canvas && used+pixels>pixelBudget) {
        group.failed=true;record('sharedAtlasBudgetFallback');
        return direct(canvas,box,scale,signal);
      }
      try {
        if(!group.canvas) {
          group.canvas=createCanvas();group.pixels=pixels;used+=pixels;
          // The extra edge pixel covers a final fractional crop without
          // clipping. Individual crop dimensions remain those of direct OCR.
          await direct(group.canvas,group.box,group.scale,signal,1);
          record('sharedAtlasRender');
        }
        signal?.throwIfAborted();
        await measure('atlasCrop',()=>{
          const size=dims(page.getViewport({scale}),box);
          const offsetX=(box.x-group.box.x)*viewport.width,offsetY=(box.y-group.box.y)*viewport.height;
          Object.assign(canvas,size);
          const context=canvas.getContext('2d');
          if(!context)throw new Error('Crop canvas could not be allocated.');
          // Do not resize or downsample the field; preserve its normal pixel scale.
          context.drawImage(group.canvas,offsetX,offsetY,size.width,size.height,0,0,size.width,size.height);
        });
        record('sharedAtlasCrop');
      } catch(error) {
        dispose(group);group.failed=true;
        signal?.throwIfAborted();
        record('sharedAtlasFallback');
        // An unusable atlas is not a failed OCR field. Try the original crop.
        await direct(canvas,box,scale,signal);
      }
    },
  };
}
