'use strict';
// All money, dates and owned objects are synthetic. A fresh browser profile and
// localhost server exercise real touch, persisted transactions and animation.
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),path=require('node:path'),os=require('node:os'),http=require('node:http'),{spawn}=require('node:child_process');
const ROOT=path.resolve(__dirname,'..'),chrome=[process.env.CHROME_BIN,'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium','/usr/bin/chromium-browser'].find(file=>file&&fs.existsSync(file));
const SPRITE_ATLAS='/assets/story/enchant-actors-atlas-v1.webp';
const WEREWOLF_ART='/assets/shop/cottage-werewolf-full-v2.webp';
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));let checks=0,artFail=true,failOnlyPath=null,holdArt=false,holdArtPath=SPRITE_ATLAS,requests=[],heldArt=[];
const fixture='<!doctype html><html><head><script>if(location.search.includes("art-hung")){const originalSetTimeout=window.setTimeout;window.setTimeout=(fn,ms,...args)=>originalSetTimeout(fn,ms===8000?120:ms,...args)}</script><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/magic-shop.css"><link rel="stylesheet" href="/cottage-care-effects-v2.css"><style>*{box-sizing:border-box}html,body{height:100%;margin:0;overflow:hidden;touch-action:none;background:#171e1b}dialog{margin:auto}</style></head><body><dialog class="herb-cottage"><button id="herbCottageExit">继续探险</button></dialog>'+['magic-household','magic-shop-catalog','magic-shop-ledger','cottage-care-effects-v2','magic-shop'].map(name=>'<script src="/'+name+'.js"></script>').join('')+`<script>
window.testNow=Date.parse('2027-01-01T08:00:00Z');window.soundCalls=[];window.stoppedSoundCalls=[];window.HanziGameFeedback={unlock(){},playStoryCue(kind){soundCalls.push(kind)},stopStoryAudio(){stoppedSoundCalls.push(true)},stopHouseholdAudio(){stoppedSoundCalls.push(true)},playHouseholdCue(kind){soundCalls.push(kind);return 100},preloadHouseholdAudio(){return Promise.resolve()}};
document.addEventListener('touchmove',event=>event.preventDefault(),{passive:false});
function onTap(el,fn){let last=-Infinity;function fire(event){if(el.disabled||Date.now()-last<400)return;last=Date.now();fn(event)}el.addEventListener('pointerup',fire);el.addEventListener('click',fire)}
window.fixtureReady=(async()=>{localStorage.setItem('hanzi-herbalist-wallet-v1','10000');window.fixtureLedger=HanziMagicShopLedger.create({window,now:()=>testNow});await fixtureLedger.ready();for(const item of HanziMagicShopCatalog.items)await fixtureLedger.purchase(item.id);await fixtureLedger.setRoomPosition('wizard-cat',{x:.67,y:.83});window.cottage=document.querySelector('dialog');document.getElementById('herbCottageExit').onclick=()=>cottage.close();window.testLedger={...fixtureLedger,useSupply:(...args)=>window.delayUse?new Promise(resolve=>{window.releasePending=()=>fixtureLedger.useSupply(...args).then(resolve)}):fixtureLedger.useSupply(...args)};window.shop=HanziMagicShop.create({document,cottage,ledger:testLedger,catalog:HanziMagicShopCatalog,onTap});return true})();
window.day=async value=>{testNow=Date.parse(value+'T08:00:00Z');await fixtureLedger.refreshHousehold();shop.refresh();};
window.practice=async id=>{await fixtureLedger.credit(1,id,{practiceDay:fixtureLedger.today()});shop.refresh();};
</script></body></html>`;
async function until(fn,label,timeout=20000){const stop=Date.now()+timeout;while(Date.now()<stop){const value=await fn();if(value)return value;await pause(35);}throw Error('Timeout '+label);}
function check(value,label){assert.ok(value,label);checks++;}
(async()=>{
 check(chrome,'A real Chrome browser is available');
 const profile=await fsp.mkdtemp(path.join(os.tmpdir(),'hanzi-household-ui-')),downloads=path.join(profile,'downloads');await fsp.mkdir(downloads);
 const server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost'),pathname=decodeURIComponent(url.pathname);requests.push(pathname);
  res.setHeader('Cache-Control','no-store');
  if(pathname==='/'){res.setHeader('Content-Type','text/html;charset=utf-8');res.end(fixture);return;}
  if((pathname.includes('household-')||pathname===SPRITE_ATLAS||pathname===WEREWOLF_ART)&&pathname.endsWith('.webp')&&artFail&&(!failOnlyPath||pathname===failOnlyPath)&&!url.searchParams.has('household_art_retry')){res.writeHead(503);res.end('deliberate artwork outage');return;}
  const file=path.resolve(ROOT,'.'+pathname);if(!file.startsWith(ROOT+path.sep)){res.writeHead(403);res.end();return;}
  try{const data=await fsp.readFile(file);if(holdArt&&pathname===holdArtPath&&!url.searchParams.has('household_art_retry')){heldArt.push(()=>{if(!res.destroyed){res.setHeader('Content-Type','image/webp');res.end(data)}});return;}res.setHeader('Content-Type',({'.js':'text/javascript','.css':'text/css','.webp':'image/webp','.svg':'image/svg+xml'})[path.extname(file)]||'application/octet-stream');res.end(data);}catch(_){res.writeHead(404);res.end();}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=spawn(chrome,['--headless=new','--no-sandbox','--disable-background-networking','--no-first-run','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});let socket;
 try{
  const port=await until(async()=>{try{return(await fsp.readFile(path.join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0];}catch(_){return false;}},'isolated Chrome');
  const tabs=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();socket=new WebSocket(tabs.find(tab=>tab.type==='page').webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true});});
  let serial=0;const pending=new Map(),errors=[];
  socket.addEventListener('message',event=>{const message=JSON.parse(event.data);if(message.method==='Runtime.exceptionThrown')errors.push(message.params.exceptionDetails.exception?.description||message.params.exceptionDetails.text);const action=pending.get(message.id);if(action){pending.delete(message.id);message.error?action.reject(Error(message.error.message)):action.resolve(message.result);}});
  const send=(method,params={})=>new Promise((resolve,reject)=>{pending.set(++serial,{resolve,reject});socket.send(JSON.stringify({id:serial,method,params}));});
  const evaluate=async expression=>{const result=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description||result.exceptionDetails.text);return result.result.value;};
  await send('Page.enable');await send('Runtime.enable');await send('Emulation.setDeviceMetricsOverride',{width:820,height:1180,deviceScaleFactor:1,mobile:true});await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});await send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:downloads});
  const touch=(type,x,y)=>send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y,id:1}]});
  async function tap(selector){await evaluate('document.querySelector('+JSON.stringify(selector)+').scrollIntoView({block:"center"})');await pause(80);const point=await evaluate('(()=>{const e=document.querySelector('+JSON.stringify(selector)+'),r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2,disabled:e.disabled,reachable:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};})()');check(!point.disabled&&point.reachable,'Real touch reaches '+selector);await touch('touchStart',point.x,point.y);await touch('touchEnd');await pause(470);}
  async function buy(id){await evaluate('shop.openCare()');await tap('[data-supply-buy="'+id+'"]');await until(()=>evaluate('!document.querySelector("#magicHouseholdStatus").textContent.includes("正在记入")'),'supply committed');}
  async function use(id,target){await evaluate('shop.openCare()');await tap('[data-supply-use="'+id+'"][data-supply-target="'+target+'"]');await until(()=>evaluate('shop.getPanel()==="room"'),'use returns to visible room');}
  await send('Page.navigate',{url:'http://127.0.0.1:'+server.address().port});await until(()=>evaluate('window.fixtureReady?Promise.resolve(fixtureReady).then(()=>document.querySelector("dialog").dataset.shopReady==="true"):false'),'fixture');
  check(!requests.some(name=>name.includes('household-')&&name.endsWith('.webp')),'Care artwork is not requested on writing-page startup');
  check(!requests.includes(SPRITE_ATLAS),'Reused story sprite atlas stays off the writing-page startup path');
  check(!requests.includes(WEREWOLF_ART),'Separate werewolf artwork stays off the writing-page startup path');
  await evaluate('shop.openRoom()');await until(()=>evaluate('!document.querySelector("#magicHouseholdRoomArtAlert").hidden'),'explicit artwork failure');
  check(await evaluate('fixtureLedger.snapshot().household.event===null&&fixtureLedger.snapshot().household.dust===null'),'New installation has no surprise bill');
  await tap('#magicHouseholdRoomArtRetry');await until(()=>evaluate('cottage.classList.contains("household-care-ready")&&cottage.classList.contains("household-extra-ready")&&cottage.classList.contains("household-sprite-ready")&&cottage.classList.contains("household-werewolf-ready")&&cottage.classList.contains("cottage-werewolf-full-ready")&&cottage.classList.contains("cottage-v4-ready")&&document.getElementById("magicRoomStage").classList.contains("ccv2-active")'),'all legacy and new artwork probes retry successfully');
  check(await evaluate('document.querySelector("#magicHouseholdRoomArtAlert").hidden'),'Successful artwork retry removes failure status');artFail=false;
  check(await evaluate('document.querySelectorAll(".magic-room-item").length===25&&document.querySelectorAll(".magic-room-lamp[data-item-id=brass-floor-lamp]").length===1&&!document.querySelector(".magic-room-accessory-lamp,[data-room-owner=oak-desk]")'),'All 25 purchases include one independent lamp and no free desk lamp');
  await tap('#magicHouseholdEntry');check(await evaluate('document.querySelectorAll(".hh-supply-card").length===9'),'Separate shelf has all approved nine supplies');
  check(await evaluate('(()=>{const s=getComputedStyle(document.querySelector("[data-supply-id=goblin-charm] .hh-supply-art"));return s.backgroundImage.includes("enchant-actors-atlas-v1.webp")&&s.backgroundSize==="200% 200%"&&s.backgroundPosition==="0% 100%"&&Number(s.opacity)===1;})()'),'Cleaning charm shows the exact existing sprite in the lower-left actor cell');
  check(await evaluate('document.querySelector(".hh-saving-note").textContent.includes("学习进度的云端同步不包含")'),'UI accurately separates the local cottage from learning cloud sync');
  const originalPositions=await evaluate('JSON.stringify(fixtureLedger.snapshot().roomPositions)');
  await buy('cat-food');check(await evaluate('fixtureLedger.snapshot().household.stock["cat-food"]===1'),'Buying puts one food serving into stock');
  check(await evaluate('document.querySelector("[data-supply-use=cat-food]").disabled'),'A room visit alone does not unlock daily feeding');
  await evaluate('practice("fixture-practice-1")');await use('cat-food','cat');
  check(await evaluate('fixtureLedger.snapshot().household.stock["cat-food"]===0&&fixtureLedger.snapshot().household.pets.cat.careDays.length===1'),'Feeding consumes one serving and records one real practice day');
  check(await evaluate('document.querySelector("#magicRoomHousehold").classList.contains("hh-animation-feed-cat")'),'Committed feeding has an actual room animation');
  await evaluate('shop.openCare()');check(await evaluate('document.querySelector("[data-supply-use=cat-food]").disabled'),'Same-day feeding is disabled after completion');
  check(await evaluate('!document.querySelector("#magicRoomHousehold").className.includes("hh-animation-")&&stoppedSoundCalls.length>0'),'Leaving the room cancels the active visual and its shared effect sound');
  await buy('bird-food');await evaluate('window.delayUse=true');await tap('[data-supply-use=bird-food]');
  await until(()=>evaluate('typeof releasePending==="function"'),'delayed authorized use');
  const beforeLateCues=await evaluate('soundCalls.length');
  await evaluate('cottage.close();shop.openShop()');await pause(70);await evaluate('releasePending()');await pause(250);
  check(await evaluate('shop.getPanel()==="shop"'),'Old slow use cannot drag a reopened shop back to the room');
  check(await evaluate('soundCalls.length')===beforeLateCues,'Old slow use cannot play a late effect in the new view');
  check(await evaluate('fixtureLedger.snapshot().household.pets.bird.careDays.length===1'),'Authorized slow use still commits exactly once');await evaluate('window.delayUse=false');
  await evaluate('day("2027-01-08")');check(await evaluate('fixtureLedger.snapshot().household.event.kind==="goblin"'),'First due week creates one goblin event');
  await evaluate('shop.openRoom()');
  const spriteState=await evaluate('Array.from(document.querySelectorAll(".hh-goblin")).filter(e=>e.getBoundingClientRect().height>0).map(e=>{const s=getComputedStyle(e),r=e.getBoundingClientRect(),room=document.querySelector("#magicRoomStage").getBoundingClientRect();return{background:s.backgroundImage,size:s.backgroundSize,position:s.backgroundPosition,opacity:Number(s.opacity),motion:s.animationName,width:r.width/room.width,height:r.height};})');
  check(spriteState.length===2&&spriteState.every(s=>s.background.includes("enchant-actors-atlas-v1.webp")&&s.size==="200% 200%"&&s.opacity===1&&s.height>10&&s.width<.2),'Two small cottage sprites reuse only the original level atlas and act at the cushion and bookshelf');
  check(spriteState.map(s=>s.position).join('|')==='0% 100%|100% 100%','Both original playful sprite variants appear in the room');
  check(spriteState.map(s=>s.motion).join('|')==='ccv2-sprite-tug|ccv2-sprite-books','The sprites flutter irregularly rather than walk like adult goblins');
  await buy('cleaning-ticket');await use('cleaning-ticket','dust');check(await evaluate('!fixtureLedger.snapshot().household.dust&&document.querySelector("#magicRoomHousehold").classList.contains("hh-animation-clean")'),'Cleaning resolves dust and starts broom/sweep scene');
  await buy('goblin-charm');const eventId=await evaluate('fixtureLedger.snapshot().household.event.id');await use('goblin-charm',eventId);
  check(await evaluate('!fixtureLedger.snapshot().household.event&&document.querySelector("#magicRoomHousehold").classList.contains("hh-animation-goblin")'),'Goblin departure is animated only after saved use');
  check(await evaluate('Array.from(document.querySelectorAll(".hh-goblin-a,.hh-goblin-b"),e=>getComputedStyle(e).animationName).every(name=>name==="ccv2-sprite-shoo")'),'Committed cleanup sends the same sprites flying away');
  check(await evaluate('JSON.stringify(fixtureLedger.snapshot().roomPositions)')===originalPositions,'Cleaning and goblin departure preserve the exact saved room');
  await evaluate('day("2027-01-15");shop.openRoom()');await tap('#magicRoomArrange');
  check(await evaluate('Array.from(document.querySelectorAll(".magic-room-item")).every(e=>getComputedStyle(e).rotate==="none"&&getComputedStyle(e).translate==="none")'),'Arrangement removes temporary chaos from actual draggable objects');
  check(await evaluate('getComputedStyle(document.querySelector("#magicRoomHousehold")).opacity==="0"'),'Architecture chaos is hidden during arrangement');await tap('#magicRoomArrange');
  await buy('calming-perfume');await use('calming-perfume',await evaluate('fixtureLedger.snapshot().household.event.id'));
  check(await evaluate('document.querySelector("#magicRoomHousehold").classList.contains("hh-animation-temper")&&getComputedStyle(document.querySelector(".ccv2-wood-beam")).animationName==="ccv2-wood-settles-wall-room"'),'Perfume visibly reassembles original painted architecture');
  check(await evaluate('JSON.stringify(fixtureLedger.snapshot().roomPositions)')===originalPositions,'House tantrum never changes furniture positions');
  await evaluate('(async()=>{await day("2027-01-22");shop.openRoom();})()');
  check(await evaluate('(()=>{const wolf=document.querySelector(".hh-wolf"),s=getComputedStyle(wolf),clip=getComputedStyle(wolf.parentElement);return s.backgroundImage.includes("cottage-werewolf-full-v2.webp")&&!s.backgroundImage.includes("care-atlas")&&s.backgroundSize==="contain"&&Number(s.opacity)>0&&s.animationName==="hh-v2-wolf-patrol"&&clip.overflow==="hidden"&&clip.clipPath.startsWith("polygon(");})()'),'Warning shows the separate upright werewolf, contained without stretching behind the double glass door mask');
  for(const [width,height] of [[820,1180],[1180,820]]){
   await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});await pause(100);
   check(await evaluate('(()=>{const w=document.querySelector(".hh-wolf-window").getBoundingClientRect(),button=document.querySelector("[data-ward-place=window]"),b=button.getBoundingClientRect(),door=document.querySelector("[data-ward-place=door]").getBoundingClientRect();return !button.hidden&&b.right<=w.left&&door.top>=w.bottom&&b.width>=44&&b.height>=44&&door.width>=44&&door.height>=44;})()'),'Window ward stays beside the visitor and door ward stays below, with full touch targets at '+width+'×'+height);
  }
  await send('Emulation.setDeviceMetricsOverride',{width:820,height:1180,deviceScaleFactor:1,mobile:true});
  await buy('wolf-ward');await use('wolf-ward','door');await use('wolf-ward','window');
  check(await evaluate('fixtureLedger.snapshot().household.stock["wolf-ward"]===1&&fixtureLedger.snapshot().household.event.ward.door&&fixtureLedger.snapshot().household.event.ward.window'),'Two portals reserve a single whole-house set');
  await pause(5400);
  check(await evaluate('(()=>{const o=document.querySelector("#magicRoomHousehold"),w=document.querySelector(".hh-wolf"),s=getComputedStyle(w);return o.dataset.warded==="true"&&o.dataset.wardDoor==="true"&&o.dataset.wardWindow==="true"&&!o.className.includes("hh-animation-")&&Number(s.opacity)>.3&&s.animationName==="hh-v2-wolf-patrol";})()'),'After the casting flash ends, the armed ward leaves the werewolf visibly active outside');
  check(await evaluate('Number(getComputedStyle(document.querySelector(".hh-window-shield")).opacity)>.2&&Array.from(document.querySelectorAll(".hh-ward-seal"),e=>Number(getComputedStyle(e).opacity)).every(v=>v>.5)&&getComputedStyle(document.querySelector(".hh-claw-mark")).opacity==="0"'),'Committed door and window seals remain visible with a protective barrier and no damage');
  const guardedMotion=await evaluate('getComputedStyle(document.querySelector(".hh-wolf")).translate');await pause(280);
  check(await evaluate('getComputedStyle(document.querySelector(".hh-wolf")).translate')!==guardedMotion,'Armed protection does not freeze the visitor into a static image');
  await evaluate('(async()=>{await practice("wolf-warning-day");await day("2027-01-23");await practice("wolf-arrival-day");shop.openRoom();})()');
  await until(()=>evaluate('document.querySelector("#magicRoomHousehold").classList.contains("hh-animation-wolf-blocked")'),'visible protected wolf arrival');
  check(await evaluate('getComputedStyle(document.querySelector(".hh-wolf")).animationName==="hh-v2-wolf-blocked"&&getComputedStyle(document.querySelector(".hh-wolf")).animationDuration==="10s"'),'Saved defense gives the werewolf a full ten-second window-side encounter');
  check(await evaluate('fixtureLedger.snapshot().household.stock["wolf-ward"]===0&&fixtureLedger.snapshot().household.event===null'),'A defended visit consumes exactly one set with no repair charge');
  await pause(6200);
  check(await evaluate('document.querySelector("#magicRoomHousehold").classList.contains("hh-animation-wolf-blocked")&&Number(getComputedStyle(document.querySelector(".hh-wolf")).opacity)>.2&&Number(getComputedStyle(document.querySelector(".hh-window-shield")).opacity)>.2'),'The window-side attempts are still visible after the old five-second cutoff');
  check(await evaluate('getComputedStyle(document.querySelector(".hh-claw-mark")).opacity==="0"&&JSON.stringify(fixtureLedger.snapshot().roomPositions)')===originalPositions,'A protected visit leaves no claw marks or furniture changes');
  const beforeHiddenCues=await evaluate('soundCalls.filter(kind=>["portal","ward-hit"].includes(kind)).length'),beforeHiddenStops=await evaluate('stoppedSoundCalls.length');
  await evaluate('Object.defineProperty(document,"hidden",{configurable:true,get:()=>true});document.dispatchEvent(new Event("visibilitychange"))');
  check(await evaluate('!document.querySelector("#magicRoomHousehold").className.includes("hh-animation-")&&stoppedSoundCalls.length>='+(beforeHiddenStops+1)),'Hiding the page cancels the long encounter and its shared sound');
  await evaluate('delete document.hidden;document.dispatchEvent(new Event("visibilitychange"));shop.openRoom()');await pause(200);
  check(await evaluate('!document.querySelector("#magicRoomHousehold").className.includes("hh-animation-")&&soundCalls.filter(kind=>["portal","ward-hit"].includes(kind)).length')===beforeHiddenCues,'Returning to the room never replays the canceled defended visit');
  // Earn actual care days in the synthetic ledger; never label a fixture as a
  // child response. New levels must change real visual behavior, not only text.
  for(const [care,expected,animation] of [[5,1,'hh-pet-familiar'],[15,2,'hh-pet-approach'],[30,3,'hh-pet-approach']]){
   await evaluate(`(async()=>{while(fixtureLedger.snapshot().household.pets.cat.careDays.length<${care}){testNow+=86400000;const day=fixtureLedger.today();await fixtureLedger.credit(1,'growth-'+day,{practiceDay:day});await fixtureLedger.buySupply('cat-food');await fixtureLedger.useSupply('cat-food','cat');}shop.openRoom();})()`);
   await evaluate('(()=>{const e=document.querySelector(".magic-room-cat");e.querySelector(".magic-room-hit-area").click();})()');await pause(500);
   check(await evaluate('document.querySelector(".magic-room-cat").dataset.careLevel')===String(expected),'Pet shows persistent care level '+expected);
   check(await evaluate('getComputedStyle(document.querySelector(".magic-room-cat")).animationName')===animation,'Care level '+expected+' has real computed motion');
   if(expected===3)check(await evaluate('getComputedStyle(document.querySelector(".magic-room-cat .hh-pet-growth-sky")).animationName')==='hh-pet-stars','Thirty care days reveal a real star-night layer');
  }
  await evaluate('shop.openCare()');await tap('#magicHouseholdBackup');const names=await until(async()=>{const names=await fsp.readdir(downloads);return names.some(name=>name.endsWith('.json'))?names:null;},'downloaded cottage backup');
  const backup=JSON.parse(await fsp.readFile(path.join(downloads,names.find(name=>name.endsWith('.json'))),'utf8'));check(backup.format==='hanzi-magic-cottage-backup'&&backup.ledger.events.includes('fixture-practice-1'),'Downloaded backup includes full committed coin deduplication history');
  check(backup.ledger.household.pets.cat.careDays.length===30,'Backup preserves cumulative care');
  check(backup.ledger.owned.filter(x=>x.itemId==="brass-floor-lamp").length===1,'Complete local backup preserves the independently purchased lamp exactly once');
  const scroller=await evaluate('(()=>{const e=document.querySelector(".magic-house-content"),r=e.getBoundingClientRect();e.scrollTop=0;return{x:r.x+r.width/2,from:r.bottom-50,to:r.top+60};})()');
  await touch('touchStart',scroller.x,scroller.from);for(let i=1;i<=12;i++){await touch('touchMove',scroller.x,scroller.from+(scroller.to-scroller.from)*i/12);await pause(15);}await touch('touchEnd');await pause(200);
  check(await evaluate('document.querySelector(".magic-house-content").scrollTop>80'),'Native touch can scroll the supplies shelf');
  check(await evaluate('document.querySelectorAll("#magicShopProducts .magic-product").length')===25,'All original permanent products remain and the independently sold lamp is appended as item twenty-five');
  holdArt=true;await send('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/?art-hung'});await until(()=>evaluate('location.search==="?art-hung"&&window.fixtureReady?Promise.resolve(fixtureReady).then(()=>document.querySelector("dialog").dataset.shopReady==="true"):false'),'hung fixture');
  await evaluate('shop.openRoom()');await until(()=>evaluate('!document.querySelector("#magicHouseholdRoomArtAlert").hidden'),'hanging image timer offers retry');
  check(heldArt.length>0,'Original image requests are still genuinely pending when slow retry appears');
  // The fixture compresses the eight-second timer to 120ms. A slow decoder
  // may legitimately show that alert before either healthy supply atlas has
  // finished loading. Wait for those real pixels, not for the generic alert.
  await until(()=>evaluate('cottage.classList.contains("household-care-ready")&&cottage.classList.contains("household-extra-ready")'),'two healthy supply atlases finish independently of the held sprite request');
  check(await evaluate('cottage.classList.contains("household-care-ready")&&cottage.classList.contains("household-extra-ready")&&!cottage.classList.contains("household-sprite-ready")'),'A hanging sprite atlas is tracked independently of the two ready supply atlases');
  await evaluate('shop.openCare()');
  check(await evaluate('getComputedStyle(document.querySelector("[data-supply-id=goblin-charm] .hh-supply-art")).opacity==="0"'),'Missing sprite pixels do not reveal the old goblin or a false ready icon');
  await tap('#magicHouseholdArtRetry');await until(()=>evaluate('cottage.classList.contains("household-care-ready")&&cottage.classList.contains("household-extra-ready")&&cottage.classList.contains("household-sprite-ready")'),'hung-image fresh attempt');
  holdArt=false;heldArt.splice(0).forEach(release=>release());await pause(200);
  check(await evaluate('document.querySelector("#magicHouseholdRoomArtAlert").hidden&&cottage.classList.contains("household-sprite-ready")'),'Late old sprite requests cannot undo successful fresh art');
  // Only the fourth artwork fails: ready supplies and sprites must not reveal
  // a natural wolf or falsely make the new visitor ready.
  artFail=true;failOnlyPath=WEREWOLF_ART;
  await send('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/?werewolf-failed'});
  await until(()=>evaluate('location.search==="?werewolf-failed"&&window.fixtureReady?Promise.resolve(fixtureReady).then(()=>document.querySelector("dialog").dataset.shopReady==="true"):false'),'werewolf-only failure fixture');
  await evaluate('shop.openRoom()');
  await until(()=>evaluate('cottage.classList.contains("household-care-ready")&&cottage.classList.contains("household-extra-ready")&&cottage.classList.contains("household-sprite-ready")&&!document.querySelector("#magicHouseholdRoomArtAlert").hidden'),'healthy three artworks and independent fourth failure');
  await until(()=>evaluate('cottage.classList.contains("household-werewolf-ready")&&cottage.classList.contains("cottage-v2-ready")&&cottage.classList.contains("cottage-dressings-ready")&&document.querySelector(".ccv2-cat-owner")'),'decoded fallback backdrop and legacy werewolf');
  await evaluate('document.querySelector("#magicRoomHousehold").dataset.event="wolf";document.querySelector("#magicRoomHousehold").dataset.phase="warning"');
  check(await evaluate('!cottage.classList.contains("cottage-werewolf-full-ready")&&getComputedStyle(document.querySelector(".hh-wolf")).backgroundImage.includes("household-werewolf-v1.webp")&&Number(getComputedStyle(document.querySelector(".hh-wolf")).opacity)>0'),'Missing full-body pixels retain the approved legacy werewolf while offering fresh retry');
  await tap('#magicHouseholdRoomArtRetry');
  await until(()=>evaluate('cottage.classList.contains("cottage-werewolf-full-ready")&&document.querySelector("#magicHouseholdRoomArtAlert").hidden'),'full-body werewolf fresh retry');
  check(await evaluate('getComputedStyle(document.querySelector(".hh-wolf")).backgroundImage.includes("household_art_retry=")'),'Werewolf retry replaces the actual rendered URL as well as its detached probe');
  artFail=false;failOnlyPath=null;holdArt=true;holdArtPath=WEREWOLF_ART;
  await send('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/?art-hung&werewolf'});
  await until(()=>evaluate('location.search==="?art-hung&werewolf"&&window.fixtureReady?Promise.resolve(fixtureReady).then(()=>document.querySelector("dialog").dataset.shopReady==="true"):false'),'hanging werewolf fixture');
  await evaluate('shop.openRoom()');
  await until(()=>evaluate('cottage.classList.contains("household-care-ready")&&cottage.classList.contains("household-extra-ready")&&cottage.classList.contains("household-sprite-ready")&&!document.querySelector("#magicHouseholdRoomArtAlert").hidden'),'fourth slow image is independently retryable');
  check(heldArt.length>0,'Werewolf request remains pending when its slow-load warning appears');
  const callsBeforeClose=await evaluate('soundCalls.length');await evaluate('cottage.close()');await pause(80);
  holdArt=false;heldArt.splice(0).forEach(release=>release());
  await until(()=>evaluate('cottage.classList.contains("cottage-werewolf-full-ready")'),'late werewolf successful decode');
  check(await evaluate('!cottage.open&&!document.querySelector("#magicRoomHousehold").className.includes("hh-animation-")&&soundCalls.length==='+callsBeforeClose),'A werewolf arriving after close cannot reopen the room or replay a visit or sound');
  assert.deepEqual(errors,[],'No browser script errors');console.log('magic-household-ui: '+checks+' real-browser checks passed; lazy art/retry, touch/scroll, atomic purchases/uses, events, exact room preservation, growth visuals and complete local backup.');
 }finally{socket?.close();browser.kill('SIGTERM');await new Promise(resolve=>{if(browser.exitCode!==null||browser.signalCode!==null)return resolve();browser.once('exit',resolve);setTimeout(resolve,2000).unref();});server.closeAllConnections?.();await new Promise(resolve=>server.close(resolve));await fsp.rm(profile,{recursive:true,force:true,maxRetries:8,retryDelay:100});}
})().catch(error=>{console.error(error);process.exitCode=1;});
