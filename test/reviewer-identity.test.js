import test from 'node:test';
import assert from 'node:assert/strict';
import {createReviewerIdentity} from '../src/reviewer-identity.js';
import {saveDecision,decisionFor} from '../src/review-decisions.js';
test('reviewer selection is a session identity, not a portable project setting',()=>{
 const i=createReviewerIdentity();const roster={members:[{id:'a',name:'Alice'},{id:'b',name:'Bob'}]};
 assert.equal(i.name(roster),'');assert.equal(i.declare('Other',roster),false);
 assert.equal(i.select('a',roster),true);assert.equal(i.name(roster),'Alice');
 const row={input:{name:'A.pdf'},values:{number:{value:'A'}},decisions:{}};
 const issue={field:'number',text:'Missing',blocking:false};
 saveDecision(row,issue,'approve','Verified',i.name(roster));
 i.select('b',roster);assert.equal(decisionFor(row,issue).actor,'Alice');
 assert.equal(i.name({members:[{id:'a',name:'Alice'}]}),'');
 i.reset();assert.equal(i.name(roster),'');
 assert.equal(i.declare('Solo reviewer',{members:[]}),true);
 assert.equal(i.name({members:[]}),'Solo reviewer');
 assert.equal(i.name(roster),'');
});
