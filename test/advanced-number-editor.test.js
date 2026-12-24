import test from 'node:test';
import assert from 'node:assert/strict';
import {editNumberSegments} from '../src/number-format-editor.js';
import {parseNumberSegments,numberSegmentIssue} from '../src/number-format.js';

class Element {
  constructor(tag,text=''){this.tagName=tag;this.textContent=text;this.children=[];this.attributes={};this.events={};this.classList={add(){}};}
  append(...children){for(const child of children){child.parent=this;this.children.push(child);}}
  replaceChildren(...children){this.children=[];this.append(...children);}
  get lastChild(){return this.children.at(-1);}
  add(option){this.append(option);}
  setAttribute(key,value){this.attributes[key]=value;}
  addEventListener(type,fn){(this.events[type]??=[]).push(fn);}
  emit(type){for(const fn of this.events[type]??[])fn();this.parent?.emit(type);}
  focus(){}
  querySelector(){return {focus(){}};}
}
function all(root,predicate){return [ ...(predicate(root)?[root]:[]),...root.children.flatMap(child=>all(child,predicate))];}
function buttons(root,name){return all(root,node=>node.tagName==='button'&&node.textContent===name);}
function select(root,name,index=0){return all(root,node=>node.tagName==='select'&&node.attributes['aria-label']===name)[index];}
function input(root,name,index=0){return all(root,node=>node.tagName==='label'&&node.textContent===name)[index].children.find(node=>node.tagName==='input');}
function set(node,value,type){node.value=value;node.emit(type);}
test('numbering editor creates compound rules, toggles AND/OR, and saves the operative configuration',()=>{
  const priorDocument=globalThis.document,priorOption=globalThis.Option;
  globalThis.document={createElement:tag=>new Element(tag),createTextNode:text=>new Element('text',text)};
  globalThis.Option=class extends Element{constructor(text,value){super('option',text);this.value=value;}};
  try {
    const root=new Element('div'),add=new Element('button');
    const allowed=value=>({kind:'allowed',value});
    const segments=[
      {name:'Discipline',rule:allowed('E,A,T'),conditions:[]},
      {name:'Category',separator:'-',rule:allowed('D,P'),conditions:[]},
      {name:'Sheet ID',separator:'-',rule:{kind:'mask',value:'##'},conditions:[]}
    ];
    let changed=0;
    editNumberSegments(root,add,segments,()=>changed++);
    const sheet=()=>root.children[2];
    buttons(sheet(),'Add conditional rule')[0].emit('click');
    buttons(sheet(),'Add condition')[0].emit('click');
    set(select(sheet(),'Earlier segment',0),'0','change');
    set(select(sheet(),'Earlier segment',1),'1','change');
    set(input(sheet(),'Is one of these codes',0),'E','input');
    set(input(sheet(),'Is one of these codes',1),'D','input');
    set(select(sheet(),'Rule',1),'ranges','change');
    set(input(sheet(),'Allowed numbers or ranges'),'11-54,70-99','input');
    set(input(sheet(),'Excluded numbers or ranges (optional)'),'20,30,40,50','input');
    const evaluate=number=>numberSegmentIssue(number,parseNumberSegments(segments));
    assert.equal(evaluate('E-D-12'),'');
    assert.match(evaluate('E-D-20'),/except/);
    assert.equal(evaluate('E-P-20'),'');
    set(select(sheet(),'Apply when'),'any','change');
    assert.match(evaluate('E-P-20'),/except/);
    set(select(sheet(),'Rule'),'composite','change');
    set(input(sheet(),'Codes, separated by commas'),'1,2,R','input');
    assert.equal(evaluate('A-P-R01'),'');
    assert.equal(evaluate('A-P-01'),'');
    assert.match(evaluate('A-P-X01'),/joined parts/);
    const restored=parseNumberSegments(JSON.parse(JSON.stringify(segments)));
    assert.equal(restored[2].rule.parts[0].optional,true);
    assert.equal(restored[2].conditions[0].mode,'any');
    assert.ok(changed>=12);
  } finally {
    globalThis.document=priorDocument;
    globalThis.Option=priorOption;
  }
});
