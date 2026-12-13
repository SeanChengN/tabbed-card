import test, {after} from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
const window=new Window();
for(const name of ['window','document','HTMLElement','customElements','Document','ShadowRoot','CSSStyleSheet','Event','CustomEvent','MutationObserver','Node','Element','DOMRect']) {
  globalThis[name]=name==='window'?window:window[name];
}
globalThis.requestAnimationFrame=window.requestAnimationFrame.bind(window);
globalThis.cancelAnimationFrame=window.cancelAnimationFrame.bind(window);
class Child extends HTMLElement {
  values=[];
  set hass(value){assert.ok(value?.states);this.values.push(value);}
  getCardSize(){return 2;}
  static async getConfigElement(){return document.createElement('div');}
}
customElements.define('test-lazy-child',Child);
const make=config=>Object.assign(document.createElement('test-lazy-child'),{config});
let calls=[],factory=make,helperDelay;
window.loadCardHelpers=async()=>{
  if(helperDelay)await helperDelay;
  return {createCardElement:config=>{calls.push(config);return factory(config);}};
};
await import('../dist/tabbed-card.js');
after(()=>window.happyDOM.abort());
const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
async function flush(card){for(let i=0;i<5;i++){await tick();await card.updateComplete;}}
const config=()=>({type:'custom:tabbed-card',options:{lazyLoad:true},tabs:['First','Second','Third'].map(content=>({
  attributes:{label:content},card:{type:'markdown',content},
}))});
const visible=card=>card.shadowRoot.querySelector('article').firstElementChild;
function select(card,index){card.shadowRoot.querySelector('mwc-tab-bar').dispatchEvent(new CustomEvent('MDCTabBar:activated',{detail:{index}}));}
function mount(value=config(),preview=false){
  const card=document.createElement('tabbed-card');card.hass={states:{}};card.preview=preview;
  card.setConfig(value);document.body.append(card);return card;
}

test('lazy mode creates only the default selected tab while metadata does not wait for helpers',async()=>{
  calls=[];factory=make;let release;helperDelay=new Promise(r=>release=r);
  const value=config();value.options.defaultTabIndex=1;const card=mount(value);await flush(card);
  assert.equal(card.shadowRoot.querySelectorAll('mwc-tab').length,3);assert.equal(calls.length,0);
  release();helperDelay=undefined;await flush(card);
  assert.deepEqual(calls.map(c=>c.content),['Second']);assert.equal(visible(card).config.content,'Second');card.remove();
});

test('rapid tab switches deduplicate pending creation and cached tabs receive current hass',async()=>{
  calls=[];const pending=new Map();factory=c=>new Promise(resolve=>pending.set(c.content,()=>resolve(make(c))));
  const card=mount();await flush(card);select(card,1);await flush(card);
  for(let i=0;i<3;i++){select(card,0);await card.updateComplete;select(card,1);await card.updateComplete;}
  assert.deepEqual(calls.map(c=>c.content),['First','Second']);
  const latest={states:{example:{state:'latest'}}};card.hass=latest;await card.updateComplete;
  pending.get('First')();pending.get('Second')();await flush(card);
  const second=visible(card);assert.equal(second.config.content,'Second');assert.equal(second.values.at(-1),latest);
  select(card,0);await flush(card);const first=visible(card);assert.equal(first.values.at(-1),latest);
  const next={states:{example:{state:'next'}}};card.hass=next;await card.updateComplete;
  assert.equal(second.values.at(-1),next,'Cached inactive tabs retain state propagation');
  select(card,1);await flush(card);assert.equal(visible(card),second);assert.equal(first.isConnected,false);
  assert.equal(calls.length,2);card.remove();factory=make;
});

test('lazy config replacement, deletion and changed defaults discard obsolete children and select valid tabs',async()=>{
  calls=[];let release;factory=c=>new Promise(resolve=>release=()=>resolve(make(c)));
  const card=mount();await flush(card);const old=release;
  factory=make;const value=config();value.tabs[0].card.content='Replacement';card.setConfig(value);await flush(card);
  old();await flush(card);assert.equal(visible(card).config.content,'Replacement');assert.equal(calls.length,2);
  value.options.defaultTabIndex=2;card.setConfig(value);await flush(card);assert.equal(visible(card).config.content,'Third');
  value.tabs.pop();card.setConfig(value);await flush(card);
  assert.equal(card.shadowRoot.querySelector('mwc-tab-bar').activeIndex,1);assert.equal(visible(card).config.content,'Second');
  value.tabs[0].card.content='Not visited after edit';const count=calls.length;card.setConfig(value);await flush(card);
  assert.equal(calls.length,count);select(card,0);await flush(card);assert.equal(visible(card).config.content,'Not visited after edit');card.remove();
});

test('turning lazy mode off creates remaining tabs once and does not destroy previously visited cards',async()=>{
  calls=[];factory=make;const value=config(),card=mount(value);await flush(card);const first=visible(card);
  assert.equal(calls.length,1);value.options.lazyLoad=false;card.setConfig(value);await flush(card);assert.equal(calls.length,3);
  value.options.lazyLoad=true;card.setConfig(value);await flush(card);assert.equal(visible(card),first);
  card.setConfig(structuredClone(value));await flush(card);assert.equal(calls.length,3);
  card.remove();document.body.append(card);await flush(card);assert.equal(visible(card),first);assert.equal(calls.length,3);card.remove();
  for(const lazyLoad of [false,undefined]){
    calls=[];const eager=config();if(lazyLoad===undefined)delete eager.options.lazyLoad;else eager.options.lazyLoad=lazyLoad;
    const normal=mount(eager);await flush(normal);assert.equal(calls.length,3);normal.remove();
  }
});

test('editor preview selection loads its unvisited target without steering the normal dashboard instance',async()=>{
  calls=[];factory=make;const value=config(),preview=mount(value,true),normal=mount(value);await flush(preview);await flush(normal);
  assert.equal(calls.length,2);const editor=document.createElement('tabbed-card-editor');editor.hass={states:{}};
  document.body.append(editor);editor.setConfig(value);editor._navigate(['tabs',2,'card'],'Third');await flush(preview);await flush(normal);
  assert.equal(visible(preview).config.content,'Third');assert.equal(visible(normal).config.content,'First');
  assert.equal(calls.filter(c=>c.type==='markdown').length,3);assert.deepEqual(editor._config,value);
  editor.remove();preview.remove();normal.remove();
});

test('lazy child failures and rebuilds stay local and reuse refreshed references with latest hass',async()=>{
  calls=[];factory=c=>{if(c.content==='Second')throw new Error('Synthetic lazy error');return make(c);};
  const errors=[],original=console.error;console.error=(...args)=>errors.push(args);
  const card=mount();
  try{
    await flush(card);const first=visible(card);select(card,1);await flush(card);
    assert.equal(visible(card).getAttribute('role'),'alert');assert.equal(errors.length,1);
    factory=make;visible(card).dispatchEvent(new Event('ll-rebuild'));await flush(card);
    const rebuilt=visible(card),latest={states:{}};card.hass=latest;await card.updateComplete;
    assert.equal(rebuilt.config.content,'Second');assert.equal(rebuilt.values.at(-1),latest);
    select(card,0);await flush(card);assert.equal(visible(card),first);select(card,1);await flush(card);assert.equal(visible(card),rebuilt);
    assert.equal(calls.some(c=>c.content==='Third'),false);
  }finally{console.error=original;card.remove();factory=make;}
});

test('disconnect invalidates a pending lazy card and reconnect restarts only previously requested tabs',async()=>{
  calls=[];let release;factory=c=>new Promise(resolve=>release=()=>resolve(make(c)));
  const card=mount();await flush(card);const discarded=release;
  card.remove();discarded();await tick();factory=make;document.body.append(card);await flush(card);
  assert.equal(visible(card).config.content,'First');assert.deepEqual(calls.map(c=>c.content),['First','First']);
  for(const lazyLoad of ['true',1,null])assert.throws(()=>card.setConfig({...config(),options:{lazyLoad}}),/boolean/);
  card.remove();
});
