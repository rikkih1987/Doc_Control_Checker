import test from 'node:test';
import assert from 'node:assert/strict';
import { numberSegmentIssue, parseNumberSegments, numberRulePreview } from '../src/number-format.js';
const allowed=value=>({kind:'allowed',value});
const mask=value=>({kind:'mask',value});
const ranges=(ranges,exclude='',minDigits=2,maxDigits=2)=>({kind:'ranges',minDigits,maxDigits,ranges,exclude});
const joined=(...parts)=>({kind:'composite',parts});
const part=(rule,optional=false)=>({rule,optional});
const alternatives=(...rules)=>({kind:'alternatives',rules});
const seg=(name,rule,conditions=[])=>({name,separator:'-',rule,conditions});
const all=(when,rule)=>({mode:'all',when,rule});
const any=(when,rule)=>({mode:'any',when,rule});
const clause=(source,values)=>({source,values});
const run=(segments,text)=>numberSegmentIssue(text,parseNumberSegments(segments));

test('variable width, inclusive disjoint ranges and explicit exclusions preserve leading zeros',()=>{
 const segments=[seg('Sheet ID',ranges('01-09, 11-54, 100-999','20, 30, 40, 50, 52-54',2,3))];
 for(const value of ['01','09','11','21','051','100','999'])assert.equal(run(segments,value),'',value);
 for(const value of ['1','00','10','20','30','40','50','52','54','55','99','1000','ABC'])assert.match(run(segments,value),/must match/,value);
 assert.throws(()=>parseNumberSegments([seg('Sheet ID',ranges('99-1'))]),/end must not/);
 assert.throws(()=>parseNumberSegments([seg('Sheet ID',ranges('00-999'))]),/fit/);
 assert.throws(()=>parseNumberSegments([seg('Sheet ID',ranges('00-09, '))]),/each number/);
});
test('joined parts can include optional floors, leading zeros and numeric extension with no separator',()=>{
 const segments=[seg('Building',allowed('VAA01,VAA02')),seg('Sheet ID',joined(part(allowed('1,2,3,4,5,R1,M2,B1'),true),part(ranges('0-999','',2,3)))),seg('Sector',allowed('A,0,1,R'))];
 for(const value of ['VAA01-01-0','VAA01-101-1','VAA02-R101-A','VAA02-M2123-0','VAA01-5123-0'])assert.equal(run(segments,value),'',value);
 for(const value of ['VAA01-R901-0','VAA01-R1-0','VAA01-R1-01-A','VAA01-6123-0','VAA01-101-X'])assert.ok(run(segments,value),value);
 assert.throws(()=>parseNumberSegments([seg('ID',joined(part(mask('##'),true)))]),/at least one required/);
});
test('multi-condition AND/OR changes range and category on different segments',()=>{
 const segments=[
   seg('Building',allowed('VAA01,VAA02')),
   seg('Discipline',allowed('A,E,T')),
   seg('Category',allowed('D,P,L'),[all([clause(1,'E'),clause(0,'VAA01')],allowed('D,P'))]),
   seg('Sheet ID',alternatives(mask('##'),mask('@##')),[all([clause(1,'E'),clause(2,'D')],ranges('11-54, 70-99','20,30,40,50')),any([clause(1,'T'),clause(2,'L')],ranges('70-99'))]),
   seg('Sector',allowed('0,1'),[all([clause(1,'E'),clause(2,'D')],allowed('R'))])
 ];
 for(const value of ['VAA01-E-D-11-R','VAA01-E-D-70-R','VAA02-E-P-A01-0','VAA01-T-D-71-0','VAA02-A-L-99-1','VAA02-A-D-09-0'])assert.equal(run(segments,value),'',value);
 assert.match(run(segments,'VAA01-E-D-20-R'),/Sheet ID.*except.*Discipline.*E.*AND.*Category.*D/);
 assert.match(run(segments,'VAA01-E-D-11-0'),/Sector/);
 assert.match(run(segments,'VAA01-E-L-75-0'),/Category/);
 assert.match(run(segments,'VAA02-T-P-01-0'),/Sheet ID.*OR/);
 const parsed=parseNumberSegments(segments);
 assert.deepEqual(parseNumberSegments(JSON.parse(JSON.stringify(parsed))),parsed);
 assert.match(numberRulePreview(parsed[3].rule),/OR/);
});
test('different overlapping conditional rules are reported rather than silently selected',()=>{
 const segments=[seg('D',allowed('E,A')),seg('C',allowed('D,P')),seg('N',mask('##'),[
   all([clause(0,'E'),clause(1,'D')],ranges('11-54')),any([clause(0,'E'),clause(1,'P')],ranges('70-99'))])];
 assert.match(run(segments,'E-D-12'),/conflicting conditional rules/);
 assert.equal(run(segments,'A-P-72'),'');
 assert.throws(()=>parseNumberSegments([seg('D',allowed('E'),[all([clause(0,'E')],mask('##'))])]),/earlier segment/);
});
test('legacy single-source conditions keep their serialized structure and exact validation',()=>{
 const segments=[seg('D',allowed('A,S')),seg('N',mask('####'),[
   {source:0,values:'S',rule:{kind:'range',digits:4,min:2000,max:3000}}])];
 const result=parseNumberSegments(segments);
 assert.deepEqual(result[1].conditions,segments[1].conditions);
 assert.equal(numberSegmentIssue('S-2000',result),'');
 assert.match(numberSegmentIssue('S-1500',result),/between 2000 and 3000 when D is “S”/);
 assert.equal(numberSegmentIssue('A-1500',result),'');
});
