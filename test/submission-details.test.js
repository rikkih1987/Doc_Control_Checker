import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSubmissionDetails, parseSubmissionDetails,submissionLabel } from '../src/submission-details.js';
import { parseSession } from '../src/register-files.js';
test('submission details preserve identity while editing, new submission receives new identity',()=>{
 const a=buildSubmissionDetails({reference:'QA-02',milestone:'Stage 4',package:'Mechanical',purpose:'For Construction'});
 const b=buildSubmissionDetails({...a,package:'Electrical'},a);
 assert.equal(a.id,b.id);assert.equal(a.startedAt,b.startedAt);
 assert.notEqual(buildSubmissionDetails({reference:a.reference,milestone:a.milestone,package:a.package,purpose:a.purpose}).id,a.id);
 assert.deepEqual(parseSubmissionDetails(JSON.parse(JSON.stringify(b))),b);
 assert.match(submissionLabel(a),/QA-02 · Stage 4 · Mechanical · For Construction/);
 assert.throws(()=>buildSubmissionDetails({reference:'',milestone:'Stage 4',purpose:'Coordination'}),/submission reference/);
 assert.equal(parseSubmissionDetails(undefined),null);
 const backup={type:'hdr-doc-control-session',version:1,inputs:[],rows:[],templates:[],rules:{},submissionDetails:a};
 assert.deepEqual(parseSession(backup).submissionDetails,a);
 assert.equal(parseSession({...backup,submissionDetails:undefined}).submissionDetails,null);
});
