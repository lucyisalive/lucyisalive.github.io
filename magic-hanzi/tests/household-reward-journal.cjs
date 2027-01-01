'use strict';
// Exercise the real room reward journal with isolated ledger/clock fixtures.
// The existing full-game integration tests prove teaching is not a formal pass.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'herbalist-room-integration.cjs'),'utf8');
const start=source.indexOf('function roomFixture('),end=source.indexOf('\nfunction verifyTwoPassProgress',start);
assert(start>=0&&end>start,'Established real room fixture must be available');
let fixture=source.slice(start,end)
 .replace('function roomFixture({','function roomFixture({ledger, household, initialStorage, initialNow, ')
 .replace('let now=0,timerId=0;','let now=initialNow ?? Date.parse("2027-01-01T04:00:00Z"),timerId=0;')
 .replace('storage=new Map()','storage=initialStorage || new Map()');
const marker="    for(const name of ['HanziDuneStory'";
assert(fixture.includes(marker),'Fixture injection point is stable');
fixture=fixture.replace(marker,"    window.HanziMagicShopLedger={create:()=>ledger};window.HanziMagicHousehold=household;\n"+marker);
const roomFixture=new Function('require','__dirname','vm','fs','path',fixture+'\nreturn roomFixture;')(require,__dirname,vm,fs,path);
const KEY='hanzi-magic-shop-pending-rewards-v1',PREFIX=KEY+':';
const at=day=>Date.parse(day+'T04:00:00Z');
const HH={dayKey(value){return new Date(value+8*3600000).toISOString().slice(0,10);}};
let checks=0;
function check(actual,expected,message){assert.deepEqual(actual,expected,message);checks++;}
const plain=value=>JSON.parse(JSON.stringify(value));
function fakeLedger(shared){
 const state=shared||{balance:0,events:new Set(),practiceDays:new Set()},calls=[];
 let failed=false,healthy=true;
 const snapshot=()=>({balance:state.balance,owned:[],revision:state.events.size,ready:healthy,error:healthy?null:'storage-unavailable',storage:'indexeddb'});
 const ledger={calls,state,snapshot,
  ready:async()=>snapshot(),retry:async()=>snapshot(),subscribe:()=>()=>{},
  refreshHousehold:async input=>({ok:true,snapshot:snapshot(),input}),
  async credit(amount,id,metadata){
   calls.push({amount,id,metadata:metadata===undefined?undefined:plain(metadata)});
   if(failed)return{ok:false,reason:'storage-unavailable',snapshot:snapshot()};
   if(state.events.has(id))return{ok:true,credited:0,reason:'duplicate-event',snapshot:snapshot()};
   state.events.add(id);state.balance+=amount;
   if(metadata?.practiceDay)state.practiceDays.add(metadata.practiceDay);
   return{ok:true,credited:amount,snapshot:snapshot()};
  },
  setFailure(value){failed=value;},setHealthy(value){healthy=value;},
 };
 return ledger;
}
function make({ledger=fakeLedger(),storage=new Map(),day='2027-01-01'}={}){
 return{...roomFixture({ledger,household:HH,initialStorage:storage,initialNow:at(day),rewardEvent:(kind,count)=>'round:synthetic:'+kind+':'+count}),ledger};
}
async function flush(){for(let i=0;i<45;i++)await Promise.resolve();}
const journal=(storage,id)=>{const raw=storage.get(PREFIX+encodeURIComponent(id));return raw?JSON.parse(raw):null;};
(async()=>{
 // A failed first commit exposes the durable journal as well as credit input.
 {
  const ledger=fakeLedger();ledger.setFailure(true);const e=make({ledger});await flush();
  e.room.pass(1,0);const id='round:synthetic:pass:1';
  check(journal(e.storage,id)?.practiceDay,'2027-01-01','A real pass persists its actual day alongside its stable reward ID');
  await flush();check(ledger.calls.at(-1)?.metadata?.practiceDay,'2027-01-01','The same day reaches the atomic credit transaction');
  check(ledger.state.balance,0,'Failed credit cannot grant uncommitted money');
  check(journal(e.storage,id)?.amount,1,'Failed credit retains its pending reward');
  ledger.setFailure(false);await e.room.retryCoins();await flush();
  check(ledger.state.balance,1,'Successful retry grants the original one coin');
  check(Array.from(ledger.state.practiceDays),['2027-01-01'],'Successful retry records the original practice day');
  check(journal(e.storage,id),null,'Only committed credit removes the pending journal');
  await e.room.retryCoins();await flush();check(ledger.state.balance,1,'Later retries do not recreate settled coins');
 }
 // Close with a failed January1 reward, reopen January2, and recover it.
 {
  const storage=new Map(),failed=fakeLedger();failed.setFailure(true);const old=make({ledger:failed,storage});await flush();old.room.pass(1,0);await flush();
  const recovered=fakeLedger(),reopened=make({ledger:recovered,storage,day:'2027-01-02'});await flush();
  check(recovered.calls[0]?.metadata?.practiceDay,'2027-01-01','Cross-day startup replays the stored day instead of today');
  check(Array.from(recovered.state.practiceDays),['2027-01-01'],'Yesterday reward does not manufacture a practice today');
  check(recovered.state.balance,1,'Cross-day recovery still grants the waiting coin');
  check(storage.size,0,'Successful startup replay removes only completed pending keys');
  reopened.room.pass(2,0);await flush();
  check(recovered.calls.at(-1)?.metadata?.practiceDay,'2027-01-02','A genuinely new pass records the new day');
 }
 // Historical v1 logs deliberately have no date evidence.
 for(const aggregate of [false,true]){
  const id='old:'+String(aggregate),storage=new Map();
  storage.set(aggregate?KEY:PREFIX+encodeURIComponent(id),JSON.stringify(aggregate?{version:1,events:[{id,amount:1}]}:{version:1,id,amount:1}));
  const e=make({storage,day:'2027-01-02'});await flush();
  check(e.ledger.state.balance,1,'Undated '+(aggregate?'aggregate':'single-key')+' reward remains payable');
  check(e.ledger.calls[0]?.metadata?.practiceDay,undefined,'An old log without date is not relabelled as today');
  check(e.ledger.state.practiceDays.size,0,'An undated old log cannot unlock daily care');
  check(storage.size,0,'Only successfully repaid historical log is removed');
 }
 // An old undated writer cannot erase date evidence already present elsewhere.
 for(const singleDay of [undefined,'2027-01-02']){
  const id='mixed:'+String(singleDay),storage=new Map([
   [KEY,JSON.stringify({version:1,events:[{id,amount:1,practiceDay:'2027-01-01'}]})],
   [PREFIX+encodeURIComponent(id),JSON.stringify({version:1,id,amount:1,...(singleDay?{practiceDay:singleDay}:{})})]
  ]);
  const e=make({storage,day:'2027-01-03'});await flush();
  check(e.ledger.calls[0]?.metadata?.practiceDay,'2027-01-01','First known date survives a duplicate single-key '+(singleDay?'conflicting':'undated')+' record');
  check(e.ledger.state.balance,1,'Two journal formats describing one event pay once');
  check(storage.size,0,'Both committed representations are cleaned together');
 }
 // Two tabs replaying an identical durable event must not duplicate its credit.
 {
  const id='same-tab-event',storage=new Map([[PREFIX+id,JSON.stringify({version:1,id,amount:1,practiceDay:'2027-01-01'})]]),shared={balance:0,events:new Set(),practiceDays:new Set()};
  const a=make({ledger:fakeLedger(shared),storage}),b=make({ledger:fakeLedger(shared),storage});await flush();
  check(shared.balance,1,'Concurrent synthetic tabs preserve reward deduplication');
  check(Array.from(shared.practiceDays),['2027-01-01'],'Concurrent tabs preserve one actual practice date');
  await a.room.retryCoins();await b.room.retryCoins();await flush();check(shared.balance,1,'Both tabs can retry without double reward');
 }
 // Visual restoration and the separate five-coin completion are not practice.
 {
  const e=make();await flush();e.room.arrive(8,0);e.room.restoreStage('herbs',8,true);e.room.showWriting(false);e.room.finishEnding();await flush();
  check(e.ledger.calls.length,0,'Arrive, restore, writing visibility and ending controls create no practice credit');
  e.room.finale(false,20,0,true);await flush();
  check(e.ledger.calls.at(-1)?.amount,5,'The unchanged completion bonus is still five coins');
  check(e.ledger.calls.at(-1)?.metadata?.practiceDay,undefined,'Completion bonus cannot mark a separate practice day');
  check(e.ledger.state.practiceDays.size,0,'Restored completion does not unlock pet care');
 }
 // Keep the actual day through an in-page midnight and an unsuccessful retry.
 {
  const ledger=fakeLedger();ledger.setFailure(true);const e=make({ledger});await flush();e.room.pass(1,0);await flush();e.advance(86400000);
  await e.room.retryCoins();await flush();check(journal(e.storage,'round:synthetic:pass:1')?.practiceDay,'2027-01-01','Failure after midnight retains the original durable day');
  ledger.setFailure(false);await e.room.retryCoins();await flush();check(Array.from(ledger.state.practiceDays),['2027-01-01'],'A later successful retry retains the in-memory original day');
  e.room.pass(2,0);await flush();check(ledger.calls.at(-1)?.metadata?.practiceDay,'2027-01-02','Settlement deletes the old map entry so the next pass can mark today');
 }
 {
  const id='bad-calendar-day',storage=new Map([[PREFIX+id,JSON.stringify({version:1,id,amount:1,practiceDay:'2027-02-31'})]]),e=make({storage});await flush();
  check(e.ledger.calls.length,0,'Malformed calendar evidence is not silently credited as today');
  check(storage.has(PREFIX+id),true,'Unreadable date evidence is preserved rather than discarded');
 }
 console.log('household-reward-journal: '+checks+' checks passed; formal pass metadata, safe failed/cross-day replay, legacy dates, duplicate tabs and visual isolation.');
})().catch(error=>{console.error(error);process.exitCode=1;});
