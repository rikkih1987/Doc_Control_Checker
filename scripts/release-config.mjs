export const CENTRAL_ROOT = String.raw`\\omesrv3\ASMECServiceCenter\BIMdev\DC Wizard`;
export const RELEASE_MANIFEST = 'DC_Wizard.release.json';
export const RELEASE_SCHEMA = 1;
export function parseVersion(version) {
  if (!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version ?? '')) throw new Error('Invalid release version');
  const parts = version.split('.').map(Number);
  if (!parts.every(Number.isSafeInteger)) throw new Error('Invalid release version');
  return parts;
}
export function nextVersion(version='0.0.1') {
  const parts = parseVersion(version); parts[2]++;
  if (!Number.isSafeInteger(parts[2])) throw new Error('Release counter overflow');
  return parts.join('.');
}
export function validateManifest(value) {
  if (!value || value.schema!==1) throw new Error('Invalid release manifest');
  parseVersion(value.version);
  for(const [key,name] of [['html','DC_Wizard.html'],['guide','DC Wizard - Illustrated workflow guide.pdf']]){
    const file=value[key];
    if(!file || file.path!==`Releases/${value.version}/${name}` || !/^[a-f0-9]{64}$/.test(file.sha256)) throw new Error('Invalid release artifact: '+key);
  }
  if (!value.publishedUtc || !Number.isFinite(Date.parse(value.publishedUtc))) throw new Error('Invalid publication timestamp');
  return value;
}
