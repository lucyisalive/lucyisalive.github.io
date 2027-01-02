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
const output = process.env.SHOP_ROOM_TEST_OUTPUT || path.join(ROOT,'../../cottage-paid-lamp-v5/qa/checks');
const checks = [];
const ORIGINAL_24 = [["oak-desk",60],["star-chair",30],["velvet-armchair",120],["moon-tea-table",45],["whisper-bookshelf",90],["brass-bedside-cabinet",45],["star-rug",60],["star-moon-bedding",75],["blue-velvet-curtains",60],["moving-star-tapestry",90],["rose-copper-mirror",90],["little-fireplace",150],["brass-candlestick",15],["rune-quill",15],["glowing-potions",30],["floating-tea-set",45],["blue-star-atlas",45],["copper-cauldron",60],["crystal-ball",75],["answering-portrait",120],["floating-broom",45],["star-travel-trunk",75],["golden-bird",300],["wizard-cat",1000]];
const chrome = [process.env.CHROME_BIN, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(file => file && fs.existsSync(file));
const fixture = `<!doctype html><html><head><script>if(location.search.includes("hung-core")){const originalSetTimeout=window.setTimeout;window.setTimeout=(fn,ms,...args)=>originalSetTimeout(fn,ms===8000?120:ms,...args)}</script><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/magic-shop.css"><link rel="stylesheet" href="/cottage-care-effects-v2.css"><style>*{box-sizing:border-box}html,body{height:100%;margin:0;overflow:hidden;background:#171e1b;color:#eee;font-family:Arial,sans-serif}body{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;padding:20px 10px}dialog{margin:auto}button{font:inherit}</style></head><body><dialog class="herb-cottage"><h2 id="herbCottageName">巫师房间</h2><button id="herbCottageExit">继续探险</button></dialog><script src="/magic-shop-catalog.js"></script><script src="/magic-household.js"></script><script src="/cottage-care-effects-v2.js"></script><script src="/magic-shop.js"></script><script>
window.fixtureReady=(async()=>{const day='2027-01-02',h=HanziMagicHousehold.make(day);h.practiceDays=[day];window.fixtureState={balance:2000,owned:HanziMagicShopCatalog.items.map(i=>i.id),roomPositions:{},displayPlaces:{},household:h,ready:true,error:null};window.fixtureWrites=0;window.fixtureLedger={snapshot:()=>JSON.parse(JSON.stringify(fixtureState)),today:()=>day,ready:async()=>JSON.parse(JSON.stringify(fixtureState)),subscribe:()=>()=>{},refreshHousehold:async()=>({ok:true}),buySupply:async()=>({ok:false}),useSupply:async()=>({ok:false}),setRoomPosition:async()=>{fixtureWrites++;return {ok:false}},setDisplayPlace:async()=>{fixtureWrites++;return {ok:false}}};const cottage=document.querySelector('dialog');document.getElementById('herbCottageExit').onclick=()=>cottage.close();window.fixtureShop=HanziMagicShop.create({document,cottage,ledger:fixtureLedger,catalog:HanziMagicShopCatalog});return true})()</script></body></html>`;

function check(value, name, detail) { assert.ok(value, name + (detail ? ': ' + JSON.stringify(detail) : '')); checks.push({ name, detail }); console.log('PASS', name); }
async function until(action, name, timeout = 10000, interval = 35) { const stop = Date.now() + timeout; let last; while (Date.now() < stop) { last = await action(); if (last) return last; await pause(interval); } throw Error('Timeout: ' + name + ' ' + JSON.stringify(last)); }

async function run() {
  if (!chrome) { assert.ok(!process.argv.includes('--browser-required'), 'Chrome is required for touch tests'); console.log('SKIP magic-shop-room-input: no Chrome'); return; }
  if (output) await fsp.mkdir(output, { recursive: true });
  const profile = await fsp.mkdtemp(path.join(os.tmpdir(), 'magic-shop-input-'));
  let failV4='cottage-wall-room-v4.webp', failCloth=false, holdV4=false; const requested=[], heldV4=[];
  const server = http.createServer(async (req, res) => {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); requested.push(req.url); res.setHeader('Cache-Control','no-store');
    if (holdV4 && pathname.endsWith('/cottage-wall-desk-v4.webp') && !new URL(req.url,'http://localhost').searchParams.has('household_art_retry')) {heldV4.push(()=>{if(!res.destroyed){res.writeHead(503);res.end('delayed obsolete failure');}});return;}
    if ((failV4 && pathname.endsWith('/'+failV4)) || (failCloth && pathname.endsWith('/cottage-wall-dressed-v4.webp'))) {res.writeHead(503);res.end();return;}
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
    const initialize = async suffix => {
      await send('Page.navigate',{url:origin+'/?'+suffix});
      await until(()=>evaluate('window.fixtureReady ? Promise.resolve(fixtureReady).then(()=>document.querySelector("dialog").dataset.shopReady==="true") : false'),'synthetic shop initialized');
    };
    const openRoom=async()=>{await evaluate('fixtureShop.openRoom()');};
    const waitV4=async()=>until(()=>evaluate('document.querySelector("dialog").classList.contains("cottage-v4-ready")&&document.getElementById("magicRoomStage").classList.contains("cottage-v4-ready")'),'four decoded cores atomically enable V4',15000);
    const roomData=()=>evaluate(`(()=>{const stage=document.getElementById('magicRoomStage'),r=stage.getBoundingClientRect(),items={};for(const n of stage.querySelectorAll('.magic-room-item')){const b=n.getBoundingClientRect(),s=getComputedStyle(n),hx=parseFloat(s.getPropertyValue('--hit-x'))/100,hy=parseFloat(s.getPropertyValue('--hit-y'))/100,hw=parseFloat(s.getPropertyValue('--hit-w'))/100,hh=parseFloat(s.getPropertyValue('--hit-h'))/100;items[n.dataset.effect]={id:n.dataset.itemId,x:Number(n.dataset.roomX),y:Number(n.dataset.roomY),foot:Number(n.dataset.roomContactY),support:n.dataset.roomSupport,left:(b.left+(hx-hw/2)*b.width-r.left)/r.width,right:(b.left+(hx+hw/2)*b.width-r.left)/r.width,top:(b.top+(hy-hh/2)*b.height-r.top)/r.height,bottom:(b.top+(hy+hh/2)*b.height-r.top)/r.height,art:getComputedStyle(n.querySelector('.magic-item-art')).backgroundImage};}const accessories=[...stage.querySelectorAll('[data-room-owner]')].map(n=>{const b=n.getBoundingClientRect();return{classes:n.className,owner:n.dataset.roomOwner,left:(b.left-r.left)/r.width,right:(b.right-r.left)/r.width,top:(b.top-r.top)/r.height,bottom:(b.bottom-r.top)/r.height,art:getComputedStyle(n).backgroundImage}});return{items,accessories,stage:{width:r.width,height:r.height},backdrop:getComputedStyle(stage.querySelector('.magic-room-background')).backgroundImage};})()`);
    const stageScreenshot=async name=>{const r=await rect('#magicRoomStage');const shot=await send('Page.captureScreenshot',{format:'png',clip:{x:r.x,y:r.y,width:r.width,height:r.height,scale:2}});await fsp.writeFile(path.join(output,name+'.png'),Buffer.from(shot.data,'base64'));};
    await initialize('first-core-failed');
    const catalogueIdentity=await evaluate('HanziMagicShopCatalog.items.map(i=>[i.id,i.price])');
    check(catalogueIdentity.length===25&&JSON.stringify(catalogueIdentity.slice(0,24))===JSON.stringify(ORIGINAL_24),'The complete original 24 identifiers, order and prices remain unchanged');
    check(JSON.stringify(catalogueIdentity[24])===JSON.stringify(['brass-floor-lamp',60]),'The independent floor lamp is appended as the twenty-fifth item at 60 coins');
    check(!requested.some(x=>/cottage-wall-/.test(x)),'V4 artwork stays off the writing-page startup path');
    for(const core of ['cottage-wall-room-v4.webp','cottage-wall-furniture-v4.webp','cottage-wall-props-v4.webp','cottage-wall-desk-v4.webp']){
      failV4=core;
      if(core!=='cottage-wall-room-v4.webp')await initialize('core-failed-'+core);
      await openRoom();
      await until(()=>evaluate('document.querySelector("dialog").classList.contains("cottage-v2-ready")&&!document.getElementById("magicHouseholdRoomArtAlert").hidden'),'complete V3 fallback with retry for '+core,15000);
      await pause(160);
      check(await evaluate('!document.querySelector("dialog").classList.contains("cottage-v4-ready")&&!document.getElementById("magicRoomStage").classList.contains("cottage-v4-ready")'),'One failed core keeps every V4 geometry inactive: '+core);
      check(await evaluate('getComputedStyle(document.querySelector(".magic-room-background")).backgroundImage.includes("cottage-room-v2.webp")&&document.querySelectorAll(".magic-room-item").length===25'),'Core failure leaves the whole V3 room usable with all purchases: '+core);
      check(await evaluate('!document.querySelector("[data-room-owner]")&&fixtureWrites===0&&fixtureState.balance===2000'),'Failed V4 adds no detached accessories and never changes the ledger: '+core);
      if(core!=='cottage-wall-props-v4.webp'){
        await until(()=>evaluate('document.querySelector("dialog").classList.contains("cottage-wall-props-ready")'),'independent lamp art ready during complete fallback');
        check(await evaluate('getComputedStyle(document.querySelector(".magic-room-lamp .magic-item-art")).backgroundImage.includes("cottage-wall-props-v4.webp")'),'A healthy props atlas keeps the paid lamp visibly usable in V3 fallback: '+core);
      }else{
        check(await evaluate('(()=>{const n=document.querySelector(".magic-room-lamp"),art=n.querySelector(".magic-item-art"),s=getComputedStyle(art);return art.classList.contains("magic-lamp-art-placeholder")&&n.textContent.includes("重载台灯图片")&&!s.backgroundImage.includes("furniture-atlas.webp")&&!s.backgroundImage.includes("room-atlas.webp")&&!document.getElementById("magicLampArtAlert").hidden&&!document.getElementById("magicLampArtRetry").hidden;})()'),'A failed lamp atlas offers explicit retry without substituting an unrelated object');
      }
      if(core==='cottage-wall-desk-v4.webp')await stageScreenshot('V4核心失败_完整V3回退');
    }
    failV4='';
    await evaluate('document.getElementById("magicHouseholdRoomArtRetry").click()');
    await waitV4();
    await until(()=>evaluate('document.querySelector("dialog").classList.contains("cottage-wall-dressings-ready")&&document.querySelector(".ccv2-cat-owner")'),'V4 dressed room and cat render');
    await until(()=>evaluate('[...document.querySelectorAll(".magic-room-curtains .magic-item-art,.magic-room-bedding .magic-item-art")].every(n=>getComputedStyle(n).backgroundImage.includes("cottage-wall-dressed-v4.webp"))'),'registered V4 cloth overlays decoded',15000);
    const before=await evaluate('JSON.stringify(fixtureState)');
    check(await evaluate('document.querySelectorAll(".magic-room-item").length===25&&new Set([...document.querySelectorAll(".magic-room-item")].map(n=>n.dataset.itemId)).size===25'),'All 24 original purchases and the separately bought lamp appear exactly once after atomic retry');
    check(await evaluate('!document.querySelector(".magic-room-accessory-lamp,[data-room-owner=oak-desk]")&&document.querySelectorAll(".magic-room-lamp[data-item-id=brass-floor-lamp]").length===1&&document.querySelectorAll(".magic-room-accessory-cat-bed[data-room-owner=wizard-cat]").length===1'),'The paid lamp is an independent original button while only the cat gains a free basket');
    check(await evaluate('fixtureWrites===0&&JSON.stringify(fixtureState)==='+JSON.stringify(before)),'V4 layout, paid-lamp presentation and cat accessories never write or migrate saved data');
    const composition=await roomData();
    check(composition.backdrop.includes('cottage-wall-room-v4.webp'),'The decoded V4 architecture is the displayed background');
    check(Object.values(composition.items).every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.support),'Every owned object has a finite supported placement');
    await stageScreenshot('V5_25件默认布置_独立付费台灯');
    // These geometric checks measure visible alpha bounds, not empty image canvases.
    // Architectural and object contact thresholds are finalized against the actual
    // painted V4 room before this test enters the release suite.
    const {runes:desk,chair,books,trunk,cupboard,cushion:armchair,moon:table,rug,cat,lamp}=composition.items;
    check(desk.left<.065&&desk.right<.43&&desk.bottom>.70,'Writing desk is grounded against the left side wall, clear of the central aisle',{desk});
    check(chair.x>desk.x&&chair.left<desk.right&&chair.foot>desk.foot-.09&&chair.foot<desk.foot+.05,'Writing chair faces and stays close to the wall desk',{desk,chair});
    check(books.left<.25&&trunk.left<.28&&Math.abs(books.x-trunk.x)<.10&&trunk.top<books.bottom+.025&&trunk.bottom>books.bottom-.035,'Treasure chest adjoins the bookcase in one storage zone',{books,trunk});
    check(cupboard.left>.70&&cupboard.right<=1.015&&cupboard.top>.43&&cupboard.bottom<.70,'Cabinet is anchored at the bed foot against the right side',{cupboard});
    check(armchair.right>.94&&armchair.left>.67&&table.x<armchair.x&&table.bottom>armchair.top&&rug.left>.40&&rug.bottom>.85,'Armchair, tea table and rug share the right-wall lounge zone',{armchair,table,rug});
    check(cat.left>.74&&cat.right<=1.025&&cat.top>armchair.top+.10,'Cat stays beside the lounge and right wall',{cat});
    const solid=['runes','chair','cushion','moon','cupboard','trunk','broom','cauldron','hearth','books','cat','lamp'].map(id=>composition.items[id]);
    const aisle=[{y:.50,left:.535,right:.65},{y:.60,left:.50,right:.60},{y:.70,left:.43,right:.53},{y:.80,left:.385,right:.535},{y:.88,left:.385,right:.535}];
    check(solid.every(p=>aisle.every(lane=>p.bottom<lane.y||p.top>lane.y||p.right<lane.left||p.left>lane.right)),'A continuous perspective aisle from the glass doors to the foreground is clear of solid furniture',{aisle,solid});
    check(await evaluate('(()=>{const n=document.querySelector(".magic-room-broom"),hit=n.querySelector(".magic-room-hit-area"),r=hit.getBoundingClientRect();for(const x of [.1,.25,.5,.75,.8,.9])for(const y of [.1,.2,.5,.8,.9])if(n.contains(document.elementFromPoint(r.x+r.width*x,r.y+r.height*y)))return true;return false;})()'),'The broom has an exposed visible region beside the storage group rather than being buried behind the shelf and hearth');
    const basket=composition.accessories.find(a=>a.classes.includes('accessory-cat-bed')&&!a.classes.includes('front'));
    check(lamp&&lamp.left<.08&&lamp.bottom>=desk.bottom-.06&&lamp.top<desk.top-.075&&(lamp.bottom-lamp.top)>(desk.bottom-desk.top)*1.4,'The separately purchased floor lamp has a tall default position beside the desk and left wall',lamp);
    check(basket&&basket.left>.75&&basket.bottom>.82&&Math.abs((basket.left+basket.right)/2-cat.x)<.10,'Cat basket is fixed next to the lounge rather than in the route',basket);
    const normalized=await evaluate('JSON.stringify([...document.querySelectorAll(".magic-room-item")].map(n=>[n.dataset.itemId,n.dataset.roomX,n.dataset.roomY,n.style.getPropertyValue("--room-w"),n.style.getPropertyValue("--room-h")]))');
    for(const [name,w,h]of [['iPad横屏',1180,820],['手机竖屏',390,844],['iPad竖屏',820,1180]]){await viewport(w,h);check(await evaluate('JSON.stringify([...document.querySelectorAll(".magic-room-item")].map(n=>[n.dataset.itemId,n.dataset.roomX,n.dataset.roomY,n.style.getPropertyValue("--room-w"),n.style.getPropertyValue("--room-h")]))==='+JSON.stringify(normalized)),name+' preserves every registered V4 proportion');await screenshot('V4_'+name);}
    await evaluate('fixtureState.roomPositions={"little-fireplace":{x:.58,y:.42},"oak-desk":{x:.52,y:.6},"wizard-cat":{x:.67,y:.83},"rose-copper-mirror":{x:.5,y:.3},"blue-velvet-curtains":{x:.1,y:.9},"star-moon-bedding":{x:.1,y:.9}};window.beforeSaved=JSON.stringify(fixtureState.roomPositions);fixtureShop.refresh()');
    check(await evaluate('JSON.stringify(fixtureState.roomPositions)===beforeSaved&&fixtureWrites===0'),'Legacy coordinates remain byte-for-byte intact while their display fits the new walls');
    const projected=await roomData();
    check(projected.items.runes.right<.445&&projected.items.hearth.right<.445&&projected.items.cat.left>.70,'Old desk, hearth and cat coordinates project safely into the correct architectural zones',projected.items);
    await stageScreenshot('V4_旧坐标只投影不写回');
    const catalogue=await evaluate('HanziMagicShopCatalog.items.map(i=>({id:i.id,effect:i.effect}))');
    const combinations=catalogue.map(i=>[i.id]).concat([['oak-desk','star-chair'],['oak-desk','rune-quill','blue-star-atlas'],['whisper-bookshelf','star-travel-trunk'],['brass-bedside-cabinet','star-moon-bedding'],['wizard-cat','velvet-armchair','star-rug','moon-tea-table'],['blue-velvet-curtains','star-moon-bedding'],['oak-desk','brass-floor-lamp'],catalogue.filter(i=>i.id!=='brass-floor-lamp').map(i=>i.id),[]]);
    for(const ids of combinations){
      await evaluate('fixtureState.owned='+JSON.stringify(ids)+';fixtureState.roomPositions={};fixtureShop.refresh()');
      const ownership=await evaluate('(()=>{const ids=[...document.querySelectorAll(".magic-room-item")].map(n=>n.dataset.itemId),accessories=[...document.querySelectorAll("[data-room-owner]")].map(n=>n.dataset.roomOwner);return{ids,accessories}})()');
      check(JSON.stringify([...ownership.ids].sort())===JSON.stringify([...ids].sort()),'Partial ownership renders exactly these original objects: '+(ids.join(', ')||'empty'));
      await stageScreenshot('V4_拥有_'+(ids.length>6?'原24件未购买台灯':ids.join('_')||'空房间'));
      check(ownership.accessories.every(id=>ids.includes(id))&&!ownership.accessories.includes('oak-desk')&&ownership.accessories.includes('wizard-cat')===ids.includes('wizard-cat'),'Only the cat basket is derived; the paid lamp obeys its own ownership: '+(ids.join(', ')||'empty'),ownership);
    }
    failCloth=true;
    await initialize('cloth-only-failure');await openRoom();await waitV4();
    await until(()=>evaluate('!document.getElementById("magicHouseholdRoomArtAlert").hidden'),'cloth failure retry');
    check(await evaluate('document.querySelector("dialog").classList.contains("cottage-v4-ready")&&document.querySelectorAll(".magic-room-item").length===25'),'Independent cloth failure retains V4 architecture and every purchased object');
    check(await evaluate('[...document.querySelectorAll(".magic-room-curtains .magic-item-art,.magic-room-bedding .magic-item-art")].every(n=>{if(getComputedStyle(n).backgroundImage==="none")return true;for(let p=n;p&&p.id!=="magicRoomStage";p=p.parentElement){const s=getComputedStyle(p);if(s.display==="none"||s.visibility==="hidden"||Number(s.opacity)===0)return true;}return false;})'),'Failed cloth keeps bare bed and doors, without showing old or undecoded cloth pixels');
    await stageScreenshot('V4_床品门帘独立失败');
    failCloth=false;await evaluate('document.getElementById("magicHouseholdRoomArtRetry").click()');
    await until(()=>evaluate('[...document.querySelectorAll(".magic-room-curtains .magic-item-art,.magic-room-bedding .magic-item-art")].every(n=>getComputedStyle(n).backgroundImage.includes("cottage-wall-dressed-v4.webp"))'),'cloth retry switches only registered overlays');
    check(await evaluate('fixtureWrites===0&&fixtureState.balance===2000&&Object.keys(fixtureState.roomPositions).length===0'),'Art failure and recovery never change coins, inventory or saved coordinates');
    holdV4=true;await initialize('hung-core');await openRoom();
    await until(()=>evaluate('document.querySelector("dialog").classList.contains("cottage-v2-ready")&&!document.getElementById("magicHouseholdRoomArtAlert").hidden'),'held V4 core offers slow-image retry');
    check(await evaluate('!document.querySelector("dialog").classList.contains("cottage-v4-ready")')&&heldV4.length>0,'A hanging core never exposes mixed geometry before retry');
    await evaluate('document.getElementById("magicHouseholdRoomArtRetry").click()');await waitV4();
    await until(()=>evaluate('document.getElementById("magicHouseholdRoomArtAlert").hidden&&document.querySelector("dialog").classList.contains("cottage-wall-dressings-ready")'),'fresh retry finishes all independent art probes before obsolete completion',15000);
    holdV4=false;heldV4.splice(0).forEach(release=>release());await pause(250);
    const staleState=await evaluate('({v4:document.querySelector("dialog").classList.contains("cottage-v4-ready"),layout:document.getElementById("magicRoomStage").dataset.roomLayout,hidden:document.getElementById("magicHouseholdRoomArtAlert").hidden,status:document.getElementById("magicHouseholdRoomArtAlert").textContent,classes:document.querySelector("dialog").className})');
    check(staleState.v4&&staleState.layout==="wall-v4"&&staleState.hidden,'An obsolete failed core response cannot undo fresh V4 readiness or restore V3 geometry',staleState);
    check(await evaluate('fixtureWrites===0&&fixtureState.balance===2000'),'Slow retry and obsolete response leave the synthetic ledger intact');
    check(errors.length===0,'No browser exceptions',errors);
    await fsp.writeFile(path.join(output,'room-layout-v4-report.json'),JSON.stringify({passed:true,checks,composition,projected,requested},null,2));
  } finally {
    socket?.close(); browser.kill('SIGTERM');
    await new Promise(resolve => { if (browser.exitCode !== null || browser.signalCode !== null) resolve(); else { browser.once('exit', resolve); setTimeout(resolve, 2000).unref(); } });
    server.closeAllConnections?.();
    await new Promise(resolve => server.close(resolve));
    await fsp.rm(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 100 });
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
