'use strict';
// Exercise the real standalone page in a fresh profile. Storage APIs throw
// before its first script, so a newly introduced real ledger cannot pass.
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),path=require('node:path'),os=require('node:os'),http=require('node:http'),{spawn}=require('node:child_process');
const ROOT=path.resolve(__dirname,'..'),chrome=[process.env.CHROME_BIN,'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium','/usr/bin/chromium-browser'].find(p=>p&&fs.existsSync(p));
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));let checks=0;
const check=(value,label)=>{assert(value,label);checks++;};
async function until(fn,label,timeout=22000){const end=Date.now()+timeout;while(Date.now()<end){const r=await fn();if(r)return r;await pause(40);}throw Error('Timeout: '+label);}
const guard=`(()=>{window.__previewStorageAccess=[];const deny=name=>{__previewStorageAccess.push(name);throw Error('Standalone preview attempted real storage: '+name)};for(const key of ['localStorage','sessionStorage','indexedDB'])Object.defineProperty(window,key,{configurable:true,get(){return deny(key)}});Object.defineProperty(document,'cookie',{configurable:true,get(){return deny('cookie.read')},set(){return deny('cookie.write')}});})();`;
(async()=>{
 check(chrome,'A real browser is available');
 const profile=await fsp.mkdtemp(path.join(os.tmpdir(),'hanzi-household-preview-')),requests=[];
 const server=http.createServer(async(req,res)=>{
  const u=new URL(req.url,'http://localhost'),p=path.resolve(ROOT,'.'+decodeURIComponent(u.pathname));requests.push(u.pathname);res.setHeader('Cache-Control','no-store');
  if(!p.startsWith(ROOT+path.sep)){res.writeHead(403);res.end();return;}
  try{res.setHeader('Content-Type',({'.html':'text/html;charset=utf-8','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.svg':'image/svg+xml','.wav':'audio/wav'})[path.extname(p)]||'application/octet-stream');res.end(await fsp.readFile(p));}catch(_){res.writeHead(404);res.end();}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=spawn(chrome,['--headless=new','--no-sandbox','--no-first-run','--disable-background-networking','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});let socket;
 try{
  const port=await until(async()=>{try{return(await fsp.readFile(path.join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0];}catch(_){return false;}},'isolated browser');
  const tabs=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();socket=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true});});
  let serial=0;const pending=new Map(),errors=[],external=[];const origin='http://127.0.0.1:'+server.address().port;
  socket.addEventListener('message',event=>{const m=JSON.parse(event.data);if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);if(m.method==='Network.requestWillBeSent'&&/^https?:/.test(m.params.request.url)&&!m.params.request.url.startsWith(origin+'/'))external.push(m.params.request.url);const r=pending.get(m.id);if(r){pending.delete(m.id);m.error?r.reject(Error(m.error.message)):r.resolve(m.result);}});
  const send=(method,params={})=>new Promise((resolve,reject)=>{pending.set(++serial,{resolve,reject});socket.send(JSON.stringify({id:serial,method,params}));});
  const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
  await send('Page.enable');await send('Runtime.enable');await send('Network.enable');await send('Emulation.setDeviceMetricsOverride',{width:1100,height:1100,deviceScaleFactor:1,mobile:false});await send('Page.addScriptToEvaluateOnNewDocument',{source:guard});
  await send('Page.navigate',{url:origin+'/household-effects-preview.html'});
  const state=()=>evaluate('window.HanziHouseholdPreview?.getState()');
  await until(async()=> (await state())?.ready,'standalone page ready');
  await until(()=>evaluate('document.querySelector("#previewCottage").classList.contains("household-werewolf-ready")'),'werewolf decoded');
  const click=id=>evaluate('document.getElementById('+JSON.stringify(id)+').click()');
  const choose=async id=>{await evaluate('(()=>{const e=document.getElementById("previewScenario");e.value='+JSON.stringify(id)+';e.dispatchEvent(new Event("change",{bubbles:true}));})()');await until(async()=>{const s=await state();return s?.scenario===id&&!s.playing&&s.phase!=='loading';},'select '+id);};
  let s=await state();check(s.scenario==='wolf-protected'&&s.phase==='prepared'&&s.summary.event.ward.door&&s.summary.event.ward.window,'First view stays at a protected but active outdoor visitor');
  check(await evaluate('Number(getComputedStyle(document.querySelector(".hh-wolf")).opacity)>.2'),'Default werewolf is actually visible');
  check(await evaluate('getComputedStyle(document.querySelector("#magicRoomStage")).width!=="0px"&&document.querySelectorAll("#magicRoomObjects .magic-room-item").length>=20&&document.getElementById("magicShopOwnedCount").textContent.includes("24 / 24")'),'Shared renderer displays the real furnished room with all purchases retained');
  check(await evaluate('Object.keys(HanziHouseholdPreview).join(",")==="getState"'),'Preview exports only its read-only snapshot');
  await evaluate('(()=>{const s=HanziHouseholdPreview.getState();s.summary.stock["wolf-ward"]=9999;})()');check((await state()).summary.stock['wolf-ward']===1,'Mutating a returned snapshot cannot change the demonstration');
  const scriptNames=await evaluate('[...document.scripts].map(s=>s.src).filter(Boolean)');check(scriptNames.every(s=>!/magic-shop-ledger|progress-sync|shared-learning|game-source|herbalist-room/.test(s)),'Independent page does not load persistent wallet or learning scripts');
  await choose('dust');check((await state()).summary.dust,'Dust is present before cleaning');await click('previewPlay');
  await until(async()=> (await state())?.effect==='clean','real cleaning action');s=await state();check(!s.summary.dust&&s.summary.stock['cleaning-ticket']===0&&s.summary.lastOutcome.effect==='clean','Cleaning runs the real household use rule and consumes only the memory ticket');
  check(await evaluate('document.querySelector("#magicRoomHousehold").classList.contains("hh-animation-clean")'),'Cleaning action reaches the shared real renderer');
  await click('previewPause');await until(async()=> (await state())?.paused,'paused cleaning');
  const frozen=await evaluate('document.querySelector(".hh-cleaning-broom").getAnimations()[0]?.currentTime');await pause(700);check((await state()).paused&&(await evaluate('document.querySelector(".hh-cleaning-broom").getAnimations()[0]?.currentTime'))===frozen,'Pause freezes the actual broom animation, rather than only its label');
  await click('previewPause');check(!(await state()).paused,'Resume clears paused state');
  await choose('cat');await evaluate('(()=>{const e=document.getElementById("previewGrowth");e.value="5";e.dispatchEvent(new Event("change",{bubbles:true}));})()');await until(async()=> (await state())?.summary.pets.cat.care===4,'four memory care dates');await click('previewPlay');
  await until(async()=> (await state())?.effect==='feed-cat','fifth cat care');s=await state();check(s.summary.pets.cat.care===5&&s.summary.pets.cat.level===1&&s.summary.stock['cat-food']===0,'Fifth care uses real distinct-date growth policy');
  check(await evaluate('document.querySelector("[data-item-id=wizard-cat]").classList.contains("hh-growth-familiar")'),'Milestone drives the actual pet response animation');
  await choose('wolf-protected');await click('previewPlay');await pause(150);await choose('dust');await click('previewBefore');await pause(2300);s=await state();check(s.scenario==='dust'&&s.phase==='before'&&s.summary.dust&&!s.summary.event&&s.summary.stock['wolf-ward']===1,'Switching cases cancels a previous visitor timeline before its delayed ward action');
  for(const id of ['goblin','temper','wolf-unprotected','mirror','portrait','bird']){
   await choose(id);await click('previewAfter');await until(async()=> (await state())?.phase==='after','after '+id);s=await state();check(!s.summary.event,'After state resolves only its memory event: '+id);
  }
  await choose('wolf-protected');await click('previewAfter');await until(async()=> (await state())?.phase==='after','protected after');s=await state();check(!s.summary.event&&s.summary.lastOutcome.effect==='wolf-blocked'&&s.summary.stock['wolf-ward']===0,'Protected after view follows the real defended rule without repair marks');
  check((await evaluate('__previewStorageAccess')).length===0,'No local/session storage, IndexedDB or cookie access occurred');check(external.length===0,'Standalone effects require no external network or cloud API');check(!requests.some(p=>/magic-shop-ledger|progress-sync|shared-learning/.test(p)),'No persistent or cloud module was requested');check(errors.length===0,'No browser script exceptions');
  console.log('household-effects-preview: '+checks+' real-browser checks passed; standalone memory, real household policy/rendering, protected default, growth, pause, cancellation and zero persistent/cloud access.');
 }finally{try{socket?.close();}catch(_){}browser.kill('SIGTERM');server.closeAllConnections?.();await new Promise(resolve=>server.close(resolve));await fsp.rm(profile,{recursive:true,force:true,maxRetries:6,retryDelay:100});}
})().catch(e=>{console.error(e);process.exitCode=1;});
