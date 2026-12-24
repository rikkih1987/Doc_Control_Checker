// Build an unsent, local MIME message. No configured mail client or service is
// contacted; Outlook-compatible clients can open it as an editable draft.
const encoder=new TextEncoder();
const cleanHeader=value=>String(value??'').replace(/[\r\n\x00-\x1f\x7f]/g,' ').trim();
function base64(bytes){
  const pieces=[];
  // 57*1024 is a multiple of 3 and produces complete 76-character lines.
  for(let i=0;i<bytes.length;i+=57*1024){
    const chunk=bytes.subarray(i,i+57*1024);
    pieces.push(btoa(String.fromCharCode(...chunk)).match(/.{1,76}/g)?.join('\r\n')??'');
  }
  return pieces.join('\r\n');
}
function encodedSubject(text){
  const segments=[];let part='';
  for(const letter of cleanHeader(text)){
    if(encoder.encode(part+letter).length>42){segments.push(part);part='';}
    part+=letter;
  }
  if(part)segments.push(part);
  return segments.map(value=>'=?UTF-8?B?'+btoa(String.fromCharCode(...encoder.encode(value)))+'?=').join('\r\n ');
}
export function qaMailto({to,subject,body}){
  const address=cleanHeader(to).split('@').map(encodeURIComponent).join('@');
  return 'mailto:'+address+'?subject='+encodeURIComponent(cleanHeader(subject))+'&body='+encodeURIComponent(String(body??'').replace(/\r?\n/g,'\r\n'));
}
export function makeQaEmailDraft({to,subject,body,filename,html}){
  const recipient=cleanHeader(to);
  if(recipient && !/^[^\s<>@,:;]+@[^\s<>@,:;]+$/.test(recipient))throw new Error('Enter one email address.');
  const name=cleanHeader(filename).replace(/[\\/"]/g,'_')||'drawing-qa-report.html';
  const fallback=name.replace(/[^\x20-\x7e]/g,'_');
  const utf8=encodeURIComponent(name).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16));
  const boundary='dcw-'+crypto.randomUUID();
  const lines=[
    'X-Unsent: 1',...(recipient?['To: '+recipient]:[]),'Subject: '+encodedSubject(subject),
    'MIME-Version: 1.0','Content-Type: multipart/mixed; boundary="'+boundary+'"','',
    '--'+boundary,'Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64','',
    base64(encoder.encode(String(body??'').replace(/\r?\n/g,'\r\n'))),'',
    '--'+boundary,'Content-Type: text/html; charset=UTF-8; name="'+fallback+'"',
    'Content-Disposition: attachment; filename="'+fallback+'";',
    " filename*=UTF-8''"+utf8,'Content-Transfer-Encoding: base64','',
    base64(encoder.encode(html)),'','--'+boundary+'--',''
  ];
  return new Blob([lines.join('\r\n')],{type:'message/rfc822'});
}
