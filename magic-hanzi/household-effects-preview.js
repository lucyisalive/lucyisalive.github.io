(function (view, doc) {
  'use strict';
  // This page has no persistent ledger or learning modules. Every record below
  // exists only in this closure; the shop receives the same public contract.
  const HH=view.HanziMagicHousehold, D=view.HanziMagicDragon, catalog=view.HanziMagicShopCatalog;
  const items=Array.isArray(catalog)?catalog:catalog.items;
  const clone=value=>JSON.parse(JSON.stringify(value));
  const el=id=>doc.getElementById(id), cottage=el('previewCottage'), viewport=el('previewRoomWindow');
  const BASE='2027-01-02', START=HH.plusDays(BASE,-35);
  const CASES={
    dragon:{title:'养龙 · 从龙蛋到放飞',description:'在独立演示里快进15个练习日，看看龙蛋透光、裂开、长出双翼，再由你亲手放飞。真实游戏每天只能有效照看一次。',cost:'龙蛋60＋火种20＋12份食物120＝200枚／轮 · 最短15个实际练习日',focus:[50,50,1]},
    'wolf-protected':{title:'狼人来访 · 防狼咒',description:'狼人仍会在双开玻璃门外活动。符纸和结界守住门窗，伸爪试探后被挡回，屋内不受损。',cost:'门窗防狼咒25枚／套 · 防护成功不再收修补费',focus:[61,34,1.8]},
    dust:{title:'积灰与魔法打扫',description:'先看地面积灰、脏脚印和角落蛛网，再看扫帚逐区扫过，把灰尘聚拢带走，露出干净木地板。',cost:'魔法打扫券15枚／次',focus:[48,68,1.5]},
    goblin:{title:'捣蛋小精灵与清理符',description:'小精灵在屋里捣乱，撕开靠垫、扯落书页，棉絮散在地上。清理符驱走它们，再把被破坏的物件修复。',cost:'精灵清理符20枚／次',focus:[60,66,1.35]},
    temper:{title:'闹脾气的小屋与香水',description:'木梁从真实接缝错开，露出缝隙，小屋气得微微发抖。挤下香水细雾，梁柱逐根复位，屋子安静下来。',cost:'安抚香水20枚／瓶 · 一次使用一瓶',focus:[49,34,1.35]},
    'wolf-unprotected':{title:'门窗抓痕与修补咒',description:'看看没有防狼咒的另一种结果：狼人离开后留下抓痕，再用修补咒还原门窗。',cost:'未防护后的修补咒35枚／次 · 同次不再收防护费',focus:[61,34,1.8]},
    mirror:{title:'魔镜暗影与净影盐',description:'铜镜被暗影缠住，使用净影盐，镜面重新明亮，月下森林恢复清楚。',cost:'魔镜净影盐10枚／次 · 已拥有玫瑰铜镜时才会遇到',focus:[5,47,2.6]},
    portrait:{title:'画像褪色与补色油',description:'老巫师画像的颜色偷偷溜走。补色后恢复色彩，画像重新回应你。',cost:'画像补色油15枚／次 · 已拥有画像时才会遇到',focus:[94,23,2.8]},
    cat:{title:'喂巫师猫与伙伴成长',description:'猫咪饿了会抬头轻声讨食。碗里倒入猫粮，它走近低头吃，再舔嘴、蹭近并满足呼噜；成长阶段保留。',cost:'猫粮6枚／份 · 每个实际练习日一次有效照料',focus:[88,84,1.8]},
    bird:{title:'喂金羽小鸟与伙伴成长',description:'金羽小鸟吃饱后回应你。可以切换第5、15、30次照料，看看伙伴逐渐熟悉的表现。',cost:'鸟粮4枚／份 · 每个实际练习日一次有效照料',focus:[12,36,2.3]}
  };
  const ids=Object.keys(CASES), sound=view.HanziGameFeedback;
  const requestedEffect=new URLSearchParams(view.location.search).get('effect');
  let selected=Object.hasOwn(CASES,requestedEffect)?requestedEffect:'wolf-protected', growth=0, phase='loading', stepName='', currentEffect='', ready=false;
  let shop=null, memory=null, token=0, timer=null, stepStarted=0, remaining=0, stepIndex=-1, steps=[];
  let playing=false, paused=false, touring=false, busy=false, muted=false;
  let zoomed=false, preloadAttempt=0;const assetURLs=new Map();

  function baseHousehold(){const h=HH.make(START);h.nextDustDay=HH.plusDays(BASE,7);h.nextEventDay=HH.plusDays(BASE,7);h.practiceDays=[BASE];h.practiceEvents=[{eventId:'preview-practice',day:BASE}];HH.SUPPLIES.forEach(s=>h.stock[s.id]=1);return h;}
  function dragonFixture(days){
    let state=D.make(),spent=0;const start=HH.plusDays(BASE,-14);
    const apply=r=>{if(!r.result.ok)throw Error('演示龙状态未准备好');state=r.state;spent+=r.result.spent||0;};
    apply(D.buyEgg(state,{today:start,balance:2000,operationId:'preview-dragon-egg'}));
    apply(D.buySupply(state,'hellfire-kindling',{today:start,balance:2000,operationId:'preview-dragon-fire'}));
    for(let i=0;i<days;i++){const day=HH.plusDays(start,i),id=i<3?'hellfire-kindling':i<7?'sulfur-truffle':i<11?'moonlight-beetle':'storm-crystal';if(i>=3)apply(D.buySupply(state,id,{today:day,balance:2000,operationId:'preview-dragon-buy-'+i}));apply(D.useSupply(state,id,{today:day,practiceToday:true,operationId:'preview-dragon-use-'+i}));}
    return {state,spent};
  }
  function fixture(id,mode='prepared'){
    const h=baseHousehold();
    if(id==='dust')h.dust={id:'preview-dust',dueDay:BASE};
    if(['goblin','temper','mirror','portrait'].includes(id))h.event={id:'preview-event:'+id,kind:id,phase:'active',createdDay:BASE};
    if(id.startsWith('wolf-')){
      h.event={id:'preview-event:wolf',kind:'wolf',phase:id==='wolf-unprotected'?'repair':'warning',createdDay:BASE,ward:{door:false,window:false},warningPracticeDay:BASE};
      if(id==='wolf-protected'&&mode!=='before'){h.event.ward={door:true,window:true};}
    }
    if(id==='cat'||id==='bird'){
      const count=growth?growth-1:0;
      h.pets[id].careDays=Array.from({length:count},(_,i)=>HH.plusDays(BASE,-count+i));
      h.practiceDays=[...h.pets[id].careDays,BASE];
    }
    const grown=id==='dragon'&&mode==='after'?dragonFixture(15):null;
    return {balance:2000-(grown?.spent||0),owned:items.map(i=>i.id),displayPlaces:{window:'brass-candlestick',crate:'rune-quill',shelf:'glowing-potions'},roomPositions:{},household:HH.validate(h),dragon:grown?.state||null,events:h.practiceEvents.map(e=>e.eventId),revision:1,ready:true,error:null,storage:'preview-memory',today:BASE};
  }
  function createMemory(initial){
    let state=clone(initial);const listeners=new Set();
    const snapshot=()=>{const s=clone(state);delete s.today;return s;};
    const notify=()=>{const s=snapshot();listeners.forEach(fn=>fn(s));};
    const result=r=>({...r,snapshot:snapshot()});
    const dragonPractice=()=>Boolean(state.household.practiceEvents?.some(e=>e.day===state.today&&state.events?.includes(e.eventId)));
    const changeDragon=(action,id,operationId,name)=>{
      const options={today:state.today,balance:state.balance,practiceToday:dragonPractice(),operationId,name};
      const r=action==='egg'?D.buyEgg(state.dragon,options):action==='buy'?D.buySupply(state.dragon,id,options):action==='use'?D.useSupply(state.dragon,id,options):action==='name'?D.setName(state.dragon,name,options):D.release(state.dragon,options);
      if(r.changed){state.dragon=r.state;state.balance-=r.result.spent||0;state.revision++;notify();}return result(r.result);
    };
    const adapter={snapshot,today:()=>state.today,ready:async()=>snapshot(),retry:async()=>snapshot(),subscribe:fn=>{listeners.add(fn);return()=>listeners.delete(fn);},
      refreshHousehold:async()=>{const a=HH.advance(state.household,{today:state.today,owned:state.owned});state.household=a.state;notify();return result({ok:true,effect:a.effect});},
      buySupply:async(id,operationId)=>{const a=HH.buy(state.household,id,{today:state.today,owned:state.owned,balance:state.balance,operationId});if(a.result.ok){state.household=a.state;state.balance-=a.result.spent||0;state.revision++;notify();}return result(a.result);},
      useSupply:async(id,target,operationId)=>{const a=HH.use(state.household,id,target,{today:state.today,owned:state.owned,operationId});if(a.result.ok){state.household=a.state;state.revision++;notify();}return result(a.result);},
      dragonSummary:()=>D.summary(state.dragon,{today:state.today,practiceToday:dragonPractice()}),buyDragonEgg:async(op,name)=>changeDragon('egg',null,op,name),buyDragonSupply:async(id,op)=>changeDragon('buy',id,op),useDragonSupply:async(id,op)=>changeDragon('use',id,op),releaseDragon:async op=>changeDragon('release',null,op),setDragonName:async(name,op)=>changeDragon('name',null,op,name),
      purchase:async()=>result({ok:false,reason:'preview-only'}),setDisplayPlace:async()=>result({ok:false,reason:'preview-only'}),setRoomPosition:async()=>result({ok:false,reason:'preview-only'})
    };
    return {adapter,snapshot:()=>clone(state),practice(day){state.today=day;const eventId='preview-practice:'+day;state.events=Array.from(new Set([...(state.events||[]),eventId]));const a=HH.advance(state.household,{today:day,owned:state.owned,practiceDay:day,practiceEventId:eventId});state.household=a.state;state.revision++;notify();return a;},replace(next){state=clone(next);notify();}};
  }
  function stopAudio(){try{sound?.stopHouseholdAudio?.();sound?.stopStoryAudio?.();}catch(_){} }
  function prepareSound(unlock=false){try{if(unlock)sound?.unlock?.();const inline=view.HanziHouseholdPreviewAudio;void sound?.preloadHouseholdAudio?.(undefined,inline?{resolveAsset:source=>inline[source]||source}:undefined);}catch(_){} }
  function destroyRenderer(){if(shop){shop.destroy();shop=null;} }
  async function mount(mine){
    destroyRenderer();cottage.inert=false;cottage.classList.remove('is-paused');
    shop=view.HanziMagicShop.create({document:doc,cottage,ledger:memory.adapter,catalog,resolveArt:source=>assetURLs.get(String(source))||source});
    await Promise.resolve();await Promise.resolve();
    if(mine!==token)return false;
    shop.openRoom();if(selected==='dragon')shop.openDragon();await Promise.resolve();await Promise.resolve();
    if(mine!==token)return false;
    return true;
  }
  function update(){
    const c=CASES[selected];doc.body.dataset.scenario=selected;doc.body.dataset.phase=phase;doc.body.dataset.playing=String(playing);doc.body.dataset.paused=String(paused);
    el('previewScenario').value=selected;el('previewGrowthControl').hidden=!['cat','bird'].includes(selected);
    el('previewTitle').textContent=c.title;el('previewDescription').textContent=c.description;el('previewCost').textContent=c.cost;
    el('previewPhaseBadge').textContent=paused?'已暂停':phase==='prepared'?'已防护 · 可持续观看':phase==='before'?'施法前':phase==='after'?'处理后':phase==='loading'?'准备画面':stepName||'演示中';
    el('previewStatus').textContent=paused?'画面已暂停。点“继续”从当前片段接着看。':phase==='loading'?'正在准备小屋画面……':playing?(touring?'全部连看 · ':'')+stepName:phase==='prepared'?'防狼咒已经启动：狼人继续在玻璃门外活动，小屋仍然安全。':phase==='after'?'本项已经处理好。可以重播，或选择另一种效果。':'这是施法前的状态。点“播放完整经过”看变化。';
    el('previewTour').textContent=touring?'停止连看':'全部连看';el('previewPause').textContent=paused?'继续':'暂停';el('previewPause').disabled=!ready||(!playing&&!paused)||busy;
    ['previewPlay','previewBefore','previewAfter','previewReplay','previewTour','previewZoom','previewScenario','previewGrowth'].forEach(id=>el(id).disabled=!ready);
    el('previewZoom').textContent=zoomed?'看全屋':'放大效果区域';el('previewZoom').setAttribute('aria-pressed',String(zoomed));
    viewport.classList.toggle('is-focused',zoomed);viewport.style.setProperty('--preview-focus-x',c.focus[0]+'%');viewport.style.setProperty('--preview-focus-y',c.focus[1]+'%');viewport.style.setProperty('--preview-zoom',String(c.focus[2]));
  }
  function caption(text){el('previewCaption').textContent=text;}
  function cancel(){token++;clearTimeout(timer);timer=null;playing=false;paused=false;busy=false;remaining=0;steps=[];stepIndex=-1;stopAudio();destroyRenderer();cottage.inert=false;cottage.classList.remove('is-paused');}
  async function showStatic(mode='prepared',keepTour=false){
    if(!keepTour)touring=false;cancel();const mine=token;memory=createMemory(fixture(selected,mode));
    if(mode==='after'){
      if(selected==='wolf-protected')memory.practice(HH.plusDays(BASE,1));
      else {const map={dust:['cleaning-ticket','dust'],goblin:['goblin-charm','preview-event:goblin'],temper:['calming-perfume','preview-event:temper'],'wolf-unprotected':['repair-charm','preview-event:wolf'],mirror:['mirror-salt','preview-event:mirror'],portrait:['portrait-oil','preview-event:portrait'],cat:['cat-food','cat'],bird:['bird-food','bird']};const pair=map[selected];if(pair)await memory.adapter.useSupply(pair[0],pair[1],'preview-static-after');}
    }
    if(mine!==token||!await mount(mine))return;
    phase=mode==='prepared'&&selected==='wolf-protected'?'prepared':mode==='after'?'after':'before';stepName='';currentEffect='';update();
    caption(selected==='dragon'?(phase==='after'?'这是15个练习日后成年龙的样子；可以播放完整经过看它从蛋孵化、长大和放飞。':'先看清下一颗龙蛋，完整演示会快进15个练习日；不触碰孩子的真实存档。'):phase==='prepared'?'狼人仍在玻璃门外探身、活动；门窗符纸和结界持续守住小屋。':phase==='after'?'处理结束：原来的小屋、家具与伙伴都保留下来。':selected==='wolf-unprotected'?'这次没有防护，门窗留下了抓痕。接下来看看修补效果。':'先看看小屋遇到的小麻烦，再播放对应的处理过程。');
  }
  async function use(id,target,mine){
    if(!shop&&!await mount(mine))return;
    const buttons=[...cottage.querySelectorAll('[data-supply-use]')];const button=buttons.find(b=>b.dataset.supplyUse===id&&(target==null||b.dataset.supplyTarget===target));
    if(!button||button.disabled)throw new Error('演示物资暂未准备好，请重播本项。');
    button.click();await Promise.resolve();await Promise.resolve();await Promise.resolve();
    if(mine!==token)return;currentEffect=memory.snapshot().household.lastOutcome?.effect||'';
  }
  async function advanceWolf(mine){memory.practice(HH.plusDays(BASE,1));if(mine!==token)return;shop.openRoom();await Promise.resolve();await Promise.resolve();await Promise.resolve();currentEffect=memory.snapshot().household.lastOutcome?.effect||'';}
  async function dragonControl(selector,mine){
    if(mine!==token)return;const button=cottage.querySelector(selector);if(!button||button.disabled)throw Error('养龙演示尚未准备好，请点重播。');button.click();await Promise.resolve();await Promise.resolve();await Promise.resolve();if(mine===token)currentEffect=memory.snapshot().dragon?.lastOutcome?.effect||'';
  }
  async function dragonCare(index,mine){
    memory.practice(HH.plusDays(BASE,index));if(mine!==token)return;
    const id=index<3?'hellfire-kindling':index<7?'sulfur-truffle':index<11?'moonlight-beetle':'storm-crystal',d=memory.adapter.dragonSummary();
    if(!(id==='hellfire-kindling'&&d.active?.fireReady)&&!(d.stock[id]>0)){await memory.adapter.buyDragonSupply(id,'preview-dragon-supply-'+index);}
    await dragonControl('[data-dragon-use="'+id+'"]',mine);
  }
  async function waitDragonArt(mine){
    const limit=performance.now()+15000;while(mine===token&&performance.now()<limit){if(cottage.querySelector('.mdr-panel-stage.mdr-balcony-ready')&&!cottage.querySelector('.mdr-panel-stage .mdr-art-placeholder'))return;await new Promise(resolve=>setTimeout(resolve,60));}if(mine===token)throw Error('养龙画面还在准备，请重载图片后再播放。');
  }
  function sequence(id){
    const wait=effect=>Math.max(0,Number(view.HanziCottageCareEffectsV2?.durations?.[effect])||5600)+600;
    const step=(label,duration,run,copy)=>({label,duration,run,copy});
    if(id==='dragon')return [step('来到养龙露台',900,waitDragonArt,'这里用独立演示数据展示完整养龙；真实游戏每天只计一次照看。'),step('迎接龙蛋',2400,m=>dragonControl('#magicDragonBuyEgg',m),'龙蛋60枚，包含孵化碗；下一步准备覆盖3日的地狱火种。'),...Array.from({length:15},(_,i)=>step(i<3?'第'+(i+1)+'个练习日 · 添火孵化':'第'+(i+1)+'个练习日 · 喂养长大',i<2?3200:i===2?5000:5400,m=>dragonCare(i,m),i<3?'一份20枚的火种覆盖3个孵化日，每天正式练习后亲手照看。':'今天正式练习后喂一份当阶段食物；幼龙8枚、少年10枚、接近成年12枚。')),step('亲手放飞 · 留下纪念',8800,m=>dragonControl('#magicDragonRelease',m),'它靠近你的手，再展翼飞向远处；名字、日期和鳞片留在纪念册里。')];
    if(id==='wolf-protected')return [
      step('狼人在玻璃门外窥探',1800,async()=>{},'还没有贴符。狼人沿玻璃门外探头，小屋正在等你准备防护。'),
      step('贴上门符',5500,m=>use('wolf-ward','door',m),'第一张符纸贴到门上，整套防护开始启动。'),
      step('贴上窗符',5500,m=>use('wolf-ward','window',m),'窗沿也贴上符纸。狼人仍然在外面活动，结界挡住它。'),
      step('已防护，狼仍在门外',2200,async()=>{},'看清楚：狼没有因为贴符就消失，它在玻璃门外继续试探。'),
      step('来袭 · 被挡住后撤离',11000,advanceWolf,'狼人伸爪试探，碰到结界被挡回。它进不来，门窗没有抓痕。')
    ];
    const map={dust:['cleaning-ticket','dust','扫帚分区扫过脏脚印与积灰，聚起灰团，角落蛛网也被卷走。'],goblin:['goblin-charm','preview-event:goblin','小精灵停止撕扯并离开；破开的靠垫和书页逐一修好，棉絮收拢。'],temper:['calming-perfume','preview-event:temper','香水瓶挤出细雾，木梁沿接缝逐根回到原位，缝隙闭合。'],'wolf-unprotected':['repair-charm','preview-event:wolf','抓痕逐渐变淡，门窗恢复原来的样子。'],mirror:['mirror-salt','preview-event:mirror','净影盐擦亮镜面，暗影散去。'],portrait:['portrait-oil','preview-event:portrait','补色油让画像重新恢复色彩。'],cat:['cat-food','cat','猫粮倒进碗里，猫咪走近低头吃，抬头舔嘴、蹭近，最后满足呼噜。'],bird:['bird-food','bird','小鸟吃饱后扑动翅膀，当前选择的照料次数决定伙伴互动。']};
    const a=map[id],effect={dust:'clean',goblin:'goblin',temper:'temper','wolf-unprotected':'repair',mirror:'mirror',portrait:'portrait',cat:'feed-cat',bird:'feed-bird'}[id];return [step(id==='cat'?'先看猫咪饿了的动作':'先看施法前',id==='cat'?2800:2200,async()=>{},id==='cat'?'猫咪抬头轻声喵叫，等待你给它准备猫粮。':'先看看现在的小屋状态。'),step('使用对应物资',wait(effect),m=>use(a[0],a[1],m),a[2])];
  }
  async function runNext(mine){
    if(mine!==token||paused)return;
    stepIndex++;if(stepIndex>=steps.length){
      if(!shop&&!await mount(mine))return;
      playing=false;phase='after';currentEffect='';stepName='处理完成';update();caption(selected==='dragon'?'龙已自由飞远，这一轮鳞片保存在纪念册；下一颗龙蛋可以开始新的陪伴。':'这一项处理完成，小屋恢复原样。');
      if(touring){timer=setTimeout(()=>{if(mine!==token)return;selected=ids[(ids.indexOf(selected)+1)%ids.length];if(selected===ids[0]){touring=false;void showStatic('prepared');}else void play(true);},1300);}return;
    }
    busy=true;const s=steps[stepIndex];stepName=s.label;phase='action';currentEffect='';update();caption(s.copy);
    if(!shop&&!await mount(mine))return;
    try{await s.run(mine);}catch(error){if(mine===token){touring=false;playing=false;busy=false;caption(error.message);el('previewStatus').textContent='这段演示尚未完成，可以点“重播本项”重新看。';update();}return;}
    if(mine!==token)return;busy=false;remaining=s.duration;stepStarted=performance.now();update();timer=setTimeout(()=>void runNext(mine),remaining);
  }
  async function play(keepTour=false){
    prepareSound(true);const tour=keepTour&&touring;cancel();touring=tour;const mine=token;memory=createMemory(fixture(selected,'before'));
    if(!await mount(mine))return;steps=sequence(selected);stepIndex=-1;playing=true;paused=false;await runNext(mine);
  }
  function pause(){
    if(!playing||busy)return;
    if(!paused){remaining=Math.max(0,remaining-(performance.now()-stepStarted));clearTimeout(timer);timer=null;paused=true;shop?.pauseHouseholdEffects?.();cottage.inert=true;cottage.classList.add('is-paused');stopAudio();}
    else {paused=false;cottage.inert=false;cottage.classList.remove('is-paused');prepareSound(true);shop?.resumeHouseholdEffects?.();stepStarted=performance.now();const mine=token;timer=setTimeout(()=>void runNext(mine),remaining);}
    update();
  }
  function on(id,fn){el(id).addEventListener('click',fn);}
  el('previewScenario').addEventListener('change',()=>{selected=el('previewScenario').value;void showStatic('prepared');});
  el('previewGrowth').addEventListener('change',()=>{growth=Number(el('previewGrowth').value)||0;void showStatic('before');});
  on('previewBefore',()=>void showStatic('before'));on('previewAfter',()=>void showStatic('after'));on('previewPlay',()=>void play());on('previewReplay',()=>void play());on('previewPause',pause);
  on('previewTour',()=>{if(touring){touring=false;void showStatic('prepared');}else{touring=true;selected=ids[0];void play(true);}});
  on('previewZoom',()=>{zoomed=!zoomed;update();});on('previewSound',()=>{muted=!muted;try{sound?.setMuted?.(muted);if(muted)stopAudio();else prepareSound(true);}catch(_){}el('previewSound').textContent='声音：'+(muted?'关闭':'开启');el('previewSound').setAttribute('aria-pressed',String(muted));});
  on('previewReloadArt',()=>void preload());
  doc.addEventListener('visibilitychange',()=>{if(doc.hidden&&playing&&!paused)pause();});view.addEventListener('pagehide',()=>{preloadAttempt++;touring=false;cancel();});
  view.HanziHouseholdPreview=Object.freeze({getState(){const s=memory?.snapshot();return clone({scenario:selected,phase,step:stepName,effect:currentEffect,playing,paused,touring,ready,growth,zoomed,stepDuration:steps[stepIndex]?.duration||0,remainingMs:playing?Math.max(0,paused?remaining:remaining-(performance.now()-stepStarted)):0,summary:s?HH.summary(s.household,{owned:s.owned,today:s.today}):null,dragon:memory?.adapter.dragonSummary?.()||null,balance:s?.balance??null});}});
  const assets=['assets/herbalist/cottage.webp','assets/shop/furniture-atlas.webp','assets/shop/room-atlas.webp','assets/shop/curios-atlas.webp','assets/shop/companions-atlas.webp','assets/shop/special-motion-atlas.webp','assets/shop/room-bedding-fitted.webp','assets/shop/room-curtains-fitted.webp','assets/shop/household-care-atlas-v1.webp','assets/shop/household-tools-atlas-v1.webp','assets/story/enchant-actors-atlas-v1.webp','assets/shop/household-werewolf-v1.webp','assets/shop/cottage-chair-back-v3.webp','assets/shop/cottage-wall-room-v4.webp','assets/shop/cottage-wall-furniture-v4.webp','assets/shop/cottage-wall-props-v4.webp','assets/shop/cottage-wall-desk-v4.webp','assets/shop/cottage-wall-dressed-v4.webp','assets/shop/cottage-room-v2.webp','assets/shop/cottage-room-dressed-v2.webp','assets/shop/cottage-cat-poses-v2.webp','assets/shop/cottage-care-props-v2.webp','assets/shop/cottage-werewolf-full-v2.webp'];
  async function preload(){
    prepareSound();touring=false;cancel();ready=false;phase='loading';el('previewLoadAlert').hidden=true;update();
    const mine=++preloadAttempt,nonce=Date.now()+'-'+mine;let count=0;const failed=[];
    assets.forEach(src=>assetURLs.set(src,src+'?preview_art='+nonce));
    cottage.style.setProperty('--preview-cottage-art','url('+JSON.stringify(assetURLs.get('assets/herbalist/cottage.webp'))+')');
    await Promise.all(assets.map(src=>new Promise(resolve=>{const image=new Image();let settled=false;const finish=ok=>{if(settled)return;settled=true;clearTimeout(timeout);count++;if(!ok)failed.push(src);if(mine===preloadAttempt)el('previewStatus').textContent='正在准备画面 '+count+' / '+assets.length;resolve();};const timeout=setTimeout(()=>finish(false),12000);image.onload=()=>{if(image.decode)image.decode().then(()=>finish(true),()=>finish(false));else finish(true);};image.onerror=()=>finish(false);image.src=assetURLs.get(src);})));
    if(mine!==preloadAttempt)return;
    if(failed.length){el('previewLoadAlert').hidden=false;el('previewLoadCopy').textContent='有 '+failed.length+' 张演示图片暂未加载。可以重新加载此页；演示不接触孩子的存档。';}
    ready=true;await showStatic('prepared');
  }
  update();void preload();
})(window,document);
