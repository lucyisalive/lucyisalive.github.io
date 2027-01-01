'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const base=fs.readFileSync(path.join(__dirname,'magic-shop-ledger.cjs'),'utf8');
const boundary=base.indexOf('\nasync function fallbackTests()');
assert(boundary>0,'Reuse the established isolated storage/lock fixture');
let setup=base.slice(0,boundary);
setup=setup.replace("vm.runInNewContext(catalogSource + '\\n' + ledgerSource, { window: win });","vm.runInNewContext(catalogSource + '\\n' + fs.readFileSync(path.join(__dirname,'../magic-household.js'),'utf8') + '\\n' + ledgerSource, { window: win });");
setup=setup.replace('create({ window: win });','create({ window: win, now: options.now });');
const {sharedStorage,environment}=new Function('require','__dirname',setup+'\nreturn {sharedStorage,environment};')(require,__dirname);
const KEY='hanzi-magic-shop-ledger-v1',LEGACY='hanzi-herbalist-wallet-v1';
const plain=value=>JSON.parse(JSON.stringify(value));
let checks=0;function eq(actual,expected,label){assert.deepEqual(plain(actual),plain(expected),label);checks++;}
const policyRoot={};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../magic-household.js'),'utf8'),{window:policyRoot});
const H=policyRoot.HanziMagicHousehold;
function family(amount=5000){let now=Date.parse('2027-01-01T04:00:00Z');const shared=sharedStorage({[LEGACY]:String(amount),'private-learning':'unchanged'}),e=environment(shared,{now:()=>now});return{...e,shared,day(day){now=Date.parse(day+'T04:00:00Z');},second(){return environment(shared,{now:()=>now});}};}
async function buy(ledger,id,token){const result=await ledger.buySupply(id,token);eq(result.ok,true,'Can buy '+id);return result;}
async function use(ledger,id,target,token){const result=await ledger.useSupply(id,target,token);eq(result.ok,true,'Can use '+id);return result;}
function summary(ledger){const s=ledger.snapshot();return H.summary(s.household,{owned:s.owned,today:ledger.today()});}

(async()=>{
  eq(H.dayKey(Date.parse('2027-01-01T15:59:59Z')),'2027-01-01','Shanghai day before midnight');
  eq(H.dayKey(Date.parse('2027-01-01T16:00:00Z')),'2027-01-02','Shanghai day after midnight');
  eq(H.validDay('2027-02-29'),false,'Invalid dates are rejected');
  eq(H.SUPPLIES.map(x=>[x.id,x.price]),[['cat-food',6],['bird-food',4],['cleaning-ticket',15],['goblin-charm',20],['calming-perfume',20],['wolf-ward',25],['repair-charm',35],['mirror-salt',10],['portrait-oil',15]],'Approved final prices');
  eq(H.SUPPLIES.some(x=>/seed|plant/.test(x.id)),false,'No rejected planting feature');

  const f=family(),l=f.ledger;await l.ready();
  for(const id of ['wizard-cat','golden-bird','rose-copper-mirror','answering-portrait'])eq((await l.purchase(id)).ok,true,'Permanent purchase '+id);
  await l.setRoomPosition('wizard-cat',{x:.2,y:.8});await l.setRoomPosition('answering-portrait',{x:.72,y:.3});
  const original=l.snapshot(),beforeInit=original.balance;
  eq(original.household,null,'Old wallet has no fabricated household history');
  await l.refreshHousehold();
  eq(l.snapshot().balance,beforeInit,'Initialization charges no money');
  eq(summary(l).dust,null,'First week is clean');eq(summary(l).event,null,'No surprise event at installation');
  eq(l.snapshot().owned,original.owned,'Permanent ownership preserved');eq(l.snapshot().roomPositions,original.roomPositions,'Furniture coordinates preserved');
  await buy(l,'cat-food','buy-cat-1');await buy(l,'bird-food','buy-bird-1');
  const beforeFeed=f.shared.data.get(KEY);
  eq((await l.useSupply('cat-food','cat','feed-before-practice')).reason,'practice-required','Opening the room is not practice');
  eq(f.shared.data.get(KEY),beforeFeed,'Invalid care leaves entire record unchanged');
  await l.credit(1,'actual-pass-1',{practiceDay:'2027-01-01'});
  eq(summary(l).practiceToday,true,'Actual pass marks practice day atomically');
  await use(l,'cat-food','cat','feed-cat-1');await use(l,'bird-food','bird','feed-bird-1');
  eq(summary(l).pets.cat.care,1,'Cat care increments');eq(summary(l).pets.bird.care,1,'Bird care increments');
  eq(summary(l).stock['cat-food'],0,'Food consumed once');
  eq((await l.useSupply('cat-food','cat','feed-cat-1')).reason,'duplicate-operation','Exact use replay is harmless');
  eq((await l.useSupply('cat-food','cat','feed-cat-again')).reason,'already-fed','Another operation cannot feed twice the same day');
  await buy(l,'cat-food','buy-cat-replay');
  const balanceAfterBuy=l.snapshot().balance;
  eq((await l.buySupply('cat-food','buy-cat-replay')).spent,0,'Duplicate purchase does not spend twice');
  eq(l.snapshot().balance,balanceAfterBuy,'Duplicate purchase preserves balance');
  eq((await l.buySupply('bird-food','buy-cat-replay')).reason,'operation-conflict','Same operation cannot buy a different item');
  const second=f.second().ledger;await second.ready();
  eq(second.snapshot().household,l.snapshot().household,'Reload keeps inventory and care');
  f.day('2027-01-02');await l.credit(1,'actual-pass-1',{practiceDay:'2027-01-02'});
  eq(summary(l).practiceToday,false,'Replayed reward cannot move its original day');
  eq((await l.credit(1,'future-pass',{practiceDay:'2027-01-03'})).reason,'invalid-credit','Future practice evidence is rejected');
  await l.credit(1,'actual-pass-2',{practiceDay:'2027-01-02'});await use(l,'cat-food','cat','feed-cat-2');
  eq(summary(l).pets.cat.care,2,'Distinct actual practice days grow the pet');

  f.day('2027-01-08');const preWeek=l.snapshot().balance;await l.refreshHousehold();
  const due=summary(l);eq(Boolean(due.dust),true,'One dust problem after seven days');eq(due.event.kind,'goblin','First weekly event');
  eq(l.snapshot().balance,preWeek,'Events never automatically debit money');
  f.day('2027-05-01');await l.refreshHousehold();
  eq(summary(l).dust.id,due.dust.id,'Holiday retains only one dust issue');eq(summary(l).event.id,due.event.id,'Holiday retains one unresolved event');
  const preCleanup=l.snapshot();await buy(l,'cleaning-ticket','clean-buy');await buy(l,'goblin-charm','goblin-buy');
  await use(l,'cleaning-ticket','dust','clean-use');await use(l,'goblin-charm',due.event.id,'goblin-use');
  eq(l.snapshot().roomPositions,original.roomPositions,'Resolving disorder restores unchanged placement data');
  eq(l.snapshot().displayPlaces,original.displayPlaces,'Resolution preserves display selections');
  eq(l.snapshot().balance,preCleanup.balance-35,'One clean plus one goblin costs approved35');
  f.day('2027-05-02');await l.refreshHousehold();eq(summary(l).dust,null,'No holiday catch-up bill next day');eq(summary(l).event,null,'No immediate backlog event');
  f.day('2027-05-08');await l.refreshHousehold();eq(summary(l).event.kind,'temper','Following week rotates event');
  await buy(l,'calming-perfume','perfume-buy');await use(l,'calming-perfume',summary(l).event.id,'perfume-use');
  f.day('2027-05-15');await l.refreshHousehold();eq(summary(l).event.kind,'wolf','Third event is wolf');
  for(let i=0;i<20;i++)await l.credit(1,'wolf-practice-'+i,{practiceDay:'2027-05-15'});
  eq(summary(l).event.phase,'warning','Twenty same-day passes do not skip wolf warning');
  await buy(l,'wolf-ward','ward-buy');await use(l,'wolf-ward','door','ward-door');
  eq(summary(l).stock['wolf-ward'],1,'Posting first portal reserves one whole set');
  eq((await l.useSupply('wolf-ward','door','ward-door-again')).reason,'already-placed','Same portal cannot consume another set');
  await use(l,'wolf-ward','window','ward-window');eq(summary(l).stock['wolf-ward'],1,'Second portal uses the same reserved set');
  const preWolf=l.snapshot().balance;f.day('2027-05-16');await l.credit(1,'wolf-arrival-pass',{practiceDay:'2027-05-16'});
  eq(summary(l).event,null,'Protected wolf visit resolves');eq(summary(l).stock['wolf-ward'],0,'One set consumed only at successful defense');
  eq(summary(l).lastOutcome.result,'defended','A persistent wolf outcome remains visible');eq(l.snapshot().balance,preWolf+1,'No hidden repair fee after protection');
  eq((await l.useSupply('repair-charm','old-wolf','bad-repair')).reason,'no-event','Protected visit cannot also charge repair');
  f.day('2027-05-23');await l.refreshHousehold();eq(summary(l).event.kind,'mirror','Owned mirror enables its optional event');
  await buy(l,'mirror-salt','mirror-buy');await use(l,'mirror-salt',summary(l).event.id,'mirror-use');
  f.day('2027-05-30');await l.refreshHousehold();eq(summary(l).event.kind,'portrait','Owned portrait enables its optional event');
  await buy(l,'portrait-oil','portrait-buy');await use(l,'portrait-oil',summary(l).event.id,'portrait-use');
  eq(l.snapshot().owned,original.owned,'All permanent possessions remain owned after events');
  eq(f.shared.data.get('private-learning'),'unchanged','No learning storage writes');

  // Unprotected and partially activated defenses are mutually exclusive paths.
  let wolf=H.make('2027-01-01');wolf.eventRound=2;
  wolf=H.advance(wolf,{today:'2027-01-08',practiceDay:'2027-01-08',practiceEventId:'w1'}).state;
  let arrival=H.advance(wolf,{today:'2027-01-09',practiceDay:'2027-01-09',practiceEventId:'w2'});
  eq(arrival.state.event.phase,'repair','Unprotected arrival leaves repairable marks');
  eq(arrival.state.lastOutcome.effect,'wolf-arrived','Arrival feedback persisted');
  let repairs=H.buy(arrival.state,'repair-charm',{today:'2027-01-09',balance:35,operationId:'repairbuy'});
  let repaired=H.use(repairs.state,'repair-charm',repairs.state.event.id,{today:'2027-01-09',operationId:'repairuse'});
  eq(repaired.state.event,null,'Repair resolves only damaged event');eq(repaired.result.used,1,'Repair consumes one spell');
  let protectedOne=H.buy(wolf,'wolf-ward',{today:'2027-01-08',balance:25,operationId:'wardbuy'}).state;
  protectedOne=H.use(protectedOne,'wolf-ward','door',{today:'2027-01-08',operationId:'door'}).state;
  protectedOne=H.advance(protectedOne,{today:'2027-01-09',practiceDay:'2027-01-09',practiceEventId:'w2'}).state;
  eq(protectedOne.event,null,'An activated whole-house set cannot create an extra repair bill');
  eq(protectedOne.lastOutcome.result,'defended','Partial manual placement safely finishes the same set');
  let noExtras=H.make('2027-01-01');noExtras.eventRound=3;
  eq(H.advance(noExtras,{today:'2027-01-08'}).state.event.kind,'goblin','Unowned mirror/portrait events are excluded');

  // Competing documents cannot spend or use the same last unit twice.
  const race=family(1006),ra=race.ledger;await ra.ready();await ra.purchase('wizard-cat');await ra.refreshHousehold();
  const rb=race.second().ledger;await rb.ready();
  const purchased=await Promise.all([ra.buySupply('cat-food','race-a'),rb.buySupply('cat-food','race-b')]);
  eq(purchased.filter(result=>result.ok).length,1,'Only one competing purchase can spend the last6coins');
  eq(JSON.parse(race.shared.data.get(KEY)).balance,0,'Concurrent purchase never overdrafts');
  await ra.credit(1,'race-practice',{practiceDay:'2027-01-01'});
  const consumed=await Promise.all([ra.useSupply('cat-food','cat','use-a'),rb.useSupply('cat-food','cat','use-b')]);
  eq(consumed.filter(result=>result.ok).length,1,'Same-day concurrent care consumes once');
  eq(JSON.parse(race.shared.data.get(KEY)).household.pets.cat.careDays.length,1,'Only one growth day committed');

  // Quota failure is all-or-nothing, and stable reward/practice replay is safe.
  const failed=family(1006),fl=failed.ledger;await fl.ready();await fl.purchase('wizard-cat');
  const committed=failed.shared.data.get(KEY);failed.shared.failWrites=true;
  eq((await fl.buySupply('cat-food','quota-buy')).ok,false,'Write failure never reports purchase success');
  eq(failed.shared.data.get(KEY),committed,'Failed buy preserves full wallet and absent household');
  eq((await fl.credit(1,'quota-pass',{practiceDay:'2027-01-01'})).ok,false,'Failed practice reward is not published');
  await assert.rejects(fl.exportBackup(),/storage-unavailable/);checks++;
  failed.shared.failWrites=false;await fl.retry();
  eq((await fl.credit(1,'quota-pass',{practiceDay:'2027-01-01'})).credited,1,'Failed reward and day can retry exactly once');
  eq((await fl.credit(1,'quota-pass',{practiceDay:'2027-01-01'})).credited,0,'Repeated reward remains deduplicated');
  await buy(fl,'cat-food','quota-buy');await use(fl,'cat-food','cat','quota-care');
  const backup=await fl.exportBackup();eq(backup.format,'hanzi-magic-cottage-backup','Backup format');
  eq(backup.ledger.events.includes('quota-pass'),true,'Full backup keeps reward dedupe events');
  eq(backup.ledger.household.operations.some(op=>op.id==='quota-care'),true,'Full backup keeps consumption idempotence');
  backup.ledger.balance=99999;eq(fl.snapshot().balance,1,'Export is a detached clone');
  const latest=failed.second().ledger;await latest.ready();await latest.credit(5,'peer-credit');
  eq((await fl.exportBackup()).ledger.balance,6,'Backup re-reads latest committed cross-document balance');

  // Thirty distinct care days unlock permanent milestones, never consecutive attendance.
  const growth=family(5000),gl=growth.ledger;await gl.ready();await gl.purchase('wizard-cat');
  for(let i=0;i<30;i++){
    const day=H.plusDays('2027-01-01',i*2);growth.day(day);
    await gl.credit(1,'growth-pass-'+i,{practiceDay:day});await gl.buySupply('cat-food','growth-food-'+i);await gl.useSupply('cat-food','cat','growth-care-'+i);
    if([4,14,29].includes(i))eq(summary(gl).pets.cat.level,i===4?1:i===14?2:3,'Permanent growth milestone');
  }
  eq(summary(gl).pets.cat.care,30,'Skipped days do not reset cumulative care');
  const growthBalance=gl.snapshot().balance;growth.day('2030-01-01');await gl.refreshHousehold();
  eq(summary(gl).pets.cat.care,30,'Long absence never removes pet growth');eq(gl.snapshot().balance,growthBalance,'Long absence never charges care debt');
  eq((await gl.useSupply('cat-food','cat','no-practice-later')).reason,'practice-required','Calendar movement is not practice');
  eq(H.summary(gl.snapshot().household,{owned:gl.snapshot().owned,today:'2030-01-01'}).pets.cat.nextMilestone,null,'Last milestone remains complete');
  const oldJournal=family();await oldJournal.ledger.ready();oldJournal.day('2027-01-03');
  await oldJournal.ledger.credit(1,'late-pass',{practiceDay:'2027-01-01'});
  eq(summary(oldJournal.ledger).practiceToday,false,'Late journal replay preserves original practice date');
  eq(oldJournal.ledger.snapshot().household.practiceDays.includes('2027-01-01'),true,'Late journal retains genuine earlier evidence');
  const unbound=family();await unbound.ledger.ready();await unbound.ledger.credit(1,'pre-feature-reward');
  const unboundBalance=unbound.ledger.snapshot().balance;unbound.day('2027-01-02');
  eq((await unbound.ledger.credit(1,'pre-feature-reward',{practiceDay:'2027-01-02'})).credited,0,'Old reward replay cannot mint money');
  eq(unbound.ledger.snapshot().balance,unboundBalance,'Old reward balance remains unchanged');
  eq(unbound.ledger.snapshot().household,null,'Unbound old reward cannot fabricate a practice day');
  const noPets=family();await noPets.ledger.ready();await noPets.ledger.refreshHousehold();
  eq((await noPets.ledger.buySupply('cat-food','no-cat')).reason,'pet-not-owned','Cannot buy food for an unowned pet');
  eq((await noPets.ledger.buySupply('mirror-salt','no-mirror')).reason,'item-not-owned','Conditional supplies require matching possession');
  eq((await noPets.ledger.buySupply('__proto__','bad-item')).reason,'invalid-supply','Prototype property is not a supply');
  const raw=JSON.parse(failed.shared.data.get(KEY));raw.household.stock['cat-food']=-1;failed.shared.data.set(KEY,JSON.stringify(raw));
  const corrupt=failed.second().ledger;eq((await corrupt.ready()).error,'corrupt-household','Corrupt household state is preserved, not reset');
  eq(JSON.parse(failed.shared.data.get(KEY)).household.stock['cat-food'],-1,'Corrupt original is never overwritten by migration');
  console.log('household-ledger: '+checks+' checks passed; approved costs, weekly caps, real-day care, wolf alternatives, atomic races/failures, preserved ownership/placement and full authoritative backup.');
})().catch(error=>{console.error(error);process.exitCode=1;});
