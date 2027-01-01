(function (root) {
  'use strict';
  // Optional cottage play. This module has no access to learning records,
  // storage, timers or the coin wallet; the ledger commits each change atomically.
  const clone = value => JSON.parse(JSON.stringify(value));
  const DAY = 86400000, WEEK = 7;
  const rows = [
    ['cat-food','巫师猫粮',6,'cat','一份猫粮。实际练习日可喂一次，库存不会过期。'],
    ['bird-food','金羽鸟粮',4,'bird','一份鸟粮。实际练习日可喂一次，库存不会过期。'],
    ['cleaning-ticket','魔法打扫券',15,'dust','卷走一次积灰，让小屋恢复整洁。'],
    ['goblin-charm','精灵清理符',20,'goblin','请走这一群调皮的小精灵，恢复原来的布置。'],
    ['calming-perfume','安抚香水',20,'temper','一瓶一次，哄好闹脾气的小屋。'],
    ['wolf-ward','门窗防狼咒',25,'wolf','一整套覆盖门和全部窗户，抵挡一次狼人来访。'],
    ['repair-charm','门窗修补咒',35,'repair','修好一次未防护来访留下的抓痕。与防护不重复收取。'],
    ['mirror-salt','魔镜净影盐',10,'mirror','请赖在镜中的影子回去。需要已拥有玫瑰铜镜。'],
    ['portrait-oil','画像补色油',15,'portrait','把颜色还给老巫师画像。需要已拥有会回应的画像。'],
  ];
  const SUPPLIES = Object.freeze(rows.map(row => Object.freeze({id:row[0],name:row[1],price:row[2],target:row[3],description:row[4]})));
  const SUPPLIES_BY_ID = Object.freeze(Object.fromEntries(SUPPLIES.map(item => [item.id,item])));
  const KINDS = ['goblin','temper','wolf','mirror','portrait'];
  const integer = value => Number.isSafeInteger(value) && value >= 0;
  const object = value => value && typeof value === 'object' && !Array.isArray(value);
  function fail(reason) { const error=new Error(reason);error.reason=reason;return error; }
  function dayKey(at = Date.now()) {
    const time=Number(at);if(!Number.isFinite(time))throw fail('invalid-day');
    return new Date(time+8*3600000).toISOString().slice(0,10);
  }
  function validDay(day) {
    if(typeof day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(day))return false;
    const parsed=Date.parse(day+'T00:00:00Z');return Number.isFinite(parsed)&&new Date(parsed).toISOString().slice(0,10)===day;
  }
  function plusDays(day,count) { if(!validDay(day))throw fail('invalid-day');return new Date(Date.parse(day+'T00:00:00Z')+count*DAY).toISOString().slice(0,10); }
  function make(day) {
    if(!validDay(day))throw fail('invalid-day');
    return {schema:1,startedDay:day,nextDustDay:plusDays(day,WEEK),nextEventDay:plusDays(day,WEEK),eventRound:0,
      dust:null,event:null,stock:{},practiceDays:[],practiceEvents:[],pets:{cat:{careDays:[]},bird:{careDays:[]}},
      operations:[],outcomeCounter:0,lastOutcome:null};
  }
  function validate(value) {
    const bad=()=>{throw fail('corrupt-household');};
    if(!object(value)||value.schema!==1||![value.startedDay,value.nextDustDay,value.nextEventDay].every(validDay)
      ||!integer(value.eventRound)||!integer(value.outcomeCounter)||!object(value.stock)||!object(value.pets)
      ||!Array.isArray(value.practiceDays)||!Array.isArray(value.practiceEvents)||!Array.isArray(value.operations))bad();
    if(value.practiceDays.some(day=>!validDay(day))||new Set(value.practiceDays).size!==value.practiceDays.length)bad();
    const practiceIds=new Set();
    value.practiceEvents.forEach(entry=>{if(!object(entry)||typeof entry.eventId!=='string'||!entry.eventId||practiceIds.has(entry.eventId)||!validDay(entry.day)||!value.practiceDays.includes(entry.day))bad();practiceIds.add(entry.eventId);});
    Object.entries(value.stock).forEach(([id,count])=>{if(!Object.hasOwn(SUPPLIES_BY_ID,id)||!integer(count))bad();});
    ['cat','bird'].forEach(pet=>{
      const care=value.pets[pet]?.careDays;
      if(!Array.isArray(care)||care.some(day=>!validDay(day)||!value.practiceDays.includes(day))||new Set(care).size!==care.length)bad();
    });
    if(value.dust!==null&&(!object(value.dust)||typeof value.dust.id!=='string'||!value.dust.id||!validDay(value.dust.dueDay)))bad();
    if(value.event!==null){
      const event=value.event;
      if(!object(event)||typeof event.id!=='string'||!event.id||!KINDS.includes(event.kind)||!validDay(event.createdDay))bad();
      if(event.kind==='wolf'){
        if(!['warning','repair'].includes(event.phase)||!object(event.ward)||typeof event.ward.door!=='boolean'||typeof event.ward.window!=='boolean'
          ||(event.warningPracticeDay!==null&&!validDay(event.warningPracticeDay)))bad();
      }else if(event.phase!=='active')bad();
    }
    const operations=new Set();value.operations.forEach(op=>{
      if(!object(op)||typeof op.id!=='string'||!op.id||operations.has(op.id)||!['buy','use'].includes(op.action)
        ||!Object.hasOwn(SUPPLIES_BY_ID,op.supplyId)||typeof op.target!=='string')bad();operations.add(op.id);
    });
    if(value.lastOutcome!==null){const out=value.lastOutcome;if(!object(out)||typeof out.id!=='string'||typeof out.kind!=='string'||typeof out.result!=='string'||typeof out.effect!=='string'||!validDay(out.day))bad();}
    return clone(value);
  }
  function owns(owned,id) { return (owned||[]).some(entry=>(typeof entry==='string'?entry:entry.itemId)===id); }
  function outcome(state,kind,result,effect,today,eventId) {
    if(!Number.isSafeInteger(state.outcomeCounter+1))throw fail('household-overflow');
    state.outcomeCounter++;
    state.lastOutcome={id:'house:'+state.startedDay+':'+state.outcomeCounter,kind,result,effect,day:today};
    if(eventId)state.lastOutcome.eventId=eventId;
  }
  function advance(value,{today=dayKey(),owned=[],practiceDay,practiceEventId}={}) {
    if(!validDay(today)||(practiceDay!==undefined&&(!validDay(practiceDay)||practiceDay>today)))throw fail('invalid-practice-day');
    const state=value==null?make(today):validate(value),before=JSON.stringify(value??null);
    let effect=null;
    // Clock rollback never manufactures old bills or resets an existing timer.
    if(today>=state.startedDay){
      if(!state.dust&&today>=state.nextDustDay)state.dust={id:'dust:'+state.nextDustDay,dueDay:state.nextDustDay};
      if(!state.event&&today>=state.nextEventDay){
        const eligible=KINDS.filter(kind=>kind!=='mirror'&&kind!=='portrait'||kind==='mirror'&&owns(owned,'rose-copper-mirror')||kind==='portrait'&&owns(owned,'answering-portrait'));
        const kind=eligible[state.eventRound%eligible.length];state.eventRound++;
        state.event={id:'event:'+state.startedDay+':'+state.eventRound,kind,phase:kind==='wolf'?'warning':'active',createdDay:today};
        if(kind==='wolf'){state.event.ward={door:false,window:false};state.event.warningPracticeDay=state.practiceDays.includes(today)?today:null;}
      }
    }
    if(practiceDay!==undefined){
      const eventId=typeof practiceEventId==='string'&&practiceEventId?practiceEventId:'practice-day:'+practiceDay;
      const previous=state.practiceEvents.find(entry=>entry.eventId===eventId);
      // Once an event has a day, replay cannot move that evidence to tomorrow.
      if(!previous){
        state.practiceEvents.push({eventId,day:practiceDay});
        if(!state.practiceDays.includes(practiceDay)){state.practiceDays.push(practiceDay);state.practiceDays.sort();}
        const event=state.event;
        if(event?.kind==='wolf'&&event.phase==='warning'&&practiceDay>=event.createdDay){
          if(!event.warningPracticeDay)event.warningPracticeDay=practiceDay;
          else if(practiceDay>event.warningPracticeDay){
            if((event.ward.door||event.ward.window)&&(state.stock['wolf-ward']||0)>0){
              // One activated set protects the entire house even if the second
              // portal was not tapped before practice. Never charge repair too.
              state.stock['wolf-ward']--;state.event=null;state.nextEventDay=plusDays(today,WEEK);
              effect='wolf-blocked';outcome(state,'wolf','defended',effect,today,event.id);
            }else{event.phase='repair';effect='wolf-arrived';outcome(state,'wolf','repair',effect,today,event.id);}
          }
        }
      }
    }
    return {state,changed:before!==JSON.stringify(state),effect};
  }
  function operation(state,id,action,supplyId,target) {
    if(id===undefined||id===null)return null;
    if(typeof id!=='string'||!id||id.length>200)return {ok:false,reason:'invalid-operation'};
    const previous=state.operations.find(op=>op.id===id);
    if(!previous)return null;
    if(previous.action!==action||previous.supplyId!==supplyId||previous.target!==target)return {ok:false,reason:'operation-conflict'};
    return {ok:true,reason:'duplicate-operation',spent:0,used:0,effect:null};
  }
  function remember(state,id,action,supplyId,target) { if(id!==undefined&&id!==null)state.operations.push({id,action,supplyId,target}); }
  function buy(value,id,{today=dayKey(),owned=[],balance=0,operationId}={}) {
    const item=Object.hasOwn(SUPPLIES_BY_ID,id)?SUPPLIES_BY_ID[id]:null;if(!item)return {state:value,changed:false,result:{ok:false,reason:'invalid-supply'}};
    const state=validate(value),duplicate=operation(state,operationId,'buy',id,'');if(duplicate)return {state:value,changed:false,result:duplicate};
    if(item.target==='cat'&&!owns(owned,'wizard-cat')||item.target==='bird'&&!owns(owned,'golden-bird'))return {state:value,changed:false,result:{ok:false,reason:'pet-not-owned'}};
    if(item.target==='mirror'&&!owns(owned,'rose-copper-mirror')||item.target==='portrait'&&!owns(owned,'answering-portrait'))return {state:value,changed:false,result:{ok:false,reason:'item-not-owned'}};
    if(!integer(balance)||balance<item.price)return {state:value,changed:false,result:{ok:false,reason:'insufficient-balance'}};
    if(!Number.isSafeInteger((state.stock[id]||0)+1))throw fail('household-overflow');
    state.stock[id]=(state.stock[id]||0)+1;remember(state,operationId,'buy',id,'');
    return {state,changed:true,result:{ok:true,spent:item.price,bought:id,effect:null}};
  }
  function use(value,id,target,{today=dayKey(),owned=[],operationId}={}) {
    const item=Object.hasOwn(SUPPLIES_BY_ID,id)?SUPPLIES_BY_ID[id]:null;if(!item)return {state:value,changed:false,result:{ok:false,reason:'invalid-supply'}};
    const state=validate(value),destination=target??(item.target==='cat'||item.target==='bird'?item.target:'');
    const duplicate=operation(state,operationId,'use',id,String(destination));if(duplicate)return {state:value,changed:false,result:duplicate};
    const failure=reason=>({state:value,changed:false,result:{ok:false,reason}});
    let effect,kind=item.target,eventId;
    if(item.target==='cat'||item.target==='bird'){
      if(destination!==item.target)return failure('invalid-target');
      if(!owns(owned,item.target==='cat'?'wizard-cat':'golden-bird'))return failure('pet-not-owned');
      if(!state.practiceDays.includes(today))return failure('practice-required');
      if(state.pets[item.target].careDays.includes(today))return failure('already-fed');
      if(!(state.stock[id]>0))return failure('insufficient-stock');
      state.pets[item.target].careDays.push(today);state.pets[item.target].careDays.sort();effect='feed-'+item.target;
    }else if(item.target==='dust'){
      if(!state.dust)return failure('no-dust');
      if(destination!=='dust'&&destination!==state.dust.id)return failure('invalid-target');
      if(!(state.stock[id]>0))return failure('insufficient-stock');
      eventId=state.dust.id;state.dust=null;state.nextDustDay=plusDays(today,WEEK);effect='clean';
    }else{
      const event=state.event;if(!event)return failure('no-event');
      if(item.target==='wolf'){
        if(event.kind!=='wolf'||event.phase!=='warning')return failure('wrong-supply');
        if(!['door','window'].includes(destination))return failure('invalid-target');
        if(event.ward[destination])return failure('already-placed');
        if(!(state.stock[id]>0))return failure('insufficient-stock');
        event.ward[destination]=true;effect='wolf-ward';eventId=event.id;
        remember(state,operationId,'use',id,String(destination));outcome(state,'wolf','ward-placed',effect,today,eventId);
        return {state,changed:true,result:{ok:true,spent:0,used:0,effect,target:destination}};
      }
      if(destination!==event.id)return failure('invalid-target');
      if(item.target==='repair'?(event.kind!=='wolf'||event.phase!=='repair'):event.kind!==item.target)return failure('wrong-supply');
      if(!(state.stock[id]>0))return failure('insufficient-stock');
      if(item.target==='mirror'&&!owns(owned,'rose-copper-mirror')||item.target==='portrait'&&!owns(owned,'answering-portrait'))return failure('item-not-owned');
      effect=item.target;eventId=event.id;state.event=null;state.nextEventDay=plusDays(today,WEEK);
    }
    state.stock[id]--;remember(state,operationId,'use',id,String(destination));outcome(state,kind,'resolved',effect,today,eventId);
    return {state,changed:true,result:{ok:true,spent:0,used:1,effect}};
  }
  function summary(value,{owned=[],today=dayKey()}={}) {
    const state=value==null?make(today):validate(value),pets={};
    ['cat','bird'].forEach(kind=>{
      const care=state.pets[kind].careDays.length,fedToday=state.pets[kind].careDays.includes(today),ownedPet=owns(owned,kind==='cat'?'wizard-cat':'golden-bird');
      pets[kind]={owned:ownedPet,care,level:care>=30?3:care>=15?2:care>=5?1:0,nextMilestone:[5,15,30].find(n=>n>care)||null,fedToday,canFeed:ownedPet&&!fedToday&&state.practiceDays.includes(today)};
    });
    return {today,practiceToday:state.practiceDays.includes(today),dust:clone(state.dust),event:clone(state.event),stock:clone(state.stock),pets,
      week:Math.max(0,Math.floor((Date.parse(today+'T00:00:00Z')-Date.parse(state.startedDay+'T00:00:00Z'))/(WEEK*DAY))),
      nextDueDay:state.nextDustDay<state.nextEventDay?state.nextDustDay:state.nextEventDay,lastOutcome:clone(state.lastOutcome)};
  }
  root.HanziMagicHousehold=Object.freeze({SUPPLIES,SUPPLIES_BY_ID,dayKey,validDay,plusDays,make,validate,advance,buy,use,summary});
})(typeof window!=='undefined'?window:globalThis);
