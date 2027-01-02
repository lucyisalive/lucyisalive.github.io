(function(root){
 'use strict';
 // Pure optional cottage rules. Practice evidence and the atomic coin write
 // belong to the caller; this module never opens storage, timers or a network.
 const clone=x=>JSON.parse(JSON.stringify(x)),object=x=>x&&typeof x==='object'&&!Array.isArray(x),integer=x=>Number.isSafeInteger(x)&&x>=0;
 const TYPES=Object.freeze([
  Object.freeze({type:'ember',name:'余烬',color:'暗铜红',temperament:'好奇大胆',horns:'短鳍耳与小颈棘'}),
  Object.freeze({type:'moon',name:'霜月',color:'月银蓝',temperament:'安静机敏',horns:'后掠鳍耳与银色颈棘'}),
  Object.freeze({type:'moss',name:'苔芽',color:'古苔绿',temperament:'温厚顽皮',horns:'叶状鳍耳与苔色颈棘'})
 ]),TYPE_BY_ID=Object.freeze(Object.fromEntries(TYPES.map(x=>[x.type,x])));
 const SUPPLIES=Object.freeze([
  ['hellfire-kindling','地狱火种',20,'egg','一份覆盖本轮三个孵化日；每天练习后主动添火，不因离线熄灭。'],
  ['sulfur-truffle','硫磺松露',8,'hatchling','幼龙食物，一份计一个有效喂养日。'],
  ['obsidian-grapes','黑曜石葡萄',8,'hatchling','幼龙食物，与硫磺松露任选一种。'],
  ['moonlight-beetle','月光甲虫',10,'juvenile','少年龙食物，一份计一个有效喂养日。'],
  ['lava-snail','熔岩蜗牛',10,'juvenile','少年龙食物，与月光甲虫任选一种。'],
  ['storm-crystal','雷暴结晶',12,'growing','成长龙食物，一份计一个有效喂养日。'],
  ['meteor-fragment','流星碎屑',12,'growing','成长龙食物，与雷暴结晶任选一种。']
 ].map(([id,name,price,stage,description])=>Object.freeze({id,name,price,stage,description}))),SUPPLIES_BY_ID=Object.freeze(Object.fromEntries(SUPPLIES.map(x=>[x.id,x])));
 function fail(reason){const e=new Error(reason);e.reason=reason;return e;}
 function validDay(d){if(typeof d!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(d))return false;const n=Date.parse(d+'T00:00:00Z');return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===d;}
 function dayKey(at=Date.now()){const n=Number(at);if(!Number.isFinite(n))throw fail('invalid-day');return new Date(n+28800000).toISOString().slice(0,10);}
 function safeName(value){if(typeof value!=='string')return null;const s=value.trim().replace(/\s+/g,' ');return s&&Array.from(s).length<=12&&/^[\p{L}\p{N}· _-]+$/u.test(s)?s:null;}
 function make(){return{schema:1,roundCounter:0,current:null,stock:{},careDays:[],operations:[],memories:[],outcomeCounter:0,lastOutcome:null};}
 function dates(a){return Array.isArray(a)&&a.every(validDay)&&new Set(a).size===a.length;}
 function validate(value){
  const bad=()=>{throw fail('corrupt-dragon');};
  if(!object(value)||value.schema!==1||!integer(value.roundCounter)||!integer(value.outcomeCounter)||!object(value.stock)||!dates(value.careDays)||!Array.isArray(value.operations)||!Array.isArray(value.memories))bad();
  if(Object.values(value.stock).some(n=>!integer(n)))bad();
  const operationIds=new Set();value.operations.forEach(op=>{if(!object(op)||typeof op.id!=='string'||!op.id||operationIds.has(op.id)||typeof op.action!=='string'||typeof op.target!=='string')bad();operationIds.add(op.id);});
  const ids=new Set();value.memories.forEach(m=>{if(!object(m)||typeof m.id!=='string'||!m.id||ids.has(m.id)||!Object.hasOwn(TYPE_BY_ID,m.type)||safeName(m.name)!==m.name||!validDay(m.purchasedDay)||!validDay(m.hatchedDay)||!validDay(m.adultDay)||!validDay(m.releasedDay)||m.purchasedDay>m.hatchedDay||m.hatchedDay>m.adultDay||m.adultDay>m.releasedDay||typeof m.scale!=='string')bad();ids.add(m.id);});
  if(value.current!==null){const c=value.current;if(!object(c)||typeof c.id!=='string'||!c.id||ids.has(c.id)||!Object.hasOwn(TYPE_BY_ID,c.type)||safeName(c.name)!==c.name||!validDay(c.purchasedDay)||!dates(c.hatchDays)||!dates(c.feedDays)||c.hatchDays.length>3||c.feedDays.length>12||typeof c.fireReady!=='boolean'||(c.hatchDays.length>0&&!c.fireReady)||(c.feedDays.length>0&&c.hatchDays.length!==3))bad();
   const all=[...c.hatchDays,...c.feedDays];if(new Set(all).size!==all.length||all.some((d,i)=>!value.careDays.includes(d)||d<c.purchasedDay||(i>0&&d<=all[i-1]))||c.feedDays.some(d=>d<=c.hatchDays[2])||(c.fireReady&&c.hatchDays.length===0))bad();}
  if(value.lastOutcome!==null&&(!object(value.lastOutcome)||typeof value.lastOutcome.id!=='string'||typeof value.lastOutcome.effect!=='string'||!validDay(value.lastOutcome.day)))bad();
  return clone(value);
 }
 const stateOf=value=>value==null?make():validate(value);
 function stage(c){return c.hatchDays.length<3?'egg':c.feedDays.length<4?'hatchling':c.feedDays.length<8?'juvenile':c.feedDays.length<12?'growing':'adult';}
 function duplicate(s,id,action,target){if(id===undefined||id===null)return null;if(typeof id!=='string'||!id||id.length>200)return{ok:false,reason:'invalid-operation'};const op=s.operations.find(x=>x.id===id);if(!op)return null;return op.action===action&&op.target===target?{ok:true,reason:'duplicate-operation',spent:0,used:0,effect:null}:{ok:false,reason:'operation-conflict'};}
 function remember(s,id,action,target){if(id!==undefined&&id!==null)s.operations.push({id,action,target});}
 function out(s,effect,today,dragonId){if(!integer(s.outcomeCounter+1))throw fail('dragon-overflow');s.outcomeCounter++;s.lastOutcome={id:'dragon-outcome:'+s.outcomeCounter,effect,day:today,dragonId};}
 function result(value,reason){return{state:value,changed:false,result:{ok:false,reason}};}
 function context(options){if(!validDay(options.today))throw fail('invalid-day');return options;}
 function buyEgg(value,options={}){
  const {today,balance=0,operationId,name}=context(options),s=stateOf(value),target=name===undefined?'':String(name),replay=duplicate(s,operationId,'egg',target);if(replay)return{state:value,changed:false,result:replay};
  if(s.current)return result(value,'dragon-active');if(s.careDays.some(d=>d>today)||s.memories.some(m=>m.releasedDay>today))return result(value,'clock-rollback');if(!integer(balance)||balance<60)return result(value,'insufficient-balance');const type=TYPES[s.roundCounter%TYPES.length],chosen=name===undefined?type.name:safeName(name);if(!chosen)return result(value,'invalid-name');
  if(!integer(s.roundCounter+1))throw fail('dragon-overflow');s.roundCounter++;s.current={id:'dragon:'+s.roundCounter,type:type.type,name:chosen,purchasedDay:today,hatchDays:[],feedDays:[],fireReady:false};remember(s,operationId,'egg',target);out(s,'dragon-egg',today,s.current.id);
  return{state:s,changed:true,result:{ok:true,spent:60,used:0,effect:'dragon-egg',target:s.current.id}};
 }
 function buySupply(value,id,options={}){
  const {today,balance=0,operationId}=context(options),item=Object.hasOwn(SUPPLIES_BY_ID,id)?SUPPLIES_BY_ID[id]:null;if(!item)return result(value,'invalid-supply');const s=stateOf(value),replay=duplicate(s,operationId,'buy',id);if(replay)return{state:value,changed:false,result:replay};if(!s.current)return result(value,'no-dragon');if(id==='hellfire-kindling'&&(s.current.fireReady||(s.stock[id]||0)>0))return result(value,'fire-already-ready');if(!integer(balance)||balance<item.price)return result(value,'insufficient-balance');if(!integer((s.stock[id]||0)+1))throw fail('dragon-overflow');s.stock[id]=(s.stock[id]||0)+1;remember(s,operationId,'buy',id);return{state:s,changed:true,result:{ok:true,spent:item.price,used:0,effect:null,bought:id}};
 }
 function useSupply(value,id,options={}){
  const {today,practiceToday=false,operationId}=context(options),item=Object.hasOwn(SUPPLIES_BY_ID,id)?SUPPLIES_BY_ID[id]:null;if(!item)return result(value,'invalid-supply');const s=stateOf(value),replay=duplicate(s,operationId,'use',id);if(replay)return{state:value,changed:false,result:replay};const c=s.current;if(!c)return result(value,'no-dragon');if(!practiceToday)return result(value,'practice-required');if(s.careDays.includes(today))return result(value,'already-cared');const before=stage(c);if(before==='adult')return result(value,'already-grown');if(item.stage!==before)return result(value,'wrong-stage');if(today<c.purchasedDay||[...c.hatchDays,...c.feedDays].some(d=>d>today))return result(value,'clock-rollback');let used=0,effect;
  if(before==='egg'){if(!c.fireReady){if(!(s.stock[id]>0))return result(value,'insufficient-stock');s.stock[id]--;used=1;c.fireReady=true;}c.hatchDays.push(today);effect=c.hatchDays.length===3?'dragon-hatch':'dragon-warm';}
  else{if(!(s.stock[id]>0))return result(value,'insufficient-stock');s.stock[id]--;used=1;c.feedDays.push(today);const after=stage(c);effect=after==='adult'?'dragon-adult':after!==before?'dragon-grow':'dragon-feed';}
  s.careDays.push(today);remember(s,operationId,'use',id);out(s,effect,today,c.id);return{state:s,changed:true,result:{ok:true,spent:0,used,effect,target:c.id}};
 }
 function release(value,options={}){
  const {today,operationId}=context(options),s=stateOf(value),replay=duplicate(s,operationId,'release','');if(replay)return{state:value,changed:false,result:replay};const c=s.current;if(!c)return result(value,'no-dragon');if(stage(c)!=='adult')return result(value,'dragon-not-adult');if(today<c.feedDays[11])return result(value,'clock-rollback');const type=TYPE_BY_ID[c.type];s.memories.push({id:c.id,type:c.type,name:c.name,color:type.color,temperament:type.temperament,purchasedDay:c.purchasedDay,hatchedDay:c.hatchDays[2],adultDay:c.feedDays[11],releasedDay:today,scale:type.color+'鳞片'});s.current=null;remember(s,operationId,'release','');out(s,'dragon-release',today,c.id);return{state:s,changed:true,result:{ok:true,spent:0,used:0,effect:'dragon-release',target:c.id}};
 }
 function setName(value,name,options={}){const {today,operationId}=context(options),chosen=safeName(name);if(!chosen)return result(value,'invalid-name');const s=stateOf(value),replay=duplicate(s,operationId,'name',chosen);if(replay)return{state:value,changed:false,result:replay};if(!s.current)return result(value,'no-dragon');s.current.name=chosen;remember(s,operationId,'name',chosen);out(s,'dragon-name',today,s.current.id);return{state:s,changed:true,result:{ok:true,spent:0,used:0,effect:'dragon-name',target:s.current.id}};}
 function summary(value,options={}){
  const {today,practiceToday=false}=context(options),s=stateOf(value),c=s.current;let active=null;if(c){const type=TYPE_BY_ID[c.type],phase=stage(c),progress=phase==='egg'?c.hatchDays.length:phase==='adult'?4:c.feedDays.length%4;active={...clone(c),...type,name:c.name,stage:phase,hatchCount:c.hatchDays.length,feedCount:c.feedDays.length,stageProgress:progress,stageTarget:phase==='egg'?3:4,caredToday:s.careDays.includes(today),canCare:practiceToday&&!s.careDays.includes(today)&&phase!=='adult'&&today>=c.purchasedDay&&![...c.hatchDays,...c.feedDays].some(d=>d>today)};}
  return{today,practiceToday:Boolean(practiceToday),active,nextEgg:{...TYPES[s.roundCounter%TYPES.length],price:60},stock:clone(s.stock),supplies:SUPPLIES.map(clone),memories:clone(s.memories),lastOutcome:clone(s.lastOutcome),minimumCost:200,minimumPracticeDays:15};
 }
 root.HanziMagicDragon=Object.freeze({TYPES,TYPE_BY_ID,SUPPLIES,SUPPLIES_BY_ID,dayKey,validDay,safeName,make,validate,summary,buyEgg,buySupply,useSupply,release,setName});
})(typeof window!=='undefined'?window:globalThis);
