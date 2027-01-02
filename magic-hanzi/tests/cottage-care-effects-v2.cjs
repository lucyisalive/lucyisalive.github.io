'use strict';
// A real DOM, image decoding and CSS timelines, with a controllable action
// clock. The visual module receives frozen memory data and no storage access.
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),path=require('node:path'),os=require('node:os'),http=require('node:http'),{spawn}=require('node:child_process');
const ROOT=path.resolve(__dirname,'..'),chrome=[process.env.CHROME_BIN,'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(p=>p&&fs.existsSync(p));
const wait=ms=>new Promise(r=>setTimeout(r,ms));let checks=0;
function check(value,label){assert(value,label);checks++;}
async function until(fn,label){const end=Date.now()+15000;while(Date.now()<end){const value=await fn();if(value)return value;await wait(35);}throw Error('Timeout: '+label);}
const fixture=`<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/magic-shop.css"><link rel="stylesheet" href="/cottage-care-effects-v2.css">
<style>html,body{margin:0;background:#221c24}dialog{position:relative;margin:0;padding:0;border:0;background:#201725;max-width:none;max-height:none}#magicRoomStage{position:relative;width:600px;height:800px;overflow:hidden;--cottage-room-art:url('/assets/shop/cottage-room-v2.webp');--hh-care-art:url('/assets/shop/household-care-atlas-v1.webp')}#magicRoomObjects{position:absolute;inset:0}.magic-room-item{--room-h:15;--room-z:50}.magic-room-cat{--room-x:80;--room-y:84;--room-w:20}.magic-room-cushion{--room-x:85;--room-y:78;--room-w:20}.magic-room-books{--room-x:12;--room-y:48;--room-w:20}.magic-room-mirror{--room-x:23;--room-y:44;--room-w:10}.magic-room-portrait{--room-x:87;--room-y:23;--room-w:10}</style>
<dialog open id="cottage"><div id="magicRoomStage" class="cottage-v2-ready"><div class="magic-room-background"></div><div id="magicRoomObjects"><button class="magic-room-item magic-room-cat" data-effect="cat"><span class="magic-item-art"></span></button><button class="magic-room-item magic-room-cushion"></button><button class="magic-room-item magic-room-books"></button><button class="magic-room-item magic-room-mirror"></button><button class="magic-room-item magic-room-portrait"></button></div><div class="magic-room-household"><span class="hh-fed-food"></span><span class="hh-goblin hh-goblin-a"></span><span class="hh-goblin hh-goblin-b"></span><span class="hh-goblin hh-goblin-c"></span></div></div></dialog>
<script src="/cottage-care-effects-v2.js"></script><script>
window.__storage=[];for(const k of ['localStorage','sessionStorage','indexedDB'])Object.defineProperty(window,k,{get(){__storage.push(k);throw Error('No stores in effects')}});Object.defineProperty(document,'cookie',{get(){__storage.push('cookie');throw Error('No cookies')},set(){__storage.push('cookie');throw Error('No cookies')}});
let now=10000,serial=0,jobs=new Map();Date.now=()=>now;window.setTimeout=(fn,delay)=>{const id=++serial;jobs.set(id,{fn,due:now+Number(delay||0)});return id};window.clearTimeout=id=>jobs.delete(id);window.__advance=ms=>{const end=now+ms;for(let count=0;count<1000;count++){const next=[...jobs.entries()].filter(e=>e[1].due<=end).sort((a,b)=>a[1].due-b[1].due)[0];if(!next)break;jobs.delete(next[0]);now=next[1].due;next[1].fn()}now=end};
window.__cues=[];window.__stops=0;window.__statuses=[];window.__summary=Object.freeze({dust:true,event:null,pets:Object.freeze({cat:Object.freeze({owned:true,canFeed:true,care:0,level:0})})});
window.__create=mode=>{window.__fx?.destroy();window.__cues=[];window.__statuses=[];window.__fx=HanziCottageCareEffectsV2.create({document,cottage:document.getElementById('cottage'),resolveArt:src=>'/'+src+(mode?'?'+mode:'') ,onCue:(kind,options)=>__cues.push({kind,key:options.onceKey}),onStopCue:()=>__stops++,onArtStatus:s=>__statuses.push(s),roomGeometry:{topBeam:[[2.8,13.4],[97.2,13.4],[96.5,16.5],[3.1,16.7]],leftPillar:[[.8,16.7],[5,17],[5,58.7],[1.8,59.5]]}})};
window.__render=(visible=true,summary=__summary,arranging=false)=>__fx.render({visible,summary,arranging,today:'2027-01-02'});__create('');__render(false);
</script>`;
(async()=>{
 check(chrome,'Real browser available');const profile=await fsp.mkdtemp(path.join(os.tmpdir(),'hanzi-care-v2-')),requests=[];
 const server=http.createServer(async(req,res)=>{const u=new URL(req.url,'http://local');requests.push(u.pathname+u.search);res.setHeader('Cache-Control','no-store');if(u.pathname==='/fixture.html'){res.setHeader('Content-Type','text/html;charset=utf-8');res.end(fixture);return;}if(u.searchParams.has('hold'))await wait(240);if(u.searchParams.has('fail')&&u.pathname.includes('cat-poses')&&!u.searchParams.has('care_art_retry')){res.writeHead(503);res.end();return;}const p=path.resolve(ROOT,'.'+u.pathname);if(!p.startsWith(ROOT+path.sep)){res.writeHead(403);res.end();return;}try{res.setHeader('Content-Type',({'.js':'text/javascript','.css':'text/css','.webp':'image/webp'})[path.extname(p)]||'application/octet-stream');res.end(await fsp.readFile(p));}catch(_){res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=spawn(chrome,['--headless=new','--no-sandbox','--no-first-run','--disable-background-networking','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});let socket;
 try{
  const port=await until(async()=>{try{return(await fsp.readFile(path.join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0];}catch(_){return false;}},'Chrome');const tabs=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();socket=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise((r,j)=>{socket.addEventListener('open',r,{once:true});socket.addEventListener('error',j,{once:true});});let serial=0;const pending=new Map(),errors=[];
  socket.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);const p=pending.get(m.id);if(p){pending.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);}});
  const send=(method,params={})=>new Promise((resolve,reject)=>{pending.set(++serial,{resolve,reject});socket.send(JSON.stringify({id:serial,method,params}));});
  const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
  await send('Page.enable');await send('Runtime.enable');await send('Emulation.setDeviceMetricsOverride',{width:650,height:850,deviceScaleFactor:1,mobile:false});await send('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/fixture.html'});await until(()=>evaluate('Boolean(window.__fx)'),'module created');
  check(!requests.some(p=>/cottage-(cat-poses|care-props)/.test(p)),'Cottage art is not requested while the room is closed');
  check(await evaluate('!__fx.getArtStatus().loading&&!__fx.getArtStatus().ready'),'No hidden preload state');
  await evaluate('__render()');await until(()=>evaluate('__fx.getArtStatus().ready&&__fx.getArtStatus().catReady'),'raster props and cat decode');
  check(requests.filter(p=>/cottage-(cat-poses|care-props)/.test(p)).length===2,'Exactly two lazy art probes after visible room');
  check(await evaluate('document.getElementById("magicRoomStage").classList.contains("ccv2-active")'),'New artwork activates the live real room');
  check(await evaluate('document.querySelectorAll(".ccv2-cat-body").length===1&&document.querySelector(".ccv2-cat-body").parentElement.classList.contains("magic-room-cat")'),'Cat poses attach to actual saved cat item');
  await evaluate('for(let i=0;i<20;i++)__render()');
  check((await evaluate('__cues.filter(c=>c.kind==="cat-hungry").length'))===1,'Repeated render does not repeat hunger meow');
  check(await evaluate('__statuses.length<8'),'Art status callbacks do not form a render recursion');
  check(await evaluate('document.querySelectorAll(".ccv2-wood-beam").length===2&&document.querySelectorAll(".ccv2-joint-void").length===2'),'Architecture has exact paired cutouts and gaps');
  check(await evaluate('[...document.querySelectorAll(".ccv2-wood-beam")].every(n=>n.style.clipPath.includes("polygon"))'),'Moving wood uses measured narrow polygons');
  check(await evaluate('__fx.play("unrelated")==0'),'Unrelated actions cannot start a care timeline');
  check(await evaluate('__fx.play("clean")==8400'),'Cleaning exposes its full staged duration');await wait(80);
  check(await evaluate('document.querySelector(".ccv2-painted-broom").getAnimations().some(a=>a.animationName==="ccv2-broom-s-path")'),'Real broom has the S path animation');
  await evaluate('[...document.querySelectorAll(".ccv2-floor-zone")].forEach(n=>n.getAnimations().forEach(a=>a.currentTime=7600))');await wait(30);
  check(await evaluate('[...document.querySelectorAll(".ccv2-floor-zone")].every(n=>Number(getComputedStyle(n).opacity)<.05)'),'Completed passes visibly remove all four dirty regions');
  await evaluate('__fx.stop();__render(true,{...__summary,dust:false,pets:{cat:{owned:true,canFeed:false,care:1,level:0}}});__fx.play("feed-cat")');await wait(50);
  check(await evaluate('document.querySelector(".magic-room-cat").classList.contains("ccv2-cat-feeding")'),'Feeding animates actual cat item');
  await evaluate('document.querySelector(".ccv2-cat-body").getAnimations().forEach(a=>a.currentTime=3300)');await wait(30);
  check(await evaluate('getComputedStyle(document.querySelector(".ccv2-cat-body")).backgroundPosition.includes("33.333")'),'Meal reaches the painted eating pose');
  check(await evaluate('(()=>{const m=new DOMMatrix(getComputedStyle(document.querySelector(".magic-room-cat")).transform);return Math.abs(m.a-m.d)<.001&&Math.abs(m.b)<.001&&Math.abs(m.c)<.001})()'),'Cat travels without stretching or distorting its body');
  await evaluate('document.querySelector(".magic-room-cat").getAnimations().forEach(a=>a.currentTime=3300)');
  const bowlBeforeRepaint=await evaluate('document.getElementById("magicRoomStage").style.getPropertyValue("--ccv2-bowl-x")');
  await evaluate('for(let i=0;i<5;i++)__render(true,{...__summary,dust:false,pets:{cat:{owned:true,canFeed:false,care:1,level:0}}})');
  check((await evaluate('document.getElementById("magicRoomStage").style.getPropertyValue("--ccv2-bowl-x")'))===bowlBeforeRepaint,'Repainting a travelling cat leaves its food bowl fixed on the floor');
  await evaluate('__fx.pause();__advance(20000)');
  check((await evaluate('__cues.filter(c=>c.kind==="cat-eat").length'))===0,'Pause also holds future eating audio');
  check(await evaluate('getComputedStyle(document.querySelector(".ccv2-cat-body")).animationPlayState==="paused"'),'Pause freezes the actual pose timeline');
  await evaluate('__fx.resume();__advance(2850)');
  check((await evaluate('__cues.filter(c=>c.kind==="cat-eat").length'))===1,'Resuming reaches one eating cue at the saved phase');
  await evaluate('__advance(3950)');check((await evaluate('__cues.filter(c=>c.kind==="cat-content").length'))===1,'Meal ends with its distinct satisfaction cue');
  await evaluate('__advance(4400)');check(await evaluate('document.getElementById("magicRoomStage").dataset.ccv2Effect===""'),'Finite action returns to current saved household state');
  await evaluate('__fx.play("feed-cat");__advance(2850)');check((await evaluate('__cues.filter(c=>c.kind==="cat-eat").length'))===2,'A new independent action does not lose audio to old dedup keys');
  const cueCount=await evaluate('__cues.length');await evaluate('__render(false);__advance(20000)');check((await evaluate('__cues.length'))===cueCount,'Leaving the room cancels all delayed cues');check(await evaluate('!document.getElementById("magicRoomStage").classList.contains("ccv2-active")'),'Hidden room removes active presentation');
  await evaluate('__render(true,__summary,true)');check(await evaluate('!document.getElementById("magicRoomStage").classList.contains("ccv2-active")'),'Arrangement mode does not replay threats or care effects');
  check(await evaluate('JSON.stringify(__summary)===JSON.stringify({dust:true,event:null,pets:{cat:{owned:true,canFeed:true,care:0,level:0}}})'), 'Frozen summary remains unchanged');
  await evaluate('__create("fail=cat");__render()');await until(()=>evaluate('__fx.getArtStatus().failedCount===1&&!__fx.getArtStatus().loading'),'separate cat failure');
  check(await evaluate('__fx.getArtStatus().ready&&!__fx.getArtStatus().catReady'),'Cat image failure preserves props and other animations');
  check(await evaluate('!document.querySelector(".magic-room-cat").classList.contains("ccv2-cat-owner")'),'Failed cat image leaves original cat artwork visible');
  check(await evaluate('getComputedStyle(document.querySelector(".hh-fed-food")).display!=="none"'),'Failed cat art preserves the old feeding feedback');
  await evaluate('__fx.retryArt()');await until(()=>evaluate('__fx.getArtStatus().ready&&__fx.getArtStatus().catReady&&!__fx.getArtStatus().failedCount'),'image retry recovery');
  check(requests.some(p=>p.includes('care_art_retry=')),'Manual retry uses a fresh failed-image URL');
  await evaluate('__create("hold=1");__render();__fx.destroy();__advance(20000)');await wait(500);
  check(await evaluate('!document.querySelector(".ccv2-layer")&&!document.querySelector(".ccv2-cat-body")&&!document.getElementById("magicRoomStage").classList.contains("ccv2-active")'),'Destroyed room cannot be revived by late image probes or timers');
  check((await evaluate('__storage.length'))===0,'Effects never access storage or the real ledger');check(errors.length===0,'No browser exceptions');
  console.log('cottage-care-effects-v2: '+checks+' real-browser checks passed (lazy art, real CSS phases, body integrity, pause, cancellation, separate failures and zero persistence).');
 }finally{try{socket?.close();}catch(_){}browser.kill('SIGTERM');server.closeAllConnections?.();await new Promise(r=>server.close(r));await fsp.rm(profile,{recursive:true,force:true,maxRetries:6,retryDelay:100});}
})().catch(e=>{console.error(e);process.exitCode=1;});
