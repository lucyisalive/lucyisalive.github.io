'use strict';
// Synthetic wallets only. The new paid furnishing must not gift itself to old
// rooms, charge an old balance on startup, or race into two purchase records.
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),path=require('node:path'),vm=require('node:vm'),os=require('node:os'),http=require('node:http'),{spawn}=require('node:child_process');
const ROOT=path.resolve(__dirname,'..'),OUTPUT=path.resolve(ROOT,'../../cottage-paid-lamp-v5');
const catalogSource=fs.readFileSync(path.join(ROOT,'magic-shop-catalog.js'),'utf8'),ledgerSource=fs.readFileSync(path.join(ROOT,'magic-shop-ledger.js'),'utf8');
const KEY='hanzi-magic-shop-ledger-v1',LEGACY='hanzi-herbalist-wallet-v1',LAMP='brass-floor-lamp';
const ORIGINAL=[['oak-desk',60],['star-chair',30],['velvet-armchair',120],['moon-tea-table',45],['whisper-bookshelf',90],['brass-bedside-cabinet',45],['star-rug',60],['star-moon-bedding',75],['blue-velvet-curtains',60],['moving-star-tapestry',90],['rose-copper-mirror',90],['little-fireplace',150],['brass-candlestick',15],['rune-quill',15],['glowing-potions',30],['floating-tea-set',45],['blue-star-atlas',45],['copper-cauldron',60],['crystal-ball',75],['answering-portrait',120],['floating-broom',45],['star-travel-trunk',75],['golden-bird',300],['wizard-cat',1000]];
const clone=value=>JSON.parse(JSON.stringify(value)),wait=ms=>new Promise(r=>setTimeout(r,ms)),checks=[];
function check(value,label){assert.ok(value,label);checks.push(label);}
function same(actual,expected,label){assert.deepEqual(clone(actual),clone(expected),label);checks.push(label);}
function oldWallet(balance=120){return{schema:1,balance,owned:ORIGINAL.map(([itemId,price],i)=>({itemId,price,purchasedAt:1700000000000+i,purchaseId:'synthetic-old-purchase-'+i})),events:['synthetic-old-reward'],displayPlaces:{window:'brass-candlestick',crate:'rune-quill',shelf:'glowing-potions'},roomPositions:{'oak-desk':{x:.17,y:.75},'wizard-cat':{x:.90,y:.85}},revision:7,createdAt:1700000000000,updatedAt:1700000000001,migratedLegacyBalance:3000};}
function shared(record){return{data:new Map([[KEY,JSON.stringify(record)],[LEGACY,'9000'],['synthetic-learning-sentinel','unchanged']]),pending:new Map()};}
function environment(store){const win={localStorage:{getItem:key=>store.data.get(key)??null,setItem:(key,value)=>store.data.set(key,String(value))},navigator:{locks:{request(key,action){const job=(store.pending.get(key)||Promise.resolve()).then(action);store.pending.set(key,job.catch(()=>{}));return job;}}}};vm.runInNewContext(catalogSource+'\n'+ledgerSource,{window:win});return{win,ledger:win.HanziMagicShopLedger.create({window:win})};}
async function localChecks(){
 const historical=oldWallet(),store=shared(historical),before=store.data.get(KEY),first=environment(store),catalog=first.win.HanziMagicShopCatalog;
 same(catalog.items.slice(0,24).map(i=>[i.id,i.price]),ORIGINAL,'The original 24 IDs, order and approved prices remain exact');
 same(catalog.items.slice(0,24).map(i=>i.artIndex),ORIGINAL.map((_,i)=>i),'Original artwork indices remain stable');
 check(catalog.items.length===25&&catalog.items[24].id===LAMP,'Paid floor lamp is appended as the single 25th product');
 check(catalog.get(LAMP)?.price===60&&catalog.get(LAMP)?.artIndex===24,'Floor lamp has its own ID, 60-coin price and new artwork index');
 check((await first.ledger.ready()).ready,'Old complete wallet opens with the extended catalogue');
 check(store.data.get(KEY)===before,'Opening an old 24-item wallet performs no rewrite or automatic purchase');
 check(first.ledger.snapshot().balance===120&&!first.ledger.snapshot().owned.some(i=>i.itemId===LAMP),'An old room is not gifted the lamp and keeps all of its coins');
 check((await first.ledger.setRoomPosition(LAMP,{x:.08,y:.76})).reason==='not-owned'&&store.data.get(KEY)===before,'An unowned lamp cannot acquire a saved position');
 const second=environment(store);await second.ledger.ready();
 const raced=await Promise.all([first.ledger.purchase(LAMP),second.ledger.purchase(LAMP)]);
 check(raced.filter(r=>r.ok).length===1&&raced.filter(r=>r.reason==='already-owned').length===1,'Two independent wallet clients buy the lamp only once');
 let saved=JSON.parse(store.data.get(KEY));
 check(saved.balance===60&&saved.owned.filter(i=>i.itemId===LAMP).length===1,'Concurrent purchase deducts exactly 60 and creates one lamp record');
 same(saved.owned.slice(0,24),historical.owned,'New purchase preserves every original purchase ID, price and timestamp');
 same(saved.displayPlaces,historical.displayPlaces,'Floor-lamp purchase does not replace a tabletop or windowsill item');
 same(saved.events,historical.events,'Buying the lamp does not change learning reward evidence');
 same(saved.roomPositions,historical.roomPositions,'Buying the lamp does not rewrite existing furniture positions');
 const moved=await Promise.all([first.ledger.setRoomPosition(LAMP,{x:.075,y:.762}),second.ledger.setRoomPosition('star-chair',{x:.285,y:.785})]);
 check(moved.every(r=>r.ok),'Lamp and existing chair accept independent concurrent positions');
 saved=JSON.parse(store.data.get(KEY));
 same(saved.roomPositions[LAMP],{x:.075,y:.762},'Floor lamp stores its own position under its product ID');
 same(saved.roomPositions['oak-desk'],historical.roomPositions['oak-desk'],'Moving the lamp preserves the existing desk position');
 same(saved.roomPositions['star-chair'],{x:.285,y:.785},'Lamp placement preserves a concurrent existing-item placement');
 check(saved.balance===60,'Moving either item never charges coins');
 first.ledger.dispose();second.ledger.dispose();const reopened=environment(store);await reopened.ledger.ready();
 same(reopened.ledger.snapshot().owned,saved.owned,'Reopening restores the same single paid lamp and original purchase evidence');
 same(reopened.ledger.snapshot().roomPositions,saved.roomPositions,'Reopening restores independent lamp and old furniture positions');
 check(reopened.ledger.snapshot().balance===60,'Reopening never reimports the unrelated old balance or charges the lamp twice');
 check((await reopened.ledger.purchase(LAMP)).reason==='already-owned'&&reopened.ledger.snapshot().balance===60,'Repeated purchase after reopening remains free of a second charge');
 check(store.data.get('synthetic-learning-sentinel')==='unchanged','Lamp operations do not touch unrelated learning storage');reopened.ledger.dispose();
 const poorStore=shared(oldWallet(59)),poor=environment(poorStore);await poor.ledger.ready();const poorBefore=poorStore.data.get(KEY),denied=await poor.ledger.purchase(LAMP);
 check(!denied.ok&&denied.reason==='insufficient-balance','59 coins cannot purchase a 60-coin floor lamp');
 check(poorStore.data.get(KEY)===poorBefore&&poor.ledger.snapshot().owned.length===24,'Insufficient balance leaves the complete old wallet byte-identical');poor.ledger.dispose();
 const exactStore=shared(oldWallet(60)),exact=environment(exactStore);await exact.ledger.ready();const bought=await exact.ledger.purchase(LAMP);
 check(bought.ok&&bought.snapshot.balance===0&&bought.purchase.price===60,'Exactly 60 coins purchases the lamp and leaves zero');exact.ledger.dispose();
}
async function until(action,label,timeout=15000){const end=Date.now()+timeout;while(Date.now()<end){const value=await action();if(value)return value;await wait(35);}throw Error('Timeout: '+label);}
async function browserChecks(){
 const chrome=[process.env.CHROME_BIN,'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(p=>p&&fs.existsSync(p));check(chrome,'A fresh real browser is available for IndexedDB races');
 const profile=await fsp.mkdtemp(path.join(os.tmpdir(),'hanzi-paid-lamp-')),server=http.createServer((req,res)=>{res.setHeader('Content-Type','text/html;charset=utf-8');res.end('<!doctype html><title>Synthetic paid lamp wallets</title>');});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=spawn(chrome,['--headless=new','--no-sandbox','--no-first-run','--disable-background-networking','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});let socket;
 try{
  const port=await until(async()=>{if(browser.exitCode!==null||browser.signalCode!==null)throw Error('Isolated browser exited during startup');try{return(await fsp.readFile(path.join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0];}catch(_){return false;}},'isolated Chrome');
  const tabs=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();socket=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise((r,j)=>{socket.addEventListener('open',r,{once:true});socket.addEventListener('error',j,{once:true});});let serial=0;const pending=new Map(),errors=[];
  socket.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);const p=pending.get(m.id);if(p){pending.delete(m.id);clearTimeout(p.timer);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);}});
  const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++serial,timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout: '+method));},15000);pending.set(id,{resolve,reject,timer});socket.send(JSON.stringify({id,method,params}));});
  const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
  await send('Page.enable');await send('Runtime.enable');const origin='http://127.0.0.1:'+server.address().port;await send('Page.navigate',{url:origin+'/'});await until(()=>evaluate('location.origin==='+JSON.stringify(origin)),'synthetic origin');
  await evaluate(catalogSource+'\n'+ledgerSource);const historical=oldWallet();
  const result=await evaluate(`(async()=>{
    const labels=[],check=(value,label)=>{if(!value)throw Error(label);labels.push(label);},same=(a,b,label)=>check(JSON.stringify(a)===JSON.stringify(b),label),historical=${JSON.stringify(historical)},lamp=${JSON.stringify(LAMP)};
    localStorage.setItem(${JSON.stringify(KEY)},JSON.stringify(historical));localStorage.setItem(${JSON.stringify(LEGACY)},'9000');window.first=HanziMagicShopLedger.create({window});await first.ready();
    check(first.snapshot().storage==='indexeddb'&&first.snapshot().balance===120&&first.snapshot().owned.length===24,'IndexedDB imports an old complete wallet without a free lamp or automatic charge');
    const frame=document.createElement('iframe');frame.src='/peer';document.body.appendChild(frame);await new Promise(r=>frame.onload=r);frame.contentWindow.eval(${JSON.stringify(catalogSource+'\n'+ledgerSource)});window.second=frame.contentWindow.HanziMagicShopLedger.create({window:frame.contentWindow});await second.ready();
    const raced=await Promise.all([first.purchase(lamp),second.purchase(lamp)]);check(raced.filter(r=>r.ok).length===1&&raced.filter(r=>r.reason==='already-owned').length===1,'Real independent documents race into one IndexedDB lamp purchase');
    await first.retry();const record=(await first.exportBackup()).ledger;check(record.balance===60&&record.owned.length===25&&record.owned.filter(i=>i.itemId===lamp).length===1,'IndexedDB deducts exactly 60 for the single new lamp');
    same(record.owned.slice(0,24),historical.owned,'IndexedDB keeps all original 24 purchase records exact');same(record.displayPlaces,historical.displayPlaces,'IndexedDB lamp purchase leaves all previous display slots intact');same(record.events,historical.events,'IndexedDB purchase retains prior reward evidence');
    const moved=await Promise.all([first.setRoomPosition(lamp,{x:.075,y:.762}),second.setRoomPosition('star-chair',{x:.285,y:.785})]);check(moved.every(r=>r.ok),'Independent documents can move lamp and original chair concurrently');await first.retry();const saved=first.snapshot();
    same(saved.roomPositions[lamp],{x:.075,y:.762},'IndexedDB lamp position is independent');same(saved.roomPositions['oak-desk'],historical.roomPositions['oak-desk'],'IndexedDB lamp movement preserves the original desk');same(saved.roomPositions['star-chair'],{x:.285,y:.785},'IndexedDB movement retains concurrent chair coordinates');check(saved.balance===60,'IndexedDB placement does not alter money');
    first.dispose();second.dispose();frame.remove();return{labels,saved};
  })()`);result.labels.forEach(label=>check(true,label));
  await send('Page.reload');await until(async()=>{try{return await evaluate('typeof window.first==="undefined"&&document.readyState==="complete"');}catch(cause){if(/Execution context was destroyed|Cannot find context/.test(cause.message))return false;throw cause;}},'reload');await evaluate(catalogSource+'\n'+ledgerSource);
  const restored=await evaluate('(async()=>{window.reopened=HanziMagicShopLedger.create({window});await reopened.ready();const saved=reopened.snapshot();const duplicate=await reopened.purchase("brass-floor-lamp");reopened.dispose();return{saved,reason:duplicate.reason,balance:duplicate.snapshot.balance}})()');
  same(restored.saved.owned,result.saved.owned,'Real page reload restores the same 25 purchase records');same(restored.saved.roomPositions,result.saved.roomPositions,'Real page reload restores independent lamp and old furniture positions');check(restored.saved.balance===60&&restored.reason==='already-owned'&&restored.balance===60,'Real page reload neither reimports old coins nor double-charges the lamp');check(errors.length===0,'No browser exceptions in the synthetic two-document purchase flow');
 }finally{socket?.close();browser.kill('SIGTERM');await new Promise(r=>{if(browser.exitCode!==null||browser.signalCode!==null)r();else{browser.once('exit',r);setTimeout(r,2000).unref();}});server.closeAllConnections?.();await new Promise(r=>server.close(r));await fsp.rm(profile,{recursive:true,force:true,maxRetries:8,retryDelay:100});}
}
(async()=>{await localChecks();await browserChecks();await fsp.mkdir(OUTPUT,{recursive:true});await fsp.writeFile(path.join(OUTPUT,'paid-floor-lamp-report.json'),JSON.stringify({passed:true,checks,originalIdsAndPrices:ORIGINAL},null,2));console.log('paid-floor-lamp: '+checks.length+' checks passed; original 24 preserved, explicit 60-coin purchase, low-balance protection, independent-document dedupe, reload and independent positions.');})().catch(error=>{console.error(error);process.exitCode=1;});
