// PDFs belong to the project layout, not the extraction template. Keeping
// attachments separate avoids copying base64 bytes into every extracted row.
export function layoutSetupMap(entries, layouts) {
  const valid=new Set(layouts.map(layout=>layout.name));
  const result=new Map();
  for(const entry of Array.isArray(entries)?entries:[]) {
    if(!valid.has(entry?.layout) || result.has(entry.layout)) continue;
    if(entry.drawing || entry.example) result.set(entry.layout,{drawing:entry.drawing,example:entry.example});
  }
  return result;
}

export function layoutSetupEntries(map, layouts) {
  return layouts.flatMap(({name})=>{
    const value=map.get(name);
    return value?.drawing || value?.example ? [{layout:name,...value}] : [];
  });
}

export function updateLayoutSetup(map, previousName, name, drawing, { remove = false } = {}) {
  const previous=map.get(previousName);
  if(previousName!==name)map.delete(previousName);
  if(drawing)map.set(name,{drawing});
  else if(!remove && (previous?.example||previous?.drawing))map.set(name,previous);
  else map.delete(name);
}
