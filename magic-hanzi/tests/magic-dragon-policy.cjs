'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root={};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../magic-dragon-policy.js'),'utf8'),{window:root});const P=root.HanziMagicDragon,plain=x=>JSON.parse(JSON.stringify(x));let checks=0;
function eq(a,b,label){assert.deepEqual(plain(a),plain(b),label);checks++;}const day=n=>new Date(Date.UTC(2027,0,1+n)).toISOString().slice(0,10);
eq(P.SUPPLIES.map(x=>[x.id,x.price]),[['hellfire-kindling',20],['sulfur-truffle',8],['obsidian-grapes',8],['moonlight-beetle',10],['lava-snail',10],['storm-crystal',12],['meteor-fragment',12]],'Approved seven consumables and prices');
eq(P.dayKey(Date.parse('2027-01-01T16:00:00Z')),'2027-01-02','Calendar uses the existing China practice day');
eq(P.validDay('2027-02-29'),false,'Invalid calendar date rejected');eq(P.safeName('<script>'),null,'Markup name rejected');eq(P.safeName('a'.repeat(13)),null,'Overlong name rejected');eq(P.safeName('  小龙  Luna  '),'小龙 Luna','Safe short name normalized');
let state=null,balance=600,usedFire=0;
const apply=(fn,...args)=>{const r=fn(state,...args);if(r.changed){state=r.state;balance-=r.result.spent||0;}return r;};
eq(P.summary(state,{today:day(0)}).nextEgg.type,'ember','First visible egg is deterministic');eq(P.summary(state,{today:day(0)}).minimumPracticeDays,15,'Transparent minimum practice days');
for(let round=0;round<3;round++){
 const start=round*16,before=balance,type=['ember','moon','moss'][round];
 eq(apply(P.buyEgg,{today:day(start),balance,operationId:'egg:'+round}).result.spent,60,'Egg costs60 with no extra bowl fee');eq(P.summary(state,{today:day(start)}).active.type,type,'Visible type rotation matches purchased egg');
 const fixed=JSON.stringify(state);eq(P.buyEgg(state,{today:day(start),balance,operationId:'second:'+round}).result.reason,'dragon-active','Only one dragon can be active');eq(P.summary(state,{today:day(start+100)}).active.hatchCount,0,'Opening after a long absence does not hatch eggs');eq(JSON.stringify(state),fixed,'Summary and offline time do not mutate state');
 eq(apply(P.buySupply,'hellfire-kindling',{today:day(start),balance,operationId:'fire:'+round}).result.spent,20,'One20 fire purchase covers the round');
 eq(P.useSupply(state,'hellfire-kindling',{today:day(start),practiceToday:false}).result.reason,'practice-required','No practice means no active care');
 for(let n=0;n<15;n++){
  const today=day(start+n),id=n<3?'hellfire-kindling':n<7?(n%2?'sulfur-truffle':'obsidian-grapes'):n<11?(n%2?'moonlight-beetle':'lava-snail'):(n%2?'storm-crystal':'meteor-fragment');
  if(n>=3)eq(apply(P.buySupply,id,{today,balance,operationId:'food:'+round+':'+n}).result.ok,true,'Correct stage food can be bought');
  const beforeUse=JSON.stringify(state),op='care:'+round+':'+n,r=apply(P.useSupply,id,{today,practiceToday:true,operationId:op});eq(r.result.ok,true,'Each distinct practice day accepts one active care');if(n<3)usedFire+=r.result.used;
  eq(P.useSupply(state,id,{today,practiceToday:true,operationId:op}).result.reason,'duplicate-operation','Exact care replay is idempotent');eq(P.useSupply(state,id,{today,practiceToday:true,operationId:op+':again'}).result.reason,'already-cared','Second daily care cannot consume inventory');
  if(n===2){eq(P.summary(state,{today,practiceToday:true}).active.stage,'hatchling','Third active care hatches the dragon');eq(P.useSupply(state,'sulfur-truffle',{today,practiceToday:true}).result.reason,'already-cared','Hatch day cannot also count as a feeding day');}
  if([6,10,14].includes(n))eq(P.summary(state,{today}).active.stage,n===6?'juvenile':n===10?'growing':'adult','Four feedings complete each growth stage');
  if(n<14)eq(P.release(state,{today}).result.reason,'dragon-not-adult','Young dragon cannot be released early');
  assert.notEqual(JSON.stringify(state),beforeUse);
 }
 eq(before-balance,200,'Full15-day cycle costs exactly200');eq(state.current.hatchDays.length,3,'Exactly three hatch dates');eq(state.current.feedDays.length,12,'Exactly twelve feeding dates');
 eq(apply(P.setName,'月下小龙 '+(round+1),{today:day(start+14),operationId:'name:'+round}).result.ok,true,'Short custom name may be saved without a fee');
 const release=apply(P.release,{today:day(start+14),operationId:'release:'+round});eq(release.result.spent,0,'Voluntary release has no fee or refund');eq(state.memories.length,round+1,'One memory is retained per released dragon');eq(state.memories[round].type,type,'Memory keeps color/type identity');eq(state.memories[round].releasedDay,day(start+14),'Memory keeps release date');eq(P.release(state,{today:day(start+14),operationId:'release:'+round}).result.reason,'duplicate-operation','Double release never adds another memory');
}
eq(balance,0,'Three cycles never refund or create coins');eq(usedFire,3,'Exactly one kindling is consumed per three-day hatch');
eq(P.summary(state,{today:day(50)}).nextEgg.type,'ember','The three visible types repeat without random draws');
eq(P.buyEgg(state,{today:'2026-12-31',balance:60,operationId:'clock-back-egg'}).result.reason,'clock-rollback','Clock rollback cannot start another paid cycle before previous growth and release');
const extended={...state,unrelatedFutureField:{keep:true}};eq(P.validate(extended).unrelatedFutureField,{keep:true},'Unknown state fields survive validation');
eq(P.buySupply(state,'toString',{today:day(50),balance:100}).result.reason,'invalid-supply','Inherited object keys are not supplies');
assert.throws(()=>P.validate({...state,careDays:['2027-01-01','2027-01-01']}),/corrupt-dragon/);checks++;
console.log('magic-dragon-policy: '+checks+' checks passed; deterministic types, exact200/15-day cycle, daily limits, finite kindling, safe names, memories, replay and zero automatic aging.');
