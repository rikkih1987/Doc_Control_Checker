import test from 'node:test';
import assert from 'node:assert/strict';
import {advancedFieldKinds,parseAdvancedFieldCheck,advancedFieldDependencies,advancedFieldAllFields,
  buildAdvancedFieldContext,evaluateAdvancedFieldCheck} from '../src/advanced-field-checks.js';

const isField=field=>['number','title','revision','status','custom:discipline','custom:category'].includes(field);
const check=(field,kind,advanced)=>({field,kind,...parseAdvancedFieldCheck({field,kind,advanced},isField)});
const read=(row,key)=>row[key];
const when=(mode,conditions)=>({mode,conditions});
const condition=(field,values,operator='in')=>({field,operator,values});
const assertRule=(rule,row)=>evaluateAdvancedFieldCheck(rule,row,read,null);
const standard=check('revision','conditionalField',{when:when('all',[condition('status',['S3']),condition('custom:discipline',['E'])]),
  then:{operator:'mask',values:['P##']}});
test('conditions support multiple fields and All/Any, including short-circuiting unknown fields',()=>{
  assert.deepEqual(advancedFieldDependencies(standard),['revision','status','custom:discipline']);
  assert.equal(assertRule(standard,{revision:'P01',status:'s3','custom:discipline':'e'}),null);
  assert.match(assertRule(standard,{revision:'C01',status:'S3','custom:discipline':'E'}).issue,/format/);
  assert.equal(assertRule(standard,{status:'S1'}).notApplicable,true);
  assert.equal(assertRule(standard,{revision:'P01',status:'S3','custom:discipline':{pending:true}}).pending,true);
  assert.equal(assertRule(standard,{revision:'P01',status:'S3'}).notEvaluated,true);
  const any=check('revision','conditionalField',{when:when('any',[condition('status',['S3']),condition('custom:discipline',['E'])]),
    then:{operator:'in',values:['P01','P02']}});
  assert.equal(assertRule(any,{revision:'P01',status:'S3'}),null);
  assert.match(assertRule(any,{revision:'P03',status:'S3'}).issue,/conditional list/);
  assert.equal(assertRule(any,{revision:'P03',status:'S1','custom:discipline':'M'}).notApplicable,true);
});
test('blank and missing related fields do not silently pass; mapped values compare case-insensitively',()=>{
  const title=check('title','notContainsField',{then:{field:'number'}});
  assert.deepEqual(advancedFieldDependencies(title),['title','number']);
  assert.equal(assertRule(title,{title:'General Arrangement',number:'A-100'}),null);
  assert.match(assertRule(title,{title:'A-100 General Arrangement',number:'a-100'}).issue,/contains the reference/);
  assert.equal(assertRule(title,{title:'General Arrangement',number:''}).notEvaluated,true);
  assert.equal(assertRule(title,{title:'General Arrangement'}).notEvaluated,true);
  assert.equal(assertRule(title,{title:'General Arrangement',number:{value:'A-100',reason:'Conflicting readings'}}).notEvaluated,true);
  assert.throws(()=>check('number','notContainsField',{then:{field:'number'}}),/different field/);
  const equality=check('revision','conditionalField',{when:when('all',[condition('status',['S3'])]),then:{operator:'equalsField',field:'number'}});
  assert.equal(assertRule(equality,{status:'S3',revision:'P01',number:'P01'}),null);
  assert.match(assertRule(equality,{status:'S3',revision:'P01',number:'P02'}).issue,/differs/);
});
test('conditional numeric ranges retain required digit count and validate rules',()=>{
  const numeric=check('number','conditionalField',{when:when('all',[condition('status',['S3'])]),then:{operator:'range',min:1,max:99,digits:2}});
  assert.equal(assertRule(numeric,{status:'S3',number:'01'}),null);
  for(const number of ['1','00','100','A1',''])assert.ok(assertRule(numeric,{status:'S3',number}).blocking,number);
  assert.throws(()=>check('number','conditionalField',{when:when('all',[condition('status',['S3'])]),then:{operator:'range',min:1,max:100,digits:2}}),/must fit/);
  assert.throws(()=>check('number','conditionalField',{when:when('all',[]),then:{operator:'required'}}),/Add/);
});
const link=check('number','linkedDrawing',{when:when('all',[condition('custom:category',['EPMS'])]),
  targetField:'number',targetWhen:when('all',[condition('custom:category',['ONE LINE']),condition('custom:discipline',['E'])]),
  match:{mode:'segments',delimiter:'-',source:[1,4,5],target:[1,4,5]}});
const source={number:'BLD01-P-D-101-0','custom:category':'EPMS','custom:discipline':'P'};
const target={number:'BLD01-E-S-101-0','custom:category':'ONE LINE','custom:discipline':'E'};
const evalLink=(rows,row=source,options={})=>evaluateAdvancedFieldCheck(link,row,read,buildAdvancedFieldContext(link,rows,read,options));
test('association uses selected segments, independent target filters, unique match',()=>{
  assert.equal(evalLink([source,target]),null);
  assert.equal(evalLink([source,target],target).notApplicable,true);
  assert.match(evalLink([source]).issue,/No associated/);
  assert.match(evalLink([source,target,{...target,number:'BLD01-E-W-101-0'}]).issue,/Multiple associated/);
  assert.match(evalLink([source,{...target,number:'BLD01-E-S-102-0'}]).issue,/No associated/);
  assert.match(evalLink([source,{...target,'custom:discipline':'M'}]).issue,/No associated/);
  assert.deepEqual(advancedFieldAllFields(link),['number','custom:category','custom:discipline']);
});
test('association refuses to infer from missing candidate fields or incomplete scope',()=>{
  assert.equal(evalLink([source,target],source,{fullScope:false}).notEvaluated,true);
  assert.equal(evalLink([source,{...target,number:{pending:true}}]).pending,true);
  assert.equal(evalLink([source,{...target,number:{reason:'OCR conflict'}}]).notEvaluated,true);
  assert.equal(evalLink([source,target,{...target,'custom:category':undefined}]).notEvaluated,true);
  assert.throws(()=>check('number','linkedDrawing',{targetField:'number',match:{mode:'segments',delimiter:'-',source:[1,2],target:[1]}}),/same number/);
});
test('whole-value association excludes the source itself and detects duplicates',()=>{
  const rule=check('number','linkedDrawing',{targetField:'number',match:{mode:'whole'}});
  const row={number:'A-101'};
  const evaluate=rows=>evaluateAdvancedFieldCheck(rule,row,read,buildAdvancedFieldContext(rule,rows,read));
  assert.match(evaluate([row]).issue,/No associated/);
  assert.equal(evaluate([row,{number:'A-101'}]),null);
  assert.match(evaluate([row,{number:'A-101'},{number:'A-101'}]).issue,/Multiple/);
});
