// Dependency-free Chromium check of the real bundle, CSS layout and ResizeObserver.
// All fixtures are synthetic; this server exposes only the fixture and bundle.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import http from 'node:http';
import {spawn} from 'node:child_process';

const binary=process.env.TABBED_CHROMIUM_BINARY;
assert.ok(binary,'Set TABBED_CHROMIUM_BINARY to a Chromium executable.');
const lazy=process.argv.includes('--lazy');
const initialCreations=lazy?5:6;
const output=lazy?'artifacts/grid-browser-lazy':'artifacts/grid-browser';
await fs.mkdir(output,{recursive:true});
const profile=path.resolve(output,`profile-${lazy?'lazy-':''}${Date.now()}`);
const bundle=await fs.readFile('dist/tabbed-card.js');
const fixture=`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>
  body{margin:0;font:14px system-ui}#host{width:900px}.demo{padding:12px;border:1px solid #888;border-radius:8px;background:#eaf2fa;box-sizing:border-box}
</style><div id="host"></div><script type="module">
  class Child extends HTMLElement {
    connectedCallback(){this.style.display='block';this.className='demo';this.textContent=this.config.content;}
    set hass(value){if(!value?.states)throw new Error('undefined hass');this.state=value;}
    getCardSize(){return 1;}
  }
  customElements.define('grid-browser-child',Child);
  window.creations=0;window.businessCards=[];
  window.loadCardHelpers=async()=>({createCardElement(config){
    if(config.tabbed_grid)throw new Error('Grid metadata leaked');
    const element=document.createElement(config.type==='custom:tabbed-card-grid'?'tabbed-card-grid':'grid-browser-child');
    if(element.setConfig)element.setConfig(config);else{element.config=config;window.creations++;window.businessCards.push(element);}
    return element;
  }});
  await import('/bundle.js');
  const grid={type:'custom:tabbed-card-grid',cards:['Total','Balance','Range','Power','Voltage'].map((content,i)=>({type:'markdown',content,...(i===2?{tabbed_grid:{span:'full'}}:{})}))};
  window.card=document.createElement('tabbed-card');card.hass={states:{}};
  card.setConfig({type:'custom:tabbed-card',options:{tabWidthMode:'equal',lazyLoad:${lazy}},tabs:[{attributes:{label:'Load'},card:grid},{attributes:{label:'Energy'},card:{type:'markdown',content:'Energy'}}]});
  document.querySelector('#host').append(card);window.ready=true;
</script>`;
const server=http.createServer((req,res)=>{
  if(req.url==='/bundle.js'){res.setHeader('content-type','text/javascript');res.end(bundle);}
  else if(req.url==='/'){res.setHeader('content-type','text/html');res.end(fixture);}
  else{res.statusCode=404;res.end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const port=server.address().port;
const browser=spawn(binary,['--headless','--no-first-run','--no-default-browser-check','--disable-gpu','--remote-debugging-port=0',`--user-data-dir=${profile}`,'about:blank'],{stdio:'ignore',windowsHide:true});
let socket;
const errors=[];
try{
  let debuggerPort;
  for(let i=0;i<150;i++){
    try{debuggerPort=(await fs.readFile(path.join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0];break;}catch{await new Promise(r=>setTimeout(r,50));}
  }
  assert.ok(debuggerPort,'Chromium did not start');
  const targets=await (await fetch(`http://127.0.0.1:${debuggerPort}/json/list`)).json();
  socket=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
  let sequence=0;const pending=new Map();
  socket.onmessage=event=>{
    const message=JSON.parse(event.data);
    if(message.method==='Runtime.exceptionThrown')errors.push(message.params.exceptionDetails);
    if(message.id){const request=pending.get(message.id);pending.delete(message.id);message.error?request.reject(message.error):request.resolve(message.result);}
  };
  const command=(method,params={})=>new Promise((resolve,reject)=>{const id=++sequence;pending.set(id,{resolve,reject});socket.send(JSON.stringify({id,method,params}));});
  async function evaluate(expression){const result=await command('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});assert.ok(!result.exceptionDetails,JSON.stringify(result.exceptionDetails));return result.result.value;}
  await command('Runtime.enable');await command('Page.enable');
  await command('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});
  await command('Page.navigate',{url:`http://127.0.0.1:${port}/`});
  for(let i=0;i<100&&!await evaluate('window.ready===true');i++)await new Promise(r=>setTimeout(r,20));
  assert.equal(await evaluate('window.ready'),true);
  await evaluate(`new Promise(resolve=>setTimeout(resolve,100))`);
  const measurements=[];
  for(const width of [0,320,360,727,728,900,1200,320,900]){
    await evaluate(`(async()=>{
      document.querySelector('#host').style.width='${width}px';
      const grid=card.shadowRoot.querySelector('tabbed-card-grid');
      for(let i=0;i<60;i++){
        await new Promise(resolve=>requestAnimationFrame(resolve));await grid.updateComplete;
        if(grid.width===${width}&&grid.columns===${width>=728?2:1})return;
      }
      throw new Error('ResizeObserver did not settle at ${width}px');
    })()`);
    const measurement=await evaluate(`(()=>{
      const grid=card.shadowRoot.querySelector('tabbed-card-grid');
      const root=grid.shadowRoot.querySelector('.grid'),wrappers=[...root.children];
      return {container:root.getBoundingClientRect().width,display:getComputedStyle(grid).display,hostWidth:grid.getBoundingClientRect().width,observedWidth:grid.width,stateColumns:grid.columns,connected:grid.isConnected,columns:getComputedStyle(root).gridTemplateColumns.split(' ').length,
        fullWidth:wrappers[2].getBoundingClientRect().width,rows:wrappers.map(w=>w.getBoundingClientRect().y),
        overflow:root.scrollWidth>root.clientWidth,creations,stable:businessCards.every(e=>e.isConnected||e.config.content==='Energy')};
    })()`);
    if(width>0){assert.equal(measurement.columns,width>=728?2:1,JSON.stringify({width,...measurement}));assert.equal(measurement.fullWidth,width);assert.equal(measurement.overflow,false);}
    assert.equal(measurement.creations,initialCreations);assert.equal(measurement.stable,true);
    assert.ok(measurement.rows.every((row,i,rows)=>!i||row>=rows[i-1]));
    measurements.push({width,...measurement});
  }
  await command('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await evaluate(`document.querySelector('#host').style.width='100%';new Promise(resolve=>setTimeout(resolve,50))`);
  assert.equal(await evaluate('document.documentElement.scrollWidth<=390'),true);
  const {data:mobile}=await command('Page.captureScreenshot',{format:'png'});
  await fs.writeFile(`${output}/mobile.png`,Buffer.from(mobile,'base64'));
  await command('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});
  await evaluate(`document.querySelector('#host').style.width='900px';new Promise(resolve=>setTimeout(resolve,50))`);
  const {data:desktop}=await command('Page.captureScreenshot',{format:'png'});
  await fs.writeFile(`${output}/desktop.png`,Buffer.from(desktop,'base64'));
  await evaluate(`(async()=>{
    const bar=card.shadowRoot.querySelector('mwc-tab-bar');
    for(let i=0;i<3;i++){
      for(const index of [1,0]){bar.dispatchEvent(new CustomEvent('MDCTabBar:activated',{detail:{index}}));await new Promise(r=>setTimeout(r,30));}
    }
  })()`);
  assert.equal(await evaluate('creations'),6);
  assert.deepEqual(errors,[]);
  await fs.writeFile(`${output}/results.json`,JSON.stringify({lazyLoad:lazy,measurements,initialCreations,creationsAfterVisitingBothTabs:6,resizeAndTabSwitchCreateNoExtraCards:true,errors},null,2)+'\n','utf8');
  console.log(`PASS: ${measurements.length} real Chromium container widths; lazy=${lazy}, ${initialCreations} initial business cards and 6 after both tabs; full row, no overflow and stable instances.`);
  await command('Browser.close');
}finally{
  socket?.close();
  if(browser.exitCode===null){browser.kill();await new Promise(resolve=>browser.once('exit',resolve));}
  await new Promise(resolve=>server.close(resolve));
  // Retain the task-created temporary profile recoverably rather than deleting it.
  try{
    const recoveryRoot=path.resolve('.recycle-bin/browser-checks');
    assert.equal(path.dirname(profile),path.resolve(output));
    assert.ok(!path.relative(process.cwd(),profile).startsWith('..'));
    assert.ok(!path.relative(process.cwd(),recoveryRoot).startsWith('..'));
    await fs.mkdir(recoveryRoot,{recursive:true});
    await fs.rename(profile,path.join(recoveryRoot,path.basename(profile)));
  }catch(error){console.error(`Browser profile retained at ${profile}: ${error.message}`);}
}
