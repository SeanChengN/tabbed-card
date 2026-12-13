import test, {after} from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
const window=new Window();
for(const name of ['window','document','HTMLElement','customElements','Document','ShadowRoot','CSSStyleSheet','Event','CustomEvent','MutationObserver','Node','Element']) {
  globalThis[name]=name==='window'?window:window[name];
}
globalThis.requestAnimationFrame=window.requestAnimationFrame.bind(window);
globalThis.cancelAnimationFrame=window.cancelAnimationFrame.bind(window);
const observers=[];
class Observer {
  constructor(callback){this.callback=callback;observers.push(this);}
  observe(target){this.target=target;this.active=true;}
  disconnect(){this.active=false;}
  resize(width){this.callback([{contentRect:{width}}]);}
}
globalThis.ResizeObserver=Observer;
class Child extends HTMLElement {
  values=[];
  set hass(value){assert.ok(value?.states,'Never pass uninitialized hass');this.values.push(value);}
  getCardSize(){return this.config.size||1;}
}
customElements.define('test-grid-child',Child);
let calls=[],factory;
function create(config){calls.push(config);return factory ? factory(config) : make(config);}
function make(config){const child=document.createElement('test-grid-child');child.config=config;return child;}
window.loadCardHelpers=async()=>({createCardElement:create});
await import('../dist/tabbed-card.js');
const {findPreviewTarget}=await import('../.test-build/editor-preview.js');
after(()=>window.happyDOM.abort());
const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
async function flush(card){for(let i=0;i<5;i++){await tick();await card.updateComplete;}}
const config=()=>({type:'custom:tabbed-card-grid',cards:[
  {type:'markdown',content:'First',size:2},
  {type:'markdown',content:'Second',size:3},
  {type:'markdown',content:'Range',size:1,tabbed_grid:{span:'full'}},
  {type:'markdown',content:'Fourth',size:4},
]});
async function mount(value=config(),hass={states:{}}){
  calls=[];factory=undefined;
  const card=document.createElement('tabbed-card-grid');card.hass=hass;card.setConfig(value);
  document.body.append(card);await flush(card);return card;
}
const children=card=>[...card.shadowRoot.querySelectorAll('.child')].map(wrapper=>wrapper.firstElementChild);
const observer=card=>observers.findLast(o=>o.target===card);

test('resizing and full-row spans preserve instances, source order and metadata isolation',async()=>{
  const initial=config(),card=await mount(initial),refs=children(card),ro=observer(card);
  assert.equal(calls.length,4);assert.ok(calls.every(c=>!('tabbed_grid' in c)));
  assert.equal(card.shadowRoot.querySelector('.grid').style.gridTemplateColumns,'repeat(1, minmax(0, 1fr))');
  for(const width of [0,320,360,727,728,900,1200,320,900]){
    ro.resize(width);await card.updateComplete;
    assert.deepEqual(children(card),refs);assert.equal(calls.length,4);
    assert.equal(card.shadowRoot.querySelectorAll('.child')[2].style.gridColumn,'1 / -1');
  }
  assert.equal(await card.getCardSize(),8);
  ro.resize(320);await card.updateComplete;assert.equal(await card.getCardSize(),10);
  assert.deepEqual(card.getGridOptions(),{columns:12,rows:'auto',min_columns:1,min_rows:1});
  assert.deepEqual(initial,config());card.remove();assert.equal(ro.active,false);
  document.body.append(card);await flush(card);
  assert.equal(observers.filter(o=>o.target===card&&o.active).length,1);
  assert.deepEqual(children(card),refs);assert.equal(calls.length,4);
  assert.equal(findPreviewTarget(card,initial.cards[2]),card.shadowRoot.querySelectorAll('.child')[2]);card.remove();
});

test('only changed child content is recreated; metadata, reordering and equal configs reuse cards',async()=>{
  const card=await mount(),refs=children(card),value=config();
  value.cards[0].tabbed_grid={span:'full'};card.setConfig(value);await flush(card);
  assert.deepEqual(children(card),refs);assert.equal(calls.length,4);
  value.cards[1].content='Changed';card.setConfig(value);await flush(card);
  const updated=children(card);assert.equal(calls.length,5);assert.equal(updated[0],refs[0]);assert.notEqual(updated[1],refs[1]);
  value.cards.reverse();card.setConfig(value);await flush(card);
  assert.deepEqual(children(card),updated.reverse());assert.equal(calls.length,5);card.remove();
});

test('late hass and async cards receive the latest valid state; stale config and disconnected results are discarded',async()=>{
  const card=await mount(config(),null);
  assert.ok(children(card).every(child=>child.values.length===0));
  let resolve;factory=c=>new Promise(r=>resolve=()=>r(make(c)));
  card.setConfig({type:'custom:tabbed-card-grid',cards:[{type:'markdown',content:'Old'}]});await tick();
  const old=resolve;factory=undefined;const latest={states:{example:{state:'new'}}};card.hass=latest;
  card.setConfig({type:'custom:tabbed-card-grid',cards:[{type:'markdown',content:'New'}]});await flush(card);
  old();await flush(card);assert.equal(children(card)[0].config.content,'New');assert.equal(children(card)[0].values.at(-1),latest);
  card.hass=undefined;await flush(card);assert.equal(children(card)[0].values.at(-1),latest);
  factory=c=>new Promise(r=>resolve=()=>r(make(c)));
  card.setConfig({type:'custom:tabbed-card-grid',cards:[{type:'markdown',content:'Detached'}]});await tick();
  const detached=resolve;card.remove();detached();await tick();
  factory=undefined;document.body.append(card);await flush(card);
  assert.equal(children(card)[0].config.content,'Detached');card.remove();
});

test('rebuild updates stored references and listeners, keeps latest hass and isolates failures',async()=>{
  const card=await mount(),old=children(card)[0],latest={states:{new:{state:'on'}}};
  old.dispatchEvent(new Event('ll-rebuild'));await flush(card);const rebuilt=children(card)[0];assert.notEqual(rebuilt,old);
  card.hass=latest;await flush(card);assert.equal(rebuilt.values.at(-1),latest);
  const count=calls.length;old.dispatchEvent(new Event('ll-rebuild'));await flush(card);assert.equal(calls.length,count);
  rebuilt.dispatchEvent(new Event('ll-rebuild'));await flush(card);assert.notEqual(children(card)[0],rebuilt);
  const errors=[],log=console.error;console.error=(...args)=>errors.push(args);
  try{
    factory=async c=>{if(c.content==='Second')throw new Error('Synthetic failure');return make(c);};
    children(card)[1].dispatchEvent(new Event('ll-rebuild'));await flush(card);
    assert.equal(children(card)[1].getAttribute('role'),'alert');assert.match(children(card)[1].textContent,/Synthetic failure/);
    assert.equal(errors.length,1);assert.equal(children(card).length,4);
    factory=undefined;children(card)[1].dispatchEvent(new Event('ll-rebuild'));await flush(card);
    assert.equal(children(card)[1].config.content,'Second');
  }finally{console.error=log;card.remove();}
});
