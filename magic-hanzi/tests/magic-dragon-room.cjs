'use strict';
// A fresh localhost-only profile exercises the real ledger and 15 practice days.
// Separate, clearly synthetic policy adapters verify presentation cancellation,
// reduced motion and image recovery without changing the completed real fixture.
// Default is the complete release check; focused modes are diagnostic only.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const { spawn } = require('node:child_process');
const { setTimeout: pause } = require('node:timers/promises');
const ROOT = path.resolve(__dirname, '..');
const output = process.env.DRAGON_ROOM_TEST_OUTPUT || path.join(ROOT,'../../cottage-paid-lamp-v5/qa/dragon');
const checks = [];
const chrome = [process.env.CHROME_BIN, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(file => file && fs.existsSync(file));
const fixture = "<!doctype html><html><head><script>if(location.search.includes('art-hung')){const originalSetTimeout=window.setTimeout;window.setTimeout=(fn,ms,...args)=>originalSetTimeout(fn,ms===8000?120:ms,...args)}</script><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><link rel=\"stylesheet\" href=\"/magic-shop.css\"><link rel=\"stylesheet\" href=\"/cottage-care-effects-v2.css\"><link rel=\"stylesheet\" href=\"/magic-dragon-room.css\"><style>*{box-sizing:border-box}html,body{height:100%;margin:0;overflow:hidden;background:#171e1b;color:#eee;font-family:Arial,sans-serif}body{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;padding:20px 10px}dialog{margin:auto}button{font:inherit}</style></head><body><dialog class=\"herb-cottage\"><h2 id=\"herbCottageName\">Room QA</h2><button id=\"herbCottageExit\">\u7ee7\u7eed\u63a2\u9669</button></dialog><script src=\"/magic-household.js\"></script><script src=\"/magic-dragon-policy.js\"></script><script src=\"/magic-shop-catalog.js\"></script><script src=\"/magic-shop-ledger.js\"></script><script src=\"/cottage-care-effects-v2.js\"></script><script src=\"/magic-dragon-room.js\"></script><script src=\"/magic-shop.js\"></script><script>\nwindow.testNow=Date.parse(localStorage.getItem('dragon-qa-today')||'2027-01-02T08:00:00Z');window.soundCalls=[];window.HanziGameFeedback={unlock(){},playStoryCue(x){soundCalls.push(x)},playHouseholdCue(x){soundCalls.push(x);return 100},stopStoryAudio(){},stopHouseholdAudio(){},preloadHouseholdAudio(){return Promise.resolve()}};\nfunction onTap(el,fn){let last=-Infinity;function fire(e){if(el.disabled||Date.now()-last<400)return;last=Date.now();fn(e)}el.addEventListener('pointerup',fire);el.addEventListener('click',fire)}\nwindow.fixtureReady=(async()=>{if(!localStorage.getItem('dragon-qa-seeded'))localStorage.setItem('hanzi-herbalist-wallet-v1','10000');window.fixtureLedger=HanziMagicShopLedger.create({window,now:()=>testNow});await fixtureLedger.ready();if(!localStorage.getItem('dragon-qa-seeded')){for(const i of HanziMagicShopCatalog.items)await fixtureLedger.purchase(i.id);await fixtureLedger.setRoomPosition('oak-desk',{x:.18,y:.72});await fixtureLedger.setRoomPosition('brass-floor-lamp',{x:.12,y:.70});await fixtureLedger.setRoomPosition('wizard-cat',{x:.92,y:.88});localStorage.setItem('dragon-qa-learning-sentinel','unchanged-learning');localStorage.setItem('dragon-qa-seeded','true');}const cottage=document.querySelector('dialog');document.getElementById('herbCottageExit').onclick=()=>cottage.close();window.fixtureShop=HanziMagicShop.create({document,cottage,ledger:fixtureLedger,catalog:HanziMagicShopCatalog,onTap});fixtureShop.openRoom();return true})();\nwindow.fixtureDay=async(day,practice)=>{testNow=Date.parse(day+'T08:00:00Z');localStorage.setItem('dragon-qa-today',new Date(testNow).toISOString());await fixtureLedger.refreshHousehold();if(practice)await fixtureLedger.credit(1,'dragon-qa-practice-'+day,{practiceDay:fixtureLedger.today()});fixtureShop.refresh();};\nwindow.fixtureProtected=()=>JSON.stringify({owned:fixtureLedger.snapshot().owned,positions:fixtureLedger.snapshot().roomPositions,places:fixtureLedger.snapshot().displayPlaces,learning:localStorage.getItem('dragon-qa-learning-sentinel')});\n</script></body></html>";
const presentationFixture = "<!doctype html><html><head><script>if(location.search.includes('art-hung')){const originalSetTimeout=window.setTimeout;window.setTimeout=(fn,ms,...args)=>originalSetTimeout(fn,ms===8000?120:ms,...args)}</script><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><link rel=\"stylesheet\" href=\"/magic-shop.css\"><link rel=\"stylesheet\" href=\"/cottage-care-effects-v2.css\"><link rel=\"stylesheet\" href=\"/magic-dragon-room.css\"><style>*{box-sizing:border-box}html,body{height:100%;margin:0;overflow:hidden;background:#171e1b;color:#eee;font-family:Arial,sans-serif}body{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;padding:20px 10px}dialog{margin:auto}button{font:inherit}</style><style>body{display:block;overflow:auto;position:static;height:auto}dialog{position:static;display:block;width:780px;max-width:96vw;padding:12px}.dragon-qa-layout{display:grid;grid-template-columns:380px 350px;gap:12px}.dragon-qa-layout .magic-room-stage{width:380px;max-width:100%;margin:0}.dragon-qa-layout #magicDragonPanel{height:1050px;overflow:auto;color:#eee}</style></head><body><dialog open class=\"herb-cottage magic-shop-enabled cottage-v4-ready\"><div class=\"dragon-qa-layout\"><div id=\"magicRoomStage\" class=\"magic-room-stage cottage-v4-ready\" style=\"--cottage-wall-room-art:url('/assets/shop/cottage-wall-room-v4.webp')\"><div class=\"magic-room-background\"></div></div><section id=\"magicDragonPanel\"></section></div></dialog><script src=\"/magic-dragon-policy.js\"></script><script src=\"/magic-dragon-room.js\"></script><script>\nwindow.presentationReady=(async()=>{const q=new URLSearchParams(location.search),type=q.get('type')||'ember',types=['ember','moon','moss'];let s=HanziMagicDragon.make();s.roundCounter=Math.max(0,types.indexOf(type));s=HanziMagicDragon.buyEgg(s,{today:'2027-04-01',balance:10000}).state;s=HanziMagicDragon.buySupply(s,'hellfire-kindling',{today:'2027-04-01',balance:10000}).state;for(let n=0;n<15;n++){const day=new Date(Date.parse('2027-04-01T00:00:00Z')+n*86400000).toISOString().slice(0,10),id=n<3?'hellfire-kindling':n<7?'sulfur-truffle':n<11?'moonlight-beetle':'storm-crystal';if(n>=3)s=HanziMagicDragon.buySupply(s,id,{today:day,balance:10000}).state;s=HanziMagicDragon.useSupply(s,id,{today:day,practiceToday:true}).state;}window.presentationState=s;window.presentationCues=[];window.presentationReleaseCalls=0;window.presentationLedger={dragonSummary:()=>HanziMagicDragon.summary(presentationState,{today:'2027-04-15',practiceToday:true}),releaseDragon:async op=>{if(window.presentationDelayRelease)await new Promise(resolve=>{window.finishPresentationRelease=resolve;});presentationReleaseCalls++;const r=HanziMagicDragon.release(presentationState,{today:'2027-04-15',operationId:op});if(r.changed)presentationState=r.state;return{...r.result,snapshot:{dragon:presentationState}};}};window.presentation=HanziMagicDragonRoom.create({document,cottage:document.querySelector('dialog'),ledger:presentationLedger,host:document.getElementById('magicDragonPanel'),onCue:x=>presentationCues.push(x)});presentation.render({opened:true,roomVisible:true});return true})();\n</script></body></html>";

function check(value, name, detail) { assert.ok(value, name + (detail ? ': ' + JSON.stringify(detail) : '')); checks.push({ name, detail }); console.log('PASS', name); }
async function until(action, name, timeout = 10000, interval = 35) { const stop = Date.now() + timeout; let last; while (Date.now() < stop) { last = await action(); if (last) return last; await pause(interval); } throw Error('Timeout: ' + name + ' ' + JSON.stringify(last)); }

async function run() {
  if (!chrome) { assert.ok(!process.argv.includes('--browser-required'), 'Chrome is required for touch tests'); console.log('SKIP magic-dragon-room: no Chrome'); return; }
  if (output) await fsp.mkdir(output, { recursive: true });
  const profile = await fsp.mkdtemp(path.join(os.tmpdir(), 'magic-dragon-room-'));
  let failDragonPath=null,holdDragonPath=null,heldDragonSuccess=false;const requested=[],heldDragon=[];
  const server=http.createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost'),pathname=decodeURIComponent(url.pathname);requested.push(req.url);res.setHeader('Cache-Control','no-store');
    if(failDragonPath&&pathname.endsWith('/'+failDragonPath)){res.writeHead(503);res.end('synthetic dragon art outage');return;}
    if(holdDragonPath&&pathname.endsWith('/'+holdDragonPath)&&!url.searchParams.has('dragon_art_retry')){heldDragon.push(async()=>{if(!res.destroyed){if(heldDragonSuccess){res.setHeader('Content-Type','image/webp');res.end(await fsp.readFile(path.resolve(ROOT,'.'+pathname)));}else{res.writeHead(503);res.end('obsolete dragon art failure');}}});return;}
    if(pathname==='/presentation'){res.setHeader('Content-Type','text/html;charset=utf-8');res.end(presentationFixture);return;}
    if (pathname === '/') { res.setHeader('Content-Type', 'text/html;charset=utf-8'); res.end(fixture); return; }
    if (pathname === '/peer') { res.setHeader('Content-Type', 'text/html'); res.end('<!doctype html><title>Independent synthetic ledger</title>'); return; }
    const target = path.resolve(ROOT, '.' + pathname);
    if (!target.startsWith(ROOT + path.sep)) { res.writeHead(403); res.end(); return; }
    try { const data = await fsp.readFile(target); res.setHeader('Content-Type', ({ '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp' })[path.extname(target)] || 'application/octet-stream'); res.end(data); }
    catch (_) { res.writeHead(404); res.end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = spawn(chrome, ['--headless=new', '--no-sandbox', '--disable-background-networking', '--disable-extensions', '--no-first-run', '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  let stderrTail = Buffer.alloc(0), spawnError;
  browser.stderr.on('data', chunk => { stderrTail = Buffer.from(Buffer.concat([stderrTail, chunk]).subarray(-4096)); });
  browser.once('error', cause => { spawnError = cause; });
  const startupDiagnostic = () => 'exit=' + browser.exitCode + ', signal=' + browser.signalCode
    + (spawnError ? ', spawn error=' + spawnError.message : '') + '\nChrome stderr tail (max 4096 bytes):\n' + stderrTail.toString('utf8');
  let socket;
  try {
    let port;
    try {
      port = await until(async () => {
        if (spawnError || browser.exitCode !== null || browser.signalCode !== null) throw Error('Fresh isolated Chrome exited before ready');
        try { return (await fsp.readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]; }
        catch (_) { return null; }
      }, 'fresh isolated Chrome within 30 seconds', 30000, 40);
    } catch (cause) { assert.fail(cause.message + '\n' + startupDiagnostic()); }
    const targets = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
    socket = new WebSocket(targets.find(target => target.type === 'page').webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { socket.addEventListener('open', resolve, { once: true }); socket.addEventListener('error', reject, { once: true }); });
    let sequence = 0;
    const pending = new Map(), errors = [];
    socket.addEventListener('message', event => {
      const message = JSON.parse(event.data);
      if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
      const action = pending.get(message.id); if (!action) return;
      pending.delete(message.id); if (message.error) action.reject(Error(message.error.message)); else action.resolve(message.result);
    });
    const send = (method, params = {}) => new Promise((resolve, reject) => { const id = ++sequence; pending.set(id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params })); });
    const evaluate = async expression => { const response = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true }); if (response.exceptionDetails) throw Error(response.exceptionDetails.exception?.description || response.exceptionDetails.text); return response.result.value; };
    const viewport = async (width, height) => { await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: true }); await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }); await pause(70); };
    const rect = selector => evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)throw Error('Missing '+${JSON.stringify(selector)});const r=e.getBoundingClientRect();return{x:r.x,y:r.y,width:r.width,height:r.height,cx:r.x+r.width/2,cy:r.y+r.height/2}})()`);
    const touch = (type, x, y) => send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' || type === 'touchCancel' ? [] : [{ x, y, id: 1, radiusX: 2, radiusY: 2, force: 1 }] });
    const tap=async selector=>{await evaluate('document.querySelector('+JSON.stringify(selector)+').scrollIntoView({block:"center"})');await pause(70);const r=await rect(selector);check(await evaluate('(()=>{const e=document.querySelector('+JSON.stringify(selector)+');return !e.disabled&&e.contains(document.elementFromPoint('+r.cx+','+r.cy+'))})()'),'Real touch reaches '+selector);await touch('touchStart',r.cx,r.cy);await touch('touchEnd');await pause(450);};
    const swipe = async (x, fromY, toY) => { await touch('touchStart', x, fromY); for (let step = 1; step <= 16; step++) { await touch('touchMove', x, fromY + (toY - fromY) * step / 16); await pause(15); } await touch('touchEnd'); await pause(240); };
    const scrollStore = async bottom => { for (let n = 0; n < 24; n++) { const s = await evaluate('(()=>{const e=document.querySelector(".magic-house-content"),r=e.getBoundingClientRect();return{top:e.scrollTop,max:e.scrollHeight-e.clientHeight,x:r.x+r.width/2,from:r.bottom-65,to:r.top+65}})()'); if (bottom ? s.top >= s.max - 4 : s.top <= 4) { await pause(450); return s; } await swipe(s.x, bottom ? s.from : s.to, bottom ? s.to : s.from); } throw Error('Native touch scrolling did not reach ' + (bottom ? 'bottom' : 'top')); };
    const screenshot = async name => { if (!output) return; const image = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false }); await fsp.writeFile(path.join(output, name + '.png'), Buffer.from(image.data, 'base64')); };
    const logicOnly=process.argv.includes('--logic-only'),presentationOnly=process.argv.includes('--presentation-only');
    assert.ok(!(logicOnly&&presentationOnly),'Choose one focused QA mode');
    let balanceBefore=null,balanceAdult=null,memory=null;
    await send('Page.enable');await send('Runtime.enable');
    await viewport(820,1180);
    const initialize=async route=>{await send('Page.navigate',{url:origin+route});await until(()=>evaluate('window.fixtureReady?Promise.resolve(fixtureReady).then(()=>document.querySelector("dialog").dataset.shopReady==="true"):false'),'real synthetic ledger fixture',20000);await until(()=>evaluate('document.querySelector("dialog").classList.contains("cottage-v4-ready")'),'cottage V4 loaded',20000);};
    const panelOpen=async()=>{await evaluate('fixtureShop.openRoom()');await tap('#magicDragonRoomEntry');await until(()=>evaluate('!document.getElementById("magicDragonPanel").hidden&&document.querySelector("#magicDragonPanel .mdr-current")'),'actual dragon room panel');};
    const read=()=>evaluate('fixtureLedger.dragonSummary()');
    const day=async(index,practice)=>{const date=new Date(Date.parse('2027-04-01T00:00:00Z')+index*86400000).toISOString().slice(0,10);await evaluate('fixtureDay('+JSON.stringify(date)+','+Boolean(practice)+')');return date;};
    const panelShot=async name=>{await evaluate('document.querySelector("#magicDragonPanel .mdr-current")?.scrollIntoView({block:"start"})');await pause(100);await screenshot(name);};
    const stageShot=async name=>{await evaluate('document.getElementById("magicRoomStage").scrollIntoView({block:"center"})');await pause(100);const r=await rect('#magicRoomStage');const shot=await send('Page.captureScreenshot',{format:'png',clip:{x:r.x,y:r.y,width:r.width,height:r.height,scale:2}});await fsp.writeFile(path.join(output,name+'.png'),Buffer.from(shot.data,'base64'));};
    const waitPanelArt=async()=>{if(logicOnly)return;await until(()=>evaluate('!document.querySelector("#magicDragonPanel .mdr-panel-stage .mdr-art-placeholder")&&!document.querySelector("#magicDragonPanel .mdr-supply-image .mdr-art-placeholder")'),'actual dragon artwork decoded',20000);};
    const care=async id=>{await evaluate('window.previousDragonUseButton=document.querySelector('+JSON.stringify('[data-dragon-use="'+id+'"]')+')');await tap('[data-dragon-use="'+id+'"]');await until(()=>evaluate('document.getElementById("magicDragonPanel").dataset.dragonBusy==="false"'),'care transaction complete');};
    const buyFood=async(id,price)=>{const before=(await read()).stock[id]||0,balance=await evaluate('fixtureLedger.snapshot().balance');await tap('[data-dragon-buy="'+id+'"]');await until(async()=>((await read()).stock[id]||0)===before+1,'supply enters stock');check(await evaluate('fixtureLedger.snapshot().balance')===balance-price,'Buying '+id+' charges its displayed price exactly once');};
    if(!presentationOnly){
    await initialize('/');
    check(await evaluate('HanziMagicShopCatalog.items.length===25&&document.querySelectorAll(".magic-room-item").length===25'),'All 25 furniture items remain available with dragon integration');
    const protectedBefore=await evaluate('fixtureProtected()');
    balanceBefore=await evaluate('fixtureLedger.snapshot().balance');
    check(await evaluate('fixtureLedger.snapshot().dragon===null'),'An old ledger has no dragon record or free egg');
    check(!(await read()).active,'Entering the cottage does not give a dragon');
    const initialRevision=await evaluate('fixtureLedger.snapshot().revision');
    await panelOpen();
    check(await evaluate('fixtureLedger.snapshot().revision')===initialRevision,'Opening the dragon panel alone never writes or migrates the legacy ledger');
    check(await evaluate('document.getElementById("magicDragonBuyEgg").textContent.includes("60")'),'The next egg has a clear 60-coin purchase action');
    check((await read()).nextEgg.type==='ember'&&(await read()).nextEgg.price===60,'The first egg type and fixed price are visible before purchase');
    await evaluate('fixtureShop.openShop()');await tap('#magicDragonShopEntry');
    check(await evaluate('!document.getElementById("magicDragonPanel").hidden'),'The shop provides a second reachable dragon entrance');
    await waitPanelArt();await panelShot('dragon_00_before_purchase');
    await tap('#magicDragonBuyEgg');await until(async()=>Boolean((await read()).active),'egg purchase committed');
    check(await evaluate('fixtureLedger.snapshot().balance')===balanceBefore-60,'The first egg deducts exactly 60 coins');
    check((await read()).active.stage==='egg'&&(await read()).active.hatchCount===0,'A purchased egg starts with zero incubation days');
    check(await evaluate('!document.querySelector("#magicDragonPanel #magicDragonBuyEgg")&&!document.querySelector("#magicDragonRelease")'),'Only one dragon is active and an unhatched egg has no release action');
    await tap('#magicDragonName');await evaluate('document.getElementById("magicDragonName").value=""');await send('Input.insertText',{text:'\u661f\u70ec'});await tap('#magicDragonNameSave');
    check((await read()).active.name==='\u661f\u70ec','A real typed dragon name is saved');
    await buyFood('hellfire-kindling',20);
    check(await evaluate('document.querySelector("[data-dragon-use=hellfire-kindling]").disabled'),'Opening and purchasing alone do not count as a practice day');
    const beforeOffline=await evaluate('JSON.stringify({dragon:fixtureLedger.snapshot().dragon,balance:fixtureLedger.snapshot().balance})');
    await day(0,false);await panelOpen();
    check(await evaluate('JSON.stringify({dragon:fixtureLedger.snapshot().dragon,balance:fixtureLedger.snapshot().balance})')===beforeOffline,'Months offline cause no food loss, growth, penalty or coin charge');
    await day(0,true);await panelOpen();await care('hellfire-kindling');
    check((await read()).active.hatchCount===1&&(await read()).active.fireReady&&(await read()).stock['hellfire-kindling']===0,'The first real practice day lights one purchased fire for the entire incubation');
    check(await evaluate('document.querySelector("[data-dragon-buy=hellfire-kindling]").disabled'),'The one activated fire cannot be accidentally bought again during this incubation');
    const repeatBefore=await evaluate('JSON.stringify(fixtureLedger.snapshot().dragon)');await evaluate('previousDragonUseButton.click()');await pause(150);
    check(await evaluate('JSON.stringify(fixtureLedger.snapshot().dragon)')===repeatBefore,'A stale repeated care click cannot use another day or serving');
    await waitPanelArt();await panelShot('dragon_01_warm_egg');
    await day(1,true);await panelOpen();await care('hellfire-kindling');
    check((await read()).active.hatchCount===2&&(await read()).stock['hellfire-kindling']===0,'The second day reuses the same fire without buying or consuming another');
    await waitPanelArt();await panelShot('dragon_02_cracked_egg');
    await day(2,true);await panelOpen();await care('hellfire-kindling');
    check((await read()).active.stage==='hatchling'&&(await read()).active.hatchCount===3&&(await read()).active.feedCount===0,'The third different practice day hatches the dragon with zero feeding days');
    check((await read()).active.caredToday&&!(await read()).active.canCare&&await evaluate('[...document.querySelectorAll("[data-dragon-use]")].every(n=>n.disabled)'),'Hatching day cannot also count as the first feeding day');
    await waitPanelArt();await pause(logicOnly?80:4600);await panelShot('dragon_03_hatched');
    const hatchId=(await read()).active.id;await send('Page.reload');
    await until(()=>evaluate('window.fixtureReady?Promise.resolve(fixtureReady).then(()=>document.querySelector("dialog").dataset.shopReady==="true"):false'),'reload after hatching',20000);
    await panelOpen();check((await read()).active.id===hatchId&&(await read()).active.hatchCount===3&&(await read()).active.feedCount===0,'Reload restores the real hatched dragon and all accumulated days');
    const foods=['sulfur-truffle','obsidian-grapes','sulfur-truffle','obsidian-grapes','moonlight-beetle','lava-snail','moonlight-beetle','lava-snail','storm-crystal','meteor-fragment','storm-crystal','meteor-fragment'];
    for(let n=1;n<=12;n++){
      const id=foods[n-1],price=n<=4?8:n<=8?10:12;await day(n+2,true);await panelOpen();await buyFood(id,price);await care(id);
      const s=await read(),expected=n<4?'hatchling':n<8?'juvenile':n<12?'growing':'adult';
      check(s.active.feedCount===n&&s.active.stage===expected,'Feeding day '+n+' reaches the correct committed growth stage');
      check(s.active.caredToday&&!s.active.canCare&&s.stock[id]===0,'Feeding day '+n+' consumes one serving and prevents a second care');
      if(n===1&&!logicOnly){await waitPanelArt();await pause(1200);await panelShot('dragon_feed_mid');}
      if([4,8,12].includes(n)){await waitPanelArt();await pause(logicOnly?80:4900);await panelShot('dragon_growth_'+n);}
    }
    const adult=await read();
    check(adult.active.stage==='adult'&&adult.active.hatchDays.length+adult.active.feedDays.length===15,'Adulthood requires exactly three incubation days and twelve feeding days');
    balanceAdult=await evaluate('fixtureLedger.snapshot().balance');
    check(balanceBefore+15-balanceAdult===200,'A full round costs exactly 200 coins after accounting for its 15 real practice rewards');
    check(await evaluate('fixtureProtected()')===protectedBefore,'All original furniture, stored positions, display choices and learning sentinel remain exact');
    await evaluate('fixtureShop.openRoom()');
    await until(()=>evaluate('document.querySelector(".mdr-outside-window[data-dragon-stage=adult]")'),'adult outside the room');
    if(!logicOnly)await until(()=>evaluate('document.querySelector(".mdr-outside-window .mdr-dragon-art.mdr-art")'),'adult painted atlas visible',20000);
    check(await evaluate('(()=>{const n=document.querySelector(".mdr-outside-window"),r=n.getBoundingClientRect(),s=document.getElementById("magicRoomStage").getBoundingClientRect(),a=getComputedStyle(n);return r.left>s.left+s.width*.4&&r.right<s.right&&r.top<s.top+s.height*.3&&r.bottom<s.top+s.height*.5&&a.overflow==="hidden"&&a.clipPath.startsWith("polygon(")&&document.querySelector(".mdr-interior-layer").hidden;})()'),'The adult is clipped outside the glass instead of occupying the central floor');
    await stageShot('dragon_adult_outside_cottage');
    const beforeIdle=await evaluate('JSON.stringify({dragon:fixtureLedger.snapshot().dragon,balance:fixtureLedger.snapshot().balance})');await pause(150);
    check(await evaluate('JSON.stringify({dragon:fixtureLedger.snapshot().dragon,balance:fixtureLedger.snapshot().balance})')===beforeIdle,'An adult remains with the family until an explicit release');
    await panelOpen();await waitPanelArt();await tap('#magicDragonRelease');
    await until(async()=>!(await read()).active&&(await read()).memories.length===1,'explicit release committed once');
    check(await evaluate('fixtureLedger.snapshot().balance')===balanceAdult,'Release charges and refunds no coins');
    if(!logicOnly){
    check(await evaluate('document.getElementById("magicDragonPanel").dataset.dragonEffect==="dragon-release"&&Boolean(document.querySelector("#magicDragonPanel .mdr-release-nuzzle"))'),'Committed release keeps the dragon present for its farewell animation');
    await pause(650);await panelShot('dragon_release_01_nuzzle');await pause(2800);
    const flight1=await evaluate('(()=>{const n=document.querySelector("#magicDragonPanel .mdr-flight");if(!n)return null;const s=getComputedStyle(n);return{scale:Number(s.scale),translate:s.translate,opacity:Number(s.opacity),animation:s.animationName}})()');
    check(flight1&&flight1.opacity>.5&&flight1.scale>.3&&flight1.animation==='mdr-flight-path','The released dragon starts a visible moving flight before disappearing',flight1);
    await panelShot('dragon_release_02_flight');await pause(2100);
    const flight2=await evaluate('(()=>{const n=document.querySelector("#magicDragonPanel .mdr-flight");if(!n)return null;const s=getComputedStyle(n);return{scale:Number(s.scale),translate:s.translate,opacity:Number(s.opacity)}})()');
    check(flight2&&flight2.scale<flight1.scale&&flight2.translate!==flight1.translate,'The farewell flight continuously recedes in depth instead of swapping off',flight2);
    await until(()=>evaluate('!document.getElementById("magicDragonPanel").dataset.dragonEffect&&!document.querySelector("#magicDragonPanel .mdr-flight")'),'natural farewell finish',5000);
    }
    memory=(await read()).memories[0];
    check(memory.name==='\u661f\u70ec'&&memory.releasedDay==='2027-04-15'&&memory.hatchedDay==='2027-04-03'&&Boolean(memory.scale),'The memorial preserves the real name, dates and scale from this round');
    await tap('[data-dragon-memory="0"]');check(await evaluate('document.querySelector(".mdr-memory-detail").textContent.includes("2027-04-15")'),'The saved memorial can be opened after the dragon has left');
    check((await read()).nextEgg.type==='moon'&&await evaluate('Boolean(document.getElementById("magicDragonBuyEgg"))'),'After release a visibly different next egg becomes available for a new paid round');
    await panelShot('dragon_memorial_and_next_egg');
    check(await evaluate('fixtureProtected()')===protectedBefore,'The completed dragon story still preserves all 25 furniture and learning evidence');
    await tap('#magicDragonBuyEgg');await until(async()=>(await read()).active?.type==='moon','second paid egg purchased');
    check(await evaluate('fixtureLedger.snapshot().balance')===balanceAdult-60&&(await read()).memories.length===1,'A second round starts only after another explicit 60-coin purchase and keeps the first memorial');
    check(!(await read()).active.canCare,'Starting another round never resets the one-care-per-practice-day limit');
    await waitPanelArt();await panelShot('dragon_round2_moon_egg');
    }
    if(!logicOnly){
      const openPresentation=async query=>{await send('Page.navigate',{url:origin+'/presentation'+query});await until(()=>evaluate('window.presentationReady?Promise.resolve(presentationReady):false'),'pure presentation fixture');};
      const waitPresentationArt=()=>until(()=>evaluate('presentation.getArtStatus().ready'),'all actual presentation art decoded',20000);
      for(const type of ['ember','moon','moss']){await openPresentation('?type='+type);await waitPresentationArt();check(await evaluate('getComputedStyle(document.querySelector("#magicDragonPanel .mdr-dragon-art")).backgroundImage.includes('+JSON.stringify('dragon-'+type+'-atlas-v1.webp')+')'),'The '+type+' dragon uses its own painted atlas');await panelShot('dragon_type_'+type);}
      await openPresentation('?type=ember');await waitPresentationArt();
      await evaluate('presentation.play("dragon-release",presentationLedger.dragonSummary().active)');await pause(3000);await evaluate('presentation.pause()');await evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
      const paused=await evaluate('(()=>{const s=getComputedStyle(document.querySelector("#magicDragonPanel .mdr-flight"));return[s.translate,s.scale,s.opacity]})()');await pause(350);
      const pausedLater=await evaluate('(()=>{const s=getComputedStyle(document.querySelector("#magicDragonPanel .mdr-flight"));return[s.translate,s.scale,s.opacity]})()');
      check(JSON.stringify(pausedLater)===JSON.stringify(paused),'Presentation pause freezes the actual flight and elapsed finish timer',{paused,pausedLater});
      await evaluate('presentation.resume()');await pause(350);
      const resumed=await evaluate('(()=>{const s=getComputedStyle(document.querySelector("#magicDragonPanel .mdr-flight"));return[s.translate,s.scale,s.opacity]})()');
      check(JSON.stringify(resumed)!==JSON.stringify(paused)&&await evaluate('!document.getElementById("magicRoomStage").classList.contains("mdr-paused")'),'Presentation resumes the moving flight without replaying a ledger operation');
      await openPresentation('?type=ember');await waitPresentationArt();await tap('#magicDragonRelease');
      await evaluate('Object.defineProperty(document,"hidden",{configurable:true,get:()=>true});document.dispatchEvent(new Event("visibilitychange"))');
      check(await evaluate('!document.getElementById("magicDragonPanel").dataset.dragonEffect&&!document.querySelector(".mdr-release-layer .mdr-flight")&&presentationLedger.dragonSummary().memories.length===1&&presentationReleaseCalls===1'),'Hiding the page cancels farewell presentation without undoing its committed release');
      const cuesBeforeReturn=await evaluate('presentationCues.length');await evaluate('delete document.hidden;document.dispatchEvent(new Event("visibilitychange"))');await pause(150);
      check(await evaluate('!document.getElementById("magicDragonPanel").dataset.dragonEffect&&!document.querySelector("#magicDragonPanel .mdr-flight")&&presentationCues.length==='+cuesBeforeReturn),'Returning to the page never replays a canceled farewell or sound');
      await openPresentation('?type=ember');await waitPresentationArt();await evaluate('window.presentationDelayRelease=true');const pendingCues=await evaluate('presentationCues.length');await tap('#magicDragonRelease');await evaluate('presentation.pause();finishPresentationRelease()');
      await until(()=>evaluate('presentationLedger.dragonSummary().memories.length===1'),'delayed release commits while paused');
      check(await evaluate('!document.getElementById("magicDragonPanel").dataset.dragonEffect&&presentationCues.length==='+pendingCues),'Pausing during an awaited transaction prevents a late animation or sound after the save');
      await evaluate('presentation.resume()');await pause(150);check(await evaluate('!document.getElementById("magicDragonPanel").dataset.dragonEffect&&presentationReleaseCalls===1&&presentationCues.length==='+pendingCues),'Resuming never replays an operation that completed while presentation was paused');
      await openPresentation('?type=ember');await waitPresentationArt();await evaluate('window.presentationDelayRelease=true');const leftCues=await evaluate('presentationCues.length');await tap('#magicDragonRelease');await evaluate('presentation.render({opened:false,roomVisible:true});finishPresentationRelease()');
      await until(()=>evaluate('presentationLedger.dragonSummary().memories.length===1'),'delayed release commits after leaving its panel');
      check(await evaluate('!document.getElementById("magicDragonPanel").dataset.dragonEffect&&presentationCues.length==='+leftCues+'&&presentationReleaseCalls===1'),'Leaving the panel during an awaited save never starts a late room animation or sound');
      await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});await openPresentation('?type=moon');await waitPresentationArt();
      const releaseAt=Date.now();await tap('#magicDragonRelease');await until(()=>evaluate('!document.getElementById("magicDragonPanel").dataset.dragonEffect'),'reduced-motion farewell completion',1800);
      check(Date.now()-releaseAt<1700&&await evaluate('presentationLedger.dragonSummary().memories.length===1'),'Reduced-motion mode preserves release results within the shortened presentation window');
      await send('Emulation.setEmulatedMedia',{features:[]});
      failDragonPath='dragon-ember-atlas-v1.webp';await openPresentation('?type=ember');
      await until(()=>evaluate('!document.getElementById("magicDragonArtAlert").hidden'),'explicit dragon art failure status');
      const artFailureState=await evaluate('JSON.stringify(presentationState)');
      check(await evaluate('Boolean(document.querySelector("#magicDragonPanel .mdr-dragon-art.mdr-art-placeholder"))&&!document.getElementById("magicDragonRoomArtRetry").hidden'),'Missing dragon art gives a visible placeholder and working retry entry');
      failDragonPath=null;await tap('#magicDragonArtRetry');await waitPresentationArt();
      check(await evaluate('JSON.stringify(presentationState)')===artFailureState,'Art failure and retry leave every growth day, purchase and memorial unchanged');
      failDragonPath='dragon-release-props-v1.webp';await openPresentation('?type=ember');await until(()=>evaluate('!document.getElementById("magicDragonArtAlert").hidden'),'missing release props before committed release');
      await tap('#magicDragonRelease');check(await evaluate('presentationLedger.dragonSummary().memories.length===1&&!presentationLedger.dragonSummary().active&&!document.getElementById("magicDragonPanel").dataset.dragonEffect'),'A release saved during missing artwork keeps the memorial and clearly skips an incomplete visual');
      const savedMissingRelease=await evaluate('JSON.stringify(presentationState)');failDragonPath=null;await tap('#magicDragonArtRetry');await waitPresentationArt();await tap('[data-dragon-memory="0"]');await tap('#magicDragonReplayRelease');
      check(await evaluate('document.getElementById("magicDragonPanel").dataset.dragonEffect==="dragon-release"&&presentationReleaseCalls===1&&JSON.stringify(presentationState)==='+JSON.stringify(savedMissingRelease)),'After art recovers the memorial replays farewell without another release or ledger write');
      await evaluate('presentation.stop()');
      heldDragonSuccess=true;holdDragonPath='dragon-moon-atlas-v1.webp';await openPresentation('?type=moon&art-hung');await until(()=>evaluate('!document.getElementById("magicDragonArtAlert").hidden'),'pending atlas during name draft');
      const draftBefore=await evaluate('JSON.stringify(presentationState)');await tap('#magicDragonName');await evaluate('document.getElementById("magicDragonName").value=""');await send('Input.insertText',{text:'\u6668\u9cde'});
      holdDragonPath=null;await Promise.all(heldDragon.splice(0).map(release=>release()));await waitPresentationArt();
      check(await evaluate('document.getElementById("magicDragonName").value==="\u6668\u9cde"&&document.activeElement===document.getElementById("magicDragonName")&&JSON.stringify(presentationState)==='+JSON.stringify(draftBefore)),'Late artwork repaint preserves an unsaved name draft and its input focus without writing a name');
      heldDragonSuccess=false;
      holdDragonPath='dragon-ember-atlas-v1.webp';await openPresentation('?type=ember&art-hung');await until(()=>evaluate('!document.getElementById("magicDragonArtAlert").hidden'),'slow dragon image retry');
      check(heldDragon.length>0,'The slow-art test genuinely keeps an old dragon request pending');
      await tap('#magicDragonArtRetry');await waitPresentationArt();holdDragonPath=null;heldDragon.splice(0).forEach(release=>release());await pause(180);
      check(await evaluate('presentation.getArtStatus().ready&&document.getElementById("magicDragonArtAlert").hidden&&getComputedStyle(document.querySelector("#magicDragonPanel .mdr-dragon-art")).backgroundImage.includes("dragon_art_retry")'),'An obsolete failed image cannot replace the successful new atlas or revive failure status');
      holdDragonPath='dragon-moss-atlas-v1.webp';await openPresentation('?type=moss&art-hung');await until(()=>evaluate('!document.getElementById("magicDragonArtAlert").hidden'),'pending art before closing');
      const closedState=await evaluate('JSON.stringify(presentationState)');await evaluate('presentation.render({opened:false,roomVisible:false})');holdDragonPath=null;heldDragon.splice(0).forEach(release=>release());await pause(180);
      check(await evaluate('document.querySelector(".mdr-exterior-layer").hidden&&!document.querySelector(".mdr-release-layer .mdr-flight")&&JSON.stringify(presentationState)==='+JSON.stringify(closedState)),'Closing during a pending image leaves the room hidden and does not change dragon data');
    }
    check(errors.length===0,'No browser exceptions',errors);
    await fsp.writeFile(path.join(output,logicOnly?'dragon-room-logic-report.json':presentationOnly?'dragon-room-presentation-report.json':'dragon-room-report.json'),JSON.stringify({passed:true,logicOnly,presentationOnly,checks,balanceBefore,balanceAdult,roundCost:balanceBefore===null?null:balanceBefore+15-balanceAdult,memory,requested},null,2));

  } finally {
    socket?.close(); browser.kill('SIGTERM');
    await new Promise(resolve => { if (browser.exitCode !== null || browser.signalCode !== null) resolve(); else { browser.once('exit', resolve); setTimeout(resolve, 2000).unref(); } });
    server.closeAllConnections?.();
    await new Promise(resolve => server.close(resolve));
    await fsp.rm(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 100 });
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
