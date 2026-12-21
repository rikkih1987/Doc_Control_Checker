import test from 'node:test';
import assert from 'node:assert/strict';
import {selectDrawingProgress} from '../src/drawing-progress-dialog.js';

const base = {loaded:'done', extraction:'done', checked:'done', result:'Passed'};
const done = (id, spec) => ({...base,id,name:`A-${id}.pdf`,page:1,...spec});

test('includes processing errors and blocking QA failures but not ordinary review warnings', () => {
  const items = [
    done(1,{checked:'done',result:'Needs review'}),
    done(2,{extraction:'active',checked:'waiting',result:'Not checked'}),
    done(3,{extraction:'failed',checked:'notRun',result:'Not checked'}),
    done(4,{loaded:'skipped',extraction:'notRun',checked:'notRun',result:'Not checked'}),
    done(5,{checked:'notRun',result:'No project checks'}),
    done(6,{loaded:'failed',extraction:'waiting',checked:'waiting',result:'Not checked'}),
    done(7,{kind:'error',result:'Failed QA'}),
    done(8,{kind:'excluded',result:'Excluded'}),
  ];
  assert.deepEqual(selectDrawingProgress(items).counts,{all:8,processing:1,failed:5});
  assert.deepEqual(selectDrawingProgress(items,{filter:'failed'}).entries.map(item => item.id),[3,4,6,7,8]);
  assert.deepEqual(selectDrawingProgress(items,{filter:'processing'}).entries.map(item => item.id),[2]);
  assert.deepEqual(selectDrawingProgress(items,{query:'needs REVIEW a-1'}).entries.map(item => item.id),[1]);
});

test('finds values across filename, page and reason, and clamps a shrinking scope', () => {
  const items = Array.from({length: 121}, (_, i) => done(i));
  items[120] = done(120,{page:7, checked:'failed',reason:'Could not read revision'});
  assert.equal(selectDrawingProgress(items,{page:0}).entries.length,50);
  assert.equal(selectDrawingProgress(items,{page:1}).entries.length,50);
  assert.equal(selectDrawingProgress(items,{page:2}).entries.length,21);
  const found = selectDrawingProgress(items,{query:'PAGE 7 REVISION',page:2});
  assert.equal(found.total,1);
  assert.equal(found.page,0);
  assert.equal(found.entries[0].id,120);
  assert.equal(selectDrawingProgress([], {page:2}).page,0);
});

test('refresh keeps the active filter, expanded row and latest review callback', async () => {
  const {renderDrawingProgressDialog} = await import('../src/drawing-progress-dialog.js');
  class Element {
    children = [];
    dataset = {};
    listeners = {};
    constructor(tag, doc) { this.tag = tag; this.ownerDocument = doc; }
    setAttribute() {}
    addEventListener(name, callback) { this.listeners[name] = callback; }
    append(...nodes) { for (const n of nodes) this.insertBefore(n, null); }
    replaceChildren(...nodes) { this.children = []; this.append(...nodes); }
    insertBefore(n, next) {
      n.remove();
      const index = next ? this.children.indexOf(next) : this.children.length;
      this.children.splice(index, 0, n); n.parent = this;
    }
    remove() {
      if (!this.parent) return;
      this.parent.children.splice(this.parent.children.indexOf(this), 1); this.parent = null;
    }
    insert(tag) { const node = this.ownerDocument.createElement(tag); this.append(node); return node; }
    createTHead() { return this.insert('thead'); }
    createTBody() { return this.insert('tbody'); }
    insertRow() { return this.insert('tr'); }
    insertCell() { return this.insert('td'); }
    close() { this.open = false; }
  }
  const doc = {createElement:tag => new Element(tag, doc)};
  const dialog = doc.createElement('dialog');
  const find = (node, tag) => node.tag === tag ? node : node.children.map(child => find(child,tag)).find(Boolean);
  let clicked;
  const original = done(15,{kind:'error',reason:'Original issue',row:{revision:1}});
  const next = {...original,reason:'Changed issue',row:{revision:2}};
  const regular = done(16,{});
  renderDrawingProgressDialog(dialog,{items:[original,regular],initialFilter:'failed',onReview:item => { clicked = item; }});
  dialog.open = true;
  const body = find(dialog,'tbody');
  const details = find(body,'details');
  details.open = true;
  renderDrawingProgressDialog(dialog,{items:[next,regular],initialFilter:'all',onReview:item => { clicked = item; }});
  assert.equal(body.children.length, 1);
  assert.equal(find(body,'details'),details);
  assert.equal(details.open,true);
  assert.equal(details.children[1].textContent,'Changed issue');
  assert.equal(body.children[0].children[4].dataset.result,'error');
  details.children[2].listeners.click();
  assert.equal(clicked,next);
  dialog.close();
  renderDrawingProgressDialog(dialog,{items:[next,regular],initialFilter:'all'});
  assert.equal(body.children.length,2);
  assert.equal(find(body,'details').open,false);
});
