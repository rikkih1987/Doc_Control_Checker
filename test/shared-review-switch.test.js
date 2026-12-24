import assert from 'node:assert/strict';
import test from 'node:test';
import { createSharedReviewControls } from '../src/shared-review-controls.js';

class Element extends EventTarget {
  constructor(tag, doc) {
    super();
    this.tag = tag; this.doc = doc; this.children = []; this.dataset = {}; this.style = {};
  }
  setAttribute() {}
  append(...children) {
    for (const child of children) {
      if (child instanceof Element && child.parent) child.parent.children = child.parent.children.filter(x=>x!==child);
      if (child instanceof Element) child.parent=this;
      this.children.push(child);
    }
  }
  replaceChildren(...children) { this.children = []; this.append(...children); }
  querySelectorAll(selector) {
    const matches = child => selector.startsWith('.') ? (child.className??'').split(' ').includes(selector.slice(1)) : child.tag===selector;
    return this.children.flatMap(child => child instanceof Element ? [...(matches(child)?[child]:[]), ...child.querySelectorAll(selector)] : []);
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0]??null; }
  before(node) { if(!this.parent)return; node.parent=this.parent; this.parent.children.splice(this.parent.children.indexOf(this),0,node); }
  remove() { this.doc.body.children = this.doc.body.children.filter(node => node !== this); }
  focus() {}
  showModal() { this.open = true; }
  close(value) { this.open = false; this.returnValue = value; this.dispatchEvent(new Event('close')); }
}

const pack = {
  type:'dcw-shared-review-pack', format:1, id:'test-pack', version:1,
  createdAt:'2026-12-03T20:00:00Z', reviewers:['Alex'], lead:'Rikki', assignments:{},
  snapshot:{type:'hdr-doc-control-session',version:1,templates:[],
    inputs:[{key:'drawing',name:'S-101.pdf',pages:1,hash:'a'.repeat(64)}],
    rows:[{inputKey:'drawing',number:1}]},
};

function fixture() {
  const doc = { createElement: tag => new Element(tag, doc) };
  doc.body = doc.createElement('body');
  const folder = {
    async *entries() {
      yield ['DCW-pack-test-pack.json', {kind:'file',
        async getFile() { return {text: async () => JSON.stringify(pack)}; }}];
    },
    async getDirectoryHandle() { return {async *entries() {}}; },
  };
  let saved = false, restored = 0, saves = 0;
  globalThis.document = doc;
  globalThis.Option = class { constructor(text,value) { this.text=text; this.value=value; } };
  globalThis.showDirectoryPicker = async () => folder;
  globalThis.confirm = () => true;
  const controller = createSharedReviewControls({
    mount:doc.createElement('main'), getRows:() => [], hasLocalWorkspace:() => true,
    saveLocalWorkspace:async () => { saves++; return saved; },
    restoreSnapshot:async () => { restored++; return true; },
  });
  const tick = () => new Promise(resolve => setImmediate(resolve));
  const controls = () => doc.body.children[0].children.at(-1).children;
  const click = (name) => controls().find(item=>item.textContent===name).dispatchEvent(new Event('click'));
  return {controller, tick, click, doc, report:() => ({restored,saves}), allowSave:() => {saved = true;}};
}

test('switch protects inputs-only workspace and does not restore until a successful save', async () => {
  const f = fixture();
  const switching = f.controller.open();
  await f.tick();
  assert.deepEqual(f.report(), {restored:0,saves:0});
  f.click('Save and switch');
  await f.tick();
  assert.equal(f.doc.body.children[0].open, true);
  assert.deepEqual(f.report(), {restored:0,saves:1});
  f.allowSave();
  f.click('Save and switch');
  assert.equal(await switching, true);
  assert.deepEqual(f.report(), {restored:1,saves:2});
  f.controller.leave();
});

test('cancel leaves the local workspace unchanged; discard must be chosen explicitly', async () => {
  const f = fixture();
  const cancel = f.controller.open();
  await f.tick();
  f.click('Cancel');
  assert.equal(await cancel, false);
  assert.deepEqual(f.report(), {restored:0,saves:0});
  const discard = f.controller.open();
  await f.tick();
  f.click('Switch without saving');
  assert.equal(await discard, true);
  assert.deepEqual(f.report(), {restored:1,saves:0});
  f.controller.leave();
});
