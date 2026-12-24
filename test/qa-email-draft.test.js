import test from 'node:test';
import assert from 'node:assert/strict';
import {makeQaEmailDraft,qaMailto} from '../src/qa-email-draft.js';
test('mailto uses a literal @ and separately encoded subject and body',()=>{
 const link=qaMailto({to:'test+review@example.com',subject:'QA · A & B',body:'Review\nNext'});
 assert.equal(link.split('?')[0],'mailto:test%2Breview@example.com');
 assert.equal(new URL(link).searchParams.get('subject'),'QA · A & B');
 assert.equal(new URL(link).searchParams.get('body'),'Review\r\nNext');
});
test('MIME draft has explicit unsent status, subject, recipient and exact HTML attachment',async()=>{
 const html='<html>QA – '+ 'x'.repeat(100000)+'</html>';
 const blob=makeQaEmailDraft({to:'test@example.com',subject:'QA · A & B',body:'Review',filename:'QA report.html',html});
 const raw=await blob.text();
 assert.match(raw,/^X-Unsent: 1\r\nTo: test@example.com\r\nSubject: =\?UTF-8\?B\?/);
 const attachment=raw.split('Content-Disposition: attachment;')[1].split('Content-Transfer-Encoding: base64\r\n\r\n')[1].split('\r\n\r\n--dcw-')[0];
 assert.equal(Buffer.from(attachment,'base64').toString('utf8'),html);
 assert.throws(()=>makeQaEmailDraft({to:'bad address',html:'x'}),/email address/);
});
