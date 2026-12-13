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
  connectedCallback(){if(this.rebuildOnConnect)this.dispatchEvent(new Event('ll-rebuild'));}
  set hass(value){assert.ok(value?.states,'No uninitialized hass');this.values.push(value);}
  getCardSize(){return 3;}
}
customElements.define('test-tab-child',Child);
const make=config=>Object.assign(document.createElement('test-tab-child'),{config});
let calls=[],factory=make,helperDelay;
window.loadCardHelpers=async()=>{
  if(helperDelay) await helperDelay;
  return {createCardElement:config=>{calls.push(config);return factory(config);}};
};
await import('../dist/tabbed-card.js');
after(()=>window.happyDOM.abort());
const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
async function flush(card){for(let i=0;i<5;i++){await tick();await card.updateComplete;}}
const config=()=>({type:'custom:tabbed-card',options:{tabWidthMode:'equal'},tabs:[
  {attributes:{label:'First'},card:{type:'markdown',content:'First'}},
  {attributes:{label:'Second'},card:{type:'markdown',content:'Second'}},
]});
const visible=card=>card.shadowRoot.querySelector('article').firstElementChild;
function select(card,index){card.shadowRoot.querySelector('mwc-tab-bar').dispatchEvent(new CustomEvent('MDCTabBar:activated',{detail:{index}}));}
function mount(value=config()){
  const card=document.createElement('tabbed-card');card.setConfig(value);document.body.append(card);return card;
}

test('tab metadata renders before helpers resolve; eager children receive no undefined hass and later get current state',async()=>{
  calls=[];factory=make;let release;helperDelay=new Promise(r=>release=r);
  const card=mount();await flush(card);
  assert.equal(card.shadowRoot.querySelectorAll('mwc-tab').length,2);assert.equal(calls.length,0);
  release();helperDelay=undefined;await flush(card);assert.equal(calls.length,2);
  const first=visible(card);assert.equal(first.values.length,0);
  const latest={states:{example:{state:'new'}}};card.hass=latest;await flush(card);assert.equal(first.values.at(-1),latest);
  select(card,1);await flush(card);const second=visible(card);assert.equal(second.values.at(-1),latest);
  assert.equal(first.isConnected,false);assert.equal(second.isConnected,true);assert.equal(calls.length,2);
  card.hass=undefined;await flush(card);assert.equal(second.values.at(-1),latest);
  select(card,0);await flush(card);assert.equal(visible(card),first);assert.equal(await card.getCardSize(),3);card.remove();
});

test('a delayed tab does not block another; switching, reorder and rebuild retain stable identities and latest hass',async()=>{
  calls=[];let release;
  factory=c=>c.content==='First'?new Promise(r=>release=()=>r(make(c))):make(c);
  const card=mount();const latest={states:{}};card.hass=latest;await flush(card);
  select(card,1);await flush(card);const second=visible(card);assert.equal(second.config.content,'Second');
  select(card,0);select(card,1);await flush(card);assert.equal(calls.length,2);
  release();await flush(card);select(card,0);await flush(card);const first=visible(card);assert.equal(first.values.at(-1),latest);
  factory=make;second.dispatchEvent(new Event('ll-rebuild'));await flush(card);
  const value=config();value.tabs.reverse();card.setConfig(value);await flush(card);
  const rebuilt=visible(card);assert.equal(rebuilt.config.content,'Second');assert.notEqual(rebuilt,second);
  const next={states:{example:{state:'next'}}};card.hass=next;await flush(card);assert.equal(rebuilt.values.at(-1),next);
  const count=calls.length;second.dispatchEvent(new Event('ll-rebuild'));await flush(card);assert.equal(calls.length,count);
  rebuilt.dispatchEvent(new Event('ll-rebuild'));await flush(card);assert.notEqual(visible(card),rebuilt);card.remove();
});

test('config replacement and disconnect discard pending work; reconnect neither duplicates cached cards nor listeners',async()=>{
  calls=[];let release;factory=c=>new Promise(r=>release=()=>r(make(c)));
  const value=config();value.tabs=[value.tabs[0]];const card=mount(value);await tick();const obsolete=release;
  const changed=config();changed.tabs=[changed.tabs[1]];factory=make;card.setConfig(changed);await flush(card);
  obsolete();await flush(card);assert.equal(visible(card).config.content,'Second');
  const cached=visible(card),count=calls.length;
  for(let i=0;i<3;i++){card.remove();document.body.append(card);await flush(card);}
  assert.equal(visible(card),cached);assert.equal(calls.length,count);
  cached.dispatchEvent(new Event('ll-rebuild'));cached.dispatchEvent(new Event('ll-rebuild'));await flush(card);assert.equal(calls.length,count+1);
  factory=c=>new Promise(r=>release=()=>r(make(c)));card.setConfig(value);await tick();
  const detached=release;card.remove();detached();await tick();factory=make;document.body.append(card);await flush(card);
  assert.equal(visible(card).config.content,'First');card.remove();
});

test('one failed tab is isolated; default/index changes and deletion remain valid',async()=>{
  calls=[];const errors=[],original=console.error;console.error=(...args)=>errors.push(args);
  factory=c=>{if(c.content==='First')throw new Error('Synthetic tab failure');return make(c);};
  const card=mount();
  try{
    await flush(card);assert.equal(visible(card).getAttribute('role'),'alert');assert.equal(errors.length,1);
    select(card,1);await flush(card);assert.equal(visible(card).config.content,'Second');
    const value=config();value.tabs=[value.tabs[1]];card.setConfig(value);await flush(card);
    assert.equal(card.shadowRoot.querySelector('mwc-tab-bar').activeIndex,0);
    const defaults=config();defaults.options.defaultTabIndex=1;card.setConfig(defaults);await flush(card);
    assert.equal(card.shadowRoot.querySelector('mwc-tab-bar').activeIndex,1);
    select(card,99);await flush(card);assert.equal(card.shadowRoot.querySelector('mwc-tab-bar').activeIndex,1);
    assert.throws(()=>card.setConfig({type:'custom:tabbed-card',tabs:[]}),/non-empty/);
  }finally{console.error=original;factory=make;card.remove();}
});

test('a rebuild requested on initial connection is honored and a failed size estimate stays local',async()=>{
  calls=[];let first=true;factory=c=>{
    const child=make(c);child.rebuildOnConnect=first;first=false;return child;
  };
  const value=config();value.tabs=[value.tabs[0]];const card=mount(value);await flush(card);
  assert.equal(calls.length,2);assert.equal(visible(card).rebuildOnConnect,false);
  visible(card).getCardSize=async()=>{throw new Error('Synthetic size failure');};
  assert.equal(await card.getCardSize(),1);card.remove();factory=make;
});
