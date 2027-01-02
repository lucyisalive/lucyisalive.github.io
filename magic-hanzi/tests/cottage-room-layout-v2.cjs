'use strict';
// A fresh, local-only Chrome profile. Real CDP touch gestures exercise the page's
// document touchmove lock; programmatic scrollTop/wheel cannot prove this path.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const { spawn } = require('node:child_process');
const { setTimeout: pause } = require('node:timers/promises');
const ROOT = path.resolve(__dirname, '..');
const output = process.env.SHOP_ROOM_TEST_OUTPUT || path.join(ROOT,'work/cottage-overhaul-v2/checks');
const checks = [];
const chrome = [process.env.CHROME_BIN, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(file => file && fs.existsSync(file));
const fixture = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/magic-shop.css"><link rel="stylesheet" href="/cottage-care-effects-v2.css"><style>*{box-sizing:border-box}html,body{height:100%;margin:0;overflow:hidden;background:#171e1b;color:#eee;font-family:Arial,sans-serif}body{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;padding:20px 10px}dialog{margin:auto}button{font:inherit}</style></head><body><dialog class="herb-cottage"><h2 id="herbCottageName">巫师房间</h2><button id="herbCottageExit">继续探险</button></dialog><script src="/magic-shop-catalog.js"></script><script src="/magic-household.js"></script><script src="/cottage-care-effects-v2.js"></script><script src="/magic-shop.js"></script><script>
window.fixtureReady=(async()=>{const day='2027-01-02',h=HanziMagicHousehold.make(day);h.practiceDays=[day];window.fixtureState={balance:2000,owned:HanziMagicShopCatalog.items.filter(i=>i.id!=='brass-floor-lamp').map(i=>i.id),roomPositions:{},displayPlaces:{},household:h,ready:true,error:null};window.fixtureWrites=0;window.fixtureLedger={snapshot:()=>JSON.parse(JSON.stringify(fixtureState)),today:()=>day,ready:async()=>JSON.parse(JSON.stringify(fixtureState)),subscribe:()=>()=>{},refreshHousehold:async()=>({ok:true}),buySupply:async()=>({ok:false}),useSupply:async()=>({ok:false}),setRoomPosition:async()=>{fixtureWrites++;return {ok:false}},setDisplayPlace:async()=>{fixtureWrites++;return {ok:false}}};const cottage=document.querySelector('dialog');document.getElementById('herbCottageExit').onclick=()=>cottage.close();window.fixtureShop=HanziMagicShop.create({document,cottage,ledger:fixtureLedger,catalog:HanziMagicShopCatalog});return true})()</script></body></html>`;

function check(value, name, detail) { assert.ok(value, name + (detail ? ': ' + JSON.stringify(detail) : '')); checks.push({ name, detail }); console.log('PASS', name); }
async function until(action, name, timeout = 10000, interval = 35) { const stop = Date.now() + timeout; let last; while (Date.now() < stop) { last = await action(); if (last) return last; await pause(interval); } throw Error('Timeout: ' + name + ' ' + JSON.stringify(last)); }

async function run() {
  if (!chrome) { assert.ok(!process.argv.includes('--browser-required'), 'Chrome is required for touch tests'); console.log('SKIP magic-shop-room-input: no Chrome'); return; }
  if (output) await fsp.mkdir(output, { recursive: true });
  const profile = await fsp.mkdtemp(path.join(os.tmpdir(), 'magic-shop-input-'));
  let failRoom=true, failChair=false; const requested=[];
  const server = http.createServer(async (req, res) => {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); requested.push(req.url);
    // This is the retained V3 regression. Explicitly fail the V4 atomic set so
    // its assertions keep exercising the original 24-item supported fallback.
    // Let the props probe succeed so the new paid lamp can also work in V3.
    if (/\/cottage-wall-(room|furniture|desk)-v4\.webp$/.test(pathname)) {res.writeHead(503);res.end();return;}
    if (pathname.endsWith('/cottage-room-v2.webp') && failRoom) {res.writeHead(503);res.end();return;}
    if (pathname.endsWith('/cottage-chair-back-v3.webp') && failChair) {res.writeHead(503);res.end();return;}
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
    const tap = async selector => { const r = await rect(selector); check(await evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});return e.contains(document.elementFromPoint(${r.cx},${r.cy}))})()`), 'touch reaches ' + selector); await touch('touchStart', r.cx, r.cy); await touch('touchEnd'); await pause(450); };
    const swipe = async (x, fromY, toY) => { await touch('touchStart', x, fromY); for (let step = 1; step <= 16; step++) { await touch('touchMove', x, fromY + (toY - fromY) * step / 16); await pause(15); } await touch('touchEnd'); await pause(240); };
    const scrollStore = async bottom => { for (let n = 0; n < 24; n++) { const s = await evaluate('(()=>{const e=document.querySelector(".magic-house-content"),r=e.getBoundingClientRect();return{top:e.scrollTop,max:e.scrollHeight-e.clientHeight,x:r.x+r.width/2,from:r.bottom-65,to:r.top+65}})()'); if (bottom ? s.top >= s.max - 4 : s.top <= 4) { await pause(450); return s; } await swipe(s.x, bottom ? s.from : s.to, bottom ? s.to : s.from); } throw Error('Native touch scrolling did not reach ' + (bottom ? 'bottom' : 'top')); };
    const screenshot = async name => { if (!output) return; const image = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false }); await fsp.writeFile(path.join(output, name + '.png'), Buffer.from(image.data, 'base64')); };
    await send('Page.enable'); await send('Runtime.enable');
    await viewport(820, 1180);
    await send('Page.navigate', { url: origin });
    await until(() => evaluate('window.fixtureReady ? Promise.resolve(fixtureReady).then(()=>document.querySelector("dialog").dataset.shopReady==="true") : false'), 'shop initialized');
    check(!requested.some(x=>/cottage-(room|room-dressed|werewolf-full|cat-poses|care-props)-v2|cottage-chair-back-v3/.test(x)),'New room and rear-chair assets are deferred until the room is opened');
    const ledgerBefore=await evaluate('JSON.stringify(fixtureState)');
    await evaluate('fixtureShop.openRoom()');
    await until(()=>evaluate('!document.getElementById("magicHouseholdRoomArtAlert").hidden'),'failed art offers retry');
    check(await evaluate('!document.querySelector("dialog").classList.contains("cottage-v2-ready")'),'Failed backdrop keeps the old layout and background');
    failRoom=false;
    await evaluate('fixtureShop.openRoom()');
    await until(()=>evaluate('document.querySelector("dialog").classList.contains("cottage-v2-ready")&&document.querySelector("dialog").classList.contains("cottage-dressings-ready")&&document.querySelector("dialog").classList.contains("cottage-chair-back-ready")&&document.querySelector(".ccv2-cat-owner")'),'new painted room, rear-facing chair and cat');
    await pause(200);
    check(await evaluate('document.querySelectorAll(".magic-room-item").length===24&&new Set([...document.querySelectorAll(".magic-room-item")].map(n=>n.dataset.itemId)).size===24'),'All 24 owned objects are visible exactly once');
    check(await evaluate('document.getElementById("magicRoomStage").classList.contains("ccv2-active")'),'New animation module receives room readiness and the real household summary');
    check(await evaluate('JSON.stringify(fixtureState)==='+JSON.stringify(ledgerBefore)+'&&fixtureWrites===0'),'Loading and arranging defaults leave the ledger, inventory and saved positions untouched');
    const placements=await evaluate('Array.from(document.querySelectorAll(".magic-room-item")).map(n=>({id:n.dataset.itemId,x:Number(n.dataset.roomX),y:Number(n.dataset.roomY),foot:Number(n.dataset.roomContactY),support:n.dataset.roomSupport,w:Number(n.style.getPropertyValue("--room-w")),h:Number(n.style.getPropertyValue("--room-h"))}))');
    const composition=await evaluate(`(()=>{const stage=document.getElementById('magicRoomStage'),r=stage.getBoundingClientRect(),items={};for(const n of stage.querySelectorAll('.magic-room-item')){const b=n.getBoundingClientRect(),s=getComputedStyle(n),hx=parseFloat(s.getPropertyValue('--hit-x'))/100,hy=parseFloat(s.getPropertyValue('--hit-y'))/100,hw=parseFloat(s.getPropertyValue('--hit-w'))/100,hh=parseFloat(s.getPropertyValue('--hit-h'))/100;items[n.dataset.effect]={x:Number(n.dataset.roomX),foot:Number(n.dataset.roomContactY),left:(b.left+(hx-hw/2)*b.width-r.left)/r.width,right:(b.left+(hx+hw/2)*b.width-r.left)/r.width,top:(b.top+(hy-hh/2)*b.height-r.top)/r.height,bottom:(b.top+(hy+hh/2)*b.height-r.top)/r.height};}const n=stage.querySelector('.ccv2-bowl-empty'),b=n.getBoundingClientRect();return{items,bowl:{left:(b.left-r.left)/r.width,right:(b.right-r.left)/r.width,top:(b.top-r.top)/r.height,bottom:(b.bottom-r.top)/r.height,opacity:Number(getComputedStyle(n).opacity)}};})()`);
    const {runes:desk,chair,rug,moon:teaTable,cushion:armchair,cat}=composition.items;
    check(Math.abs(chair.x-desk.x)<.05&&chair.foot>desk.foot+.02&&chair.foot<desk.foot+.13,'Rear-facing writing chair belongs to the desk axis and pulls out in front of it', {desk,chair});
    check(rug.left>Math.max(desk.right,chair.right)+.03,'Painted rug has a clear floor gap from the writing desk and chair');
    check(Math.abs(teaTable.x-rug.x)<(rug.right-rug.left)*.2&&teaTable.foot<rug.bottom&&teaTable.foot>rug.top,'Tea table is centered within its own rug group');
    check(armchair.foot<teaTable.foot-.02,'Lounge chair sits slightly behind the tea table with a clear depth relationship');
    const rugCenter={x:(rug.left+rug.right)/2,y:(rug.top+rug.bottom)/2},rugRadius={x:(rug.right-rug.left)/2,y:(rug.bottom-rug.top)/2};
    const insideRug=(x,y)=>((x-rugCenter.x)/rugRadius.x)**2+((y-rugCenter.y)/rugRadius.y)**2<1.2;
    check(insideRug(armchair.left+(armchair.right-armchair.left)*.25,armchair.foot)&&insideRug(teaTable.x,teaTable.foot),'Lounge front foot and tea-table feet are grounded on the painted rug');
    check(['runes','chair','cushion','moon','cupboard','cat','trunk','broom','cauldron'].every(id=>{const p=composition.items[id];return p.right<.42||p.left>.60;}),'A continuous central walking aisle remains between furniture groups');
    check(composition.bowl.opacity>.5&&composition.bowl.left>=0&&composition.bowl.bottom<=1.02&&composition.bowl.right<.35&&cat.right<.35,'Hungry cat and complete food bowl occupy a separate side feeding corner');
    check(await evaluate('getComputedStyle(document.querySelector(".magic-room-chair .magic-item-art")).backgroundImage.includes("cottage-chair-back-v3.webp")'),'Writing chair shows its painted back toward the viewer');
    check(placements.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.support),'Every object has finite coordinates and a real support',placements);
    check(placements.filter(p=>['brass-candlestick','rune-quill','glowing-potions','floating-tea-set','blue-star-atlas','crystal-ball'].includes(p.id)).every(p=>p.support!=='floor'),'All owned tabletops, shelves and window supports are used by their ornaments');
    check(await evaluate('getComputedStyle(document.querySelector(".magic-room-background")).backgroundImage.includes("cottage-room-v2.webp")'),'Decoded double-door painting replaces the backdrop');
    check(await evaluate('[...document.querySelectorAll(".magic-room-curtains .magic-item-art,.magic-room-bedding .magic-item-art")].every(n=>n.style.getPropertyValue("--shop-art").includes("cottage-room-dressed-v2.webp"))'),'Purchased curtains and bedding use their separately masked registered painting');
    await screenshot('小屋v2_24件默认布置');
    const stageShot=await evaluate('(()=>{let r=document.getElementById("magicRoomStage").getBoundingClientRect();return{x:r.x,y:r.y,width:r.width,height:r.height}})()');
    if(output){const shot=await send('Page.captureScreenshot',{format:'png',clip:{...stageShot,scale:2}});await fsp.writeFile(path.join(output,'小屋v2_24件默认布置_局部.png'),Buffer.from(shot.data,'base64'));}
    const normalized=await evaluate('JSON.stringify([...document.querySelectorAll(".magic-room-item")].map(n=>[n.dataset.itemId,n.dataset.roomX,n.dataset.roomY,n.style.getPropertyValue("--room-w"),n.style.getPropertyValue("--room-h")]))');
    for(const [name,w,h]of [['iPad横屏',1180,820],['手机竖屏',390,844],['iPad竖屏',820,1180]]){await viewport(w,h);check(await evaluate('JSON.stringify([...document.querySelectorAll(".magic-room-item")].map(n=>[n.dataset.itemId,n.dataset.roomX,n.dataset.roomY,n.style.getPropertyValue("--room-w"),n.style.getPropertyValue("--room-h")]))==='+JSON.stringify(normalized)),name+' preserves the registered room proportions');}
    await evaluate('fixtureState.roomPositions={"little-fireplace":{x:.58,y:.42},"oak-desk":{x:.52,y:.6},"rose-copper-mirror":{x:.5,y:.3},"blue-velvet-curtains":{x:.1,y:.9},"star-moon-bedding":{x:.1,y:.9}};window.beforeSaved=JSON.stringify(fixtureState.roomPositions);fixtureShop.refresh()');
    check(await evaluate('JSON.stringify(fixtureState.roomPositions)===beforeSaved&&fixtureWrites===0'),'Existing child coordinates are adapted only for display without migration writes');
    check(await evaluate('Number(document.querySelector(".magic-room-hearth").dataset.roomX)<.3&&Number(document.querySelector(".magic-room-runes").dataset.roomX)<.35&&Number(document.querySelector(".magic-room-mirror").dataset.roomX)<.3'),'Old coordinates no longer cover the glass doors');
    await evaluate('fixtureState.roomPositions={"little-fireplace":{x:.58,y:.42},"oak-desk":{x:.29,y:.56},"wizard-cat":{x:.67,y:.83}};window.oldRoomPositions=JSON.stringify(fixtureState.roomPositions);fixtureShop.refresh()');
    check(await evaluate('JSON.stringify(fixtureState.roomPositions)===oldRoomPositions&&fixtureWrites===0'),'Legacy desk, fireplace and cat positions remain exact in the ledger');
    await screenshot('小屋v2_24件_旧三坐标显示适配');
    const savedShot=await evaluate('(()=>{let r=document.getElementById("magicRoomStage").getBoundingClientRect();return{x:r.x,y:r.y,width:r.width,height:r.height}})()');
    if(output){const shot=await send('Page.captureScreenshot',{format:'png',clip:{...savedShot,scale:2}});await fsp.writeFile(path.join(output,'小屋v2_24件_旧三坐标显示适配_局部.png'),Buffer.from(shot.data,'base64'));}
    for(const ids of [['rune-quill','crystal-ball','floating-tea-set'],['little-fireplace','wizard-cat'],['oak-desk','rune-quill','blue-star-atlas'],['blue-velvet-curtains'],['star-moon-bedding'],['star-rug','moon-tea-table','velvet-armchair','floating-tea-set'],['oak-desk','star-chair'],['star-chair'],['wizard-cat'],[]]){
      await evaluate('fixtureState.owned='+JSON.stringify(ids)+';fixtureState.roomPositions={};fixtureShop.refresh()');
      check(await evaluate('document.querySelectorAll(".magic-room-item").length==='+ids.length),'Purchase combination gets exactly its own visible objects: '+(ids.join(', ')||'empty room'));
      if(ids.includes('star-chair')){
        const rear=ids.includes('oak-desk');
        check(await evaluate('getComputedStyle(document.querySelector(".magic-room-chair .magic-item-art")).backgroundImage.includes('+JSON.stringify(rear?'cottage-chair-back-v3.webp':'furniture-atlas.webp')+')'),rear?'Desk-and-chair ownership turns the chair toward its desk':'A chair owned without a desk continues to face the room');
      }
    }
    await evaluate('fixtureShop.pauseHouseholdEffects()');
    check(await evaluate('document.querySelector("dialog").classList.contains("cottage-effects-paused")'),'Review-page pause keeps the mounted renderer');
    await evaluate('fixtureShop.resumeHouseholdEffects()');
    check(await evaluate('!document.querySelector("dialog").classList.contains("cottage-effects-paused")'),'Review-page resume releases the same renderer');
    await evaluate('fixtureShop.destroy()');
    check(await evaluate('!document.querySelector(".ccv2-layer,.ccv2-architecture,.ccv2-cat-body")'),'Destroy removes the presentation module and cat attachment');
    failChair=true;
    await send('Page.navigate',{url:origin+'/?chair-only-failure'});
    await until(()=>evaluate('window.fixtureReady ? Promise.resolve(fixtureReady).then(()=>document.querySelector("dialog").dataset.shopReady==="true") : false'),'fresh chair-failure fixture');
    await evaluate('fixtureShop.openRoom()');
    await until(()=>evaluate('document.querySelector("dialog").classList.contains("cottage-v2-ready")&&document.querySelector("dialog").classList.contains("cottage-dressings-ready")&&!document.getElementById("magicHouseholdRoomArtAlert").hidden'),'separate rear-chair art failure after other room art decodes');
    check(await evaluate('!document.querySelector("dialog").classList.contains("cottage-chair-back-ready")&&document.querySelectorAll(".magic-room-item").length===24'),'Chair-only failure preserves the complete new room and all owned objects');
    check(await evaluate('getComputedStyle(document.querySelector(".magic-room-chair .magic-item-art")).backgroundImage.includes("furniture-atlas.webp")'),'Failed rear-chair art keeps the original visible chair');
    failChair=false;
    await evaluate('document.getElementById("magicHouseholdRoomArtRetry").click()');
    await until(()=>evaluate('document.querySelector("dialog").classList.contains("cottage-chair-back-ready")'),'rear-chair retry recovered');
    check(await evaluate('getComputedStyle(document.querySelector(".magic-room-chair .magic-item-art")).backgroundImage.includes("cottage-chair-back-v3.webp")'),'Retry switches only the chair to its successfully decoded rear view');
    check(await evaluate('fixtureWrites===0&&Object.keys(fixtureState.roomPositions).length===0&&fixtureState.balance===2000'),'Chair failure and retry never write coordinates or spend coins');
    await evaluate('fixtureState.owned=["oak-desk"];fixtureShop.refresh()');
    check(await evaluate('!document.querySelector(".magic-room-lamp,.magic-room-accessory-lamp")'),'The original desk alone does not receive a free lamp in V3 fallback');
    await evaluate('fixtureState.owned=["brass-floor-lamp"];fixtureState.roomPositions={};fixtureShop.refresh()');
    await until(()=>evaluate('document.querySelector("dialog").classList.contains("cottage-wall-props-ready")&&document.querySelector(".magic-room-lamp")'),'independent lamp pixels available in V3 fallback');
    check(await evaluate('(()=>{const n=document.querySelector(".magic-room-lamp"),art=n.querySelector(".magic-item-art");return document.querySelectorAll(".magic-room-item").length===1&&!document.querySelector(".magic-room-runes")&&getComputedStyle(art).backgroundImage.includes("cottage-wall-props-v4.webp")&&Math.abs(Number(n.dataset.roomX)-.098)<.002&&n.dataset.roomSupport==="floor"&&!document.querySelector("dialog").classList.contains("cottage-v4-ready");})()'),'A purchased lamp works without a desk at its left-wall V3 default position');
    await screenshot('小屋V3回退_仅拥有付费台灯');
    await evaluate('fixtureState.owned=HanziMagicShopCatalog.items.map(i=>i.id);fixtureShop.refresh()');
    check(await evaluate('document.querySelectorAll(".magic-room-item").length===25&&document.querySelectorAll(".magic-room-lamp").length===1&&fixtureWrites===0&&fixtureState.balance===2000'),'All original 24 objects and the paid lamp survive complete V3 fallback without migration writes');
    check(errors.length===0,'No browser exceptions',errors);
    if(output)await fsp.writeFile(path.join(output,'room-layout-v2-report.json'),JSON.stringify({passed:true,checks,placements,composition,requested},null,2));
  } finally {
    socket?.close(); browser.kill('SIGTERM');
    await new Promise(resolve => { if (browser.exitCode !== null || browser.signalCode !== null) resolve(); else { browser.once('exit', resolve); setTimeout(resolve, 2000).unref(); } });
    server.closeAllConnections?.();
    await new Promise(resolve => server.close(resolve));
    await fsp.rm(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 100 });
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
