import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSubmissionDetails, parseSubmissionDetails,submissionLabel } from '../src/submission-details.js';
import { parseSession } from '../src/register-files.js';
test('submission details preserve identity while editing, new submission receives new identity',()=>{
 const a=buildSubmissionDetails({reference:'Stage 4 · QA-02',package:'Mechanical',purpose:'For Construction'});
 const b=buildSubmissionDetails({...a,package:'Electrical'},a);
 assert.equal(a.id,b.id);assert.equal(a.startedAt,b.startedAt);
 assert.notEqual(buildSubmissionDetails({reference:a.reference,milestone:a.milestone,package:a.package,purpose:a.purpose}).id,a.id);
 assert.deepEqual(parseSubmissionDetails(JSON.parse(JSON.stringify(b))),b);
 assert.match(submissionLabel(a),/Stage 4 · QA-02 · Mechanical · For Construction/);
 assert.throws(()=>buildSubmissionDetails({reference:'',milestone:'Stage 4',purpose:'Coordination'}),/submission ref/);
 assert.equal(parseSubmissionDetails(undefined),null);
 const backup={type:'hdr-doc-control-session',version:1,inputs:[],rows:[],templates:[],rules:{},submissionDetails:a};
 assert.deepEqual(parseSession(backup).submissionDetails,a);
 assert.equal(parseSession({...backup,submissionDetails:undefined}).submissionDetails,null);
});

test('only a combined milestone reference is required; legacy distinct labels remain intact',()=>{
 const a=buildSubmissionDetails({reference:'Stage 3'});
 assert.equal(a.reference,'Stage 3');assert.equal(a.milestone,'Stage 3');
 assert.equal(a.package,'');assert.equal(a.purpose,'');
 assert.equal(submissionLabel(a),'Stage 3');
 assert.deepEqual(parseSubmissionDetails(a),a);
 const legacy=parseSubmissionDetails({...a,reference:'QA 01',milestone:'Stage 2',purpose:'Coordination'});
 assert.equal(submissionLabel(legacy),'QA 01 · Stage 2 · Coordination');
 assert.equal(buildSubmissionDetails({reference:'QA 01'},legacy).milestone,'Stage 2');
 assert.equal(buildSubmissionDetails({reference:'Stage 4'},legacy).milestone,'Stage 4');
 assert.throws(()=>buildSubmissionDetails({reference:'   '}),/submission ref/);
});
