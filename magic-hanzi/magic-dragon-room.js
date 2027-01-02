(function (global) {
  'use strict';
  // Presentation only. All purchases, practice-day checks and progress writes
  // are committed by the existing serialized ledger before an animation starts.
  const TYPES = ['ember','moon','moss'];
  const PATHS = {
    supplies:'assets/shop/dragon-supplies-atlas-v1.webp',
    hatching:'assets/shop/dragon-hatching-atlas-v1.webp',
    release:'assets/shop/dragon-release-props-v1.webp',
    balcony:'assets/shop/dragon-balcony-v1.webp',
    ember:'assets/shop/dragon-ember-atlas-v1.webp',
    moon:'assets/shop/dragon-moon-atlas-v1.webp',
    moss:'assets/shop/dragon-moss-atlas-v1.webp'
  };
  const FOOD_FRAMES = {'hellfire-kindling':1,'sulfur-truffle':2,'obsidian-grapes':3,'moonlight-beetle':4,'lava-snail':5,'storm-crystal':6,'meteor-fragment':7};
  const STAGES = {egg:'孵化中的龙蛋',hatchling:'幼龙',juvenile:'少年龙',growing:'接近成年',adult:'成年龙'};
  const DURATIONS = {'dragon-egg':1800,'dragon-warm':2600,'dragon-hatch':4400,'dragon-feed':3500,'dragon-grow':4200,'dragon-adult':4800,'dragon-release':8200,'dragon-name':800};
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  function create(options) {
    const doc=options?.document, cottage=options?.cottage, ledger=options?.ledger, host=options?.host;
    const stage=cottage?.querySelector('#magicRoomStage');
    if(!doc||!cottage||!ledger||!host||!stage)return {};
    const view=doc.defaultView||global;
    let destroyed=false,busy=false,opened=false,arranging=false,roomVisible=false,notice='',error=false,selectedMemory=null;
    let draftName=null,draftFor=null;
    let summary=null,signature='',effect='',effectActor=null,foodId='',effectTimer=null,effectDeadline=0,effectRemaining=0,paused=false,pauseRequested=false,sequence=0,viewEpoch=0;
    const assets=new Map();
    const inside=doc.createElement('div'),outside=doc.createElement('div'),release=doc.createElement('div');
    inside.className='mdr-interior-layer';outside.className='mdr-exterior-layer';release.className='mdr-release-layer';
    stage.append(outside,inside,release);
    const roomAlert=doc.createElement('div');roomAlert.className='hh-art-alert mdr-room-art-alert';roomAlert.hidden=true;
    roomAlert.innerHTML='<span>养龙图片暂未加载，成长和已购物资保留。</span><button type="button" class="magic-button magic-button-small" id="magicDragonRoomArtRetry">重载养龙图片</button>';
    stage.insertAdjacentElement('afterend',roomAlert);
    roomAlert.querySelector('button').addEventListener('click',()=>retryArt());
    const read=()=>{try{return typeof ledger.dragonSummary==='function'?ledger.dragonSummary():null;}catch(_){return null;}};
    const reduced=()=>Boolean(view.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    const resolve=source=>typeof options.resolveArt==='function'?options.resolveArt(source):source;
    const ready=key=>Boolean(assets.get(key)?.ready);
    function load(key,retry=false){
      if(destroyed||!PATHS[key])return;
      let a=assets.get(key);
      if(a&&(!retry||!a.failed))return;
      if(!a){a={key,ready:false,failed:false,generation:0,timer:null,image:null,url:''};assets.set(key,a);}
      clearTimeout(a.timer);const token=++a.generation,img=doc.createElement('img');a.image=img;a.failed=false;
      const original=String(resolve(PATHS[key]));
      a.url=retry&&!/^(?:blob:|data:)/i.test(original)?original+(original.includes('?')?'&':'?')+'dragon_art_retry='+Date.now()+'-'+token:original;
      const live=()=>!destroyed&&a.generation===token;
      const fail=()=>{if(!live())return;clearTimeout(a.timer);a.failed=true;a.ready=false;if(!effect){signature='';paint();}};
      img.addEventListener('error',fail);
      img.addEventListener('load',()=>{if(!live())return;Promise.resolve(typeof img.decode==='function'?img.decode():null).then(()=>{if(!live())return;if(!(img.naturalWidth>0)){fail();return;}clearTimeout(a.timer);a.failed=false;a.ready=true;if(!effect){signature='';paint();}},fail);});
      a.timer=setTimeout(()=>{if(live()&&!a.ready){a.failed=true;if(!effect){signature='';paint();}}},8000);
      img.src=a.url;
    }
    function ensureArt(){
      if(!opened&&!roomVisible)return;
      if(opened){load('supplies');load('hatching');load('balcony');}
      else if(summary?.active?.stage==='egg')load('hatching');
      const dragon=effectActor||summary?.active;
      if(dragon)load(TYPES.includes(dragon.type)?dragon.type:'ember');
      if(dragon?.stage==='adult'||effect==='dragon-release'||(opened&&summary?.memories?.length))load('release');
    }
    function art(key,frame,cols,rows,classes=''){
      const a=assets.get(key);
      if(!a?.ready)return '<span class="mdr-art-placeholder '+classes+'" aria-hidden="true">'+(a?.failed?'图片暂未加载':'图片加载中')+'</span>';
      const col=frame%cols,row=Math.floor(frame/cols),hand=classes.includes('mdr-hand-cropped');
      const size=hand?(1254/497*100)+'% '+(1254/486*100)+'%':cols*100+'% '+rows*100+'%';
      const position=hand?(54/(1254-497)*100)+'% '+(113/(1254-486)*100)+'%':(cols===1?50:col/(cols-1)*100)+'% '+(rows===1?50:row/(rows-1)*100)+'%';
      return '<span class="mdr-art '+classes+'" aria-hidden="true" style="--mdr-art:url(&quot;'+esc(a.url)+'&quot;);--mdr-art-size:'+size+';--mdr-art-position:'+position+'"></span>';
    }
    function actor(dragon,classes='',frameOverride){
      if(!dragon)return '';
      const type=TYPES.includes(dragon.type)?dragon.type:'ember',col=TYPES.indexOf(type);
      if(dragon.stage==='egg'){
        const row=Number(dragon.hatchCount)>=2?1:0;
        return art('hatching',row*3+col,3,3,'mdr-dragon-art mdr-egg-art '+classes);
      }
      const frame=Number.isInteger(frameOverride)?frameOverride:({hatchling:effect==='dragon-feed'?1:0,juvenile:2,growing:3,adult:4})[dragon.stage]??0;
      return art(type,frame,2,4,'mdr-dragon-art '+classes);
    }
    function reasonText(reason){return ({'dragon-active':'先陪这一只龙长大，主动放飞后再迎接下一颗蛋。','no-dragon':'先选购一颗龙蛋。','practice-required':'今天正式通过一个字后，才能记入今天的照看。','already-cared':'今天已经照看过了。明天正式练习后再来，不会再消耗一份。','insufficient-balance':'古银币还不够，先继续探险。','insufficient-stock':'先买好这份物资，再亲手使用。','wrong-stage':'这份食物适合另一个成长阶段，可以继续留在库存。','fire-already-ready':'本轮地狱火种已经点燃，不必再消耗一份。','dragon-not-adult':'等它成年后，再由你决定什么时候放飞。','invalid-name':'请给它取一个简短的名字。','dragon-unavailable':'养龙账本暂未打开，请稍后重新进入。','invalid-operation':'这次操作尚未确认，请重新查看账本。','operation-conflict':'账本内容刚有变化，请重新查看后再操作。'})[reason]||'这次尚未确认保存成功。请保留当前页面，重新查看后再试。';}
    function conditionText(a){
      if(!a)return '60枚迎接一颗龙蛋。一次只养一只，放飞以后可以再养下一只。';
      if(a.stage==='adult')return '它已成年，可以一直陪着你。只有你亲手点放飞，才会开始下一轮。';
      if(a.caredToday)return '今天的照看已记好。明天完成正式练习后再来；今天重复点按不会消耗。';
      if(!summary?.practiceToday)return '今天先正式通过一个字，再来添火或喂养。打开页面、看演示和补发银币不计练习日。';
      return a.stage==='egg'?(a.fireReady?'今天可以照看火焰。本轮火种继续使用，不再消耗新火种。':'先买地狱火种，再亲手点燃；一份覆盖本轮三天孵化。'):'今天可以喂一次当前阶段的食物。两种任选一种，价格与成长相同。';
    }
    function supplyCard(s,a){
      const stock=Math.max(0,Number(summary?.stock?.[s.id])||0),matching=a?.stage===s.stage,locked=busy||effect==='dragon-release';
      const fireAlready=s.id==='hellfire-kindling'&&(stock>0||a?.fireReady);
      const reusable=s.id==='hellfire-kindling'&&a?.fireReady;
      const enabled=Boolean(matching&&a?.canCare&&(stock>0||reusable));
      const action=!a?'先迎接龙蛋':!matching?'留待对应阶段':a.caredToday?'今天已照看':!summary.practiceToday?'先完成正式练习':!stock&&!reusable?'先购买物资':reusable?'照看火焰 · 不耗新火种':'使用一次';
      return '<article class="mdr-supply" data-dragon-supply="'+esc(s.id)+'"><div class="mdr-supply-image">'+art('supplies',FOOD_FRAMES[s.id]??0,2,4)+'</div><h4>'+esc(s.name)+'</h4><p>'+esc(STAGES[s.stage]||'')+' · 库存 '+stock+' 份</p><div class="mdr-actions"><button type="button" class="magic-button magic-button-small" data-dragon-buy="'+esc(s.id)+'"'+(locked||fireAlready?' disabled':'')+'>'+(fireAlready?'火种已经备好':'买1份 · '+s.price+'枚')+'</button><button type="button" class="magic-button magic-button-small" data-dragon-use="'+esc(s.id)+'"'+(locked||!enabled?' disabled':'')+'>'+action+'</button></div></article>';
    }
    function panelMarkup(){
      const releasing=effect==='dragon-release'&&effectActor,a=releasing?{...effectActor,stage:'adult'}:summary?.active,next=summary?.nextEgg,memories=summary?.memories||[],locked=busy||Boolean(releasing);
      const hatch=Number(a?.hatchCount)||0,feed=Number(a?.feedCount)||0;
      const progress=releasing?'正在与'+esc(a.name)+'告别 · 本轮成长已保存':a?'孵化 '+hatch+'/3 个练习日 · 喂养 '+feed+'/12 个练习日 · 本阶段 '+a.stageProgress+'/'+a.stageTarget:'最短3个孵化练习日＋12个喂养练习日；一轮合计200枚。';
      const typeName=a?esc(a.name):next?esc(next.name):'龙蛋';
      const scene=ready('balcony')?' style="--mdr-balcony-art:url(&quot;'+esc(assets.get('balcony').url)+'&quot;)"':'';
      const current='<section class="mdr-current"><div class="mdr-panel-stage'+(ready('balcony')?' mdr-balcony-ready':'')+'" data-dragon-stage="'+esc(a?.stage||'none')+'" data-dragon-heat="'+Boolean(a?.stage==='egg'&&a?.fireReady)+'"'+scene+'>'+(a?actor(a):'<div class="mdr-next-egg-image">'+art('hatching',Math.max(0,TYPES.indexOf(next?.type)),3,3)+'</div>')+'<span class="mdr-warmth"></span><div class="mdr-panel-release">'+effectMarkup()+'</div></div><div class="mdr-current-copy"><span class="hh-kicker">'+(releasing?'正在告别 · 放飞中':a?esc(STAGES[a.stage]):'下一颗蛋 · 购买前看清楚')+'</span><h3>'+typeName+'</h3><p>'+esc(a?.color||next?.color||'')+' · '+esc(a?.temperament||next?.temperament||'')+'</p>'+(!a&&next?.horns?'<p>'+esc(next.horns)+' · 配色按顺序公开展示，不是随机抽取。</p>':'')+'<p class="mdr-progress">'+progress+'</p><p>'+esc(releasing?'它正在振翅离开露台，最后会留下一枚鳞片。画面结束后再迎接下一颗蛋。':conditionText(a))+'</p>'+(a?'<div class="mdr-name-row"><label for="magicDragonName">龙的名字（最多12字）</label><input id="magicDragonName" type="text" maxlength="12" value="'+esc(draftFor===a.id&&draftName!==null?draftName:a.name)+'" autocomplete="off"><button type="button" id="magicDragonNameSave" class="magic-button magic-button-small"'+(locked?' disabled':'')+'>保存名字</button></div>'+(a.stage==='adult'?'<button type="button" id="magicDragonRelease" class="magic-button magic-button-primary"'+(locked?' disabled':'')+'>主动放飞 · 留下一枚纪念鳞片</button><p class="mdr-fine">放飞不收费，也不返币。它离开后，可以迎接下一颗龙蛋。</p>':''):'<button type="button" id="magicDragonBuyEgg" class="magic-button magic-button-primary"'+(locked||!next?' disabled':'')+'>迎接这颗龙蛋 · '+(next?.price||60)+'枚</button>')+'</div></section>';
      const supplies='<div class="hh-shelf-heading"><h3>地狱火种与奇怪食物</h3><span>购买扣币 · 亲手使用才消耗 · 库存不过期</span></div><div class="mdr-supplies">'+(summary?.supplies||[]).map(s=>supplyCard(s,a)).join('')+'</div>';
      const memory='<section class="mdr-memories"><h3>养龙纪念册 <small>'+memories.length+'枚鳞片</small></h3>'+(memories.length?'<div class="mdr-memory-grid">'+memories.map((m,i)=>'<button type="button" class="mdr-memory" data-dragon-memory="'+i+'"><span class="mdr-memory-art">'+art('release',TYPES.indexOf(m.type)+1,2,2)+'</span><strong>'+esc(m.name)+'</strong><span>'+esc(m.color)+' · '+esc(m.releasedDay)+'</span></button>').join('')+'</div>':'<p>等你亲手放飞第一只成年龙，它的名字、日期和鳞片会留在这里。</p>')+(selectedMemory!==null&&memories[selectedMemory]?'<div class="mdr-memory-detail"><strong>'+esc(memories[selectedMemory].name)+' · '+esc(memories[selectedMemory].scale)+'</strong><p>迎接 '+esc(memories[selectedMemory].purchasedDay)+' · 孵化 '+esc(memories[selectedMemory].hatchedDay)+' · 成年 '+esc(memories[selectedMemory].adultDay)+' · 放飞 '+esc(memories[selectedMemory].releasedDay)+'</p><button type="button" id="magicDragonReplayRelease" class="magic-button magic-button-small">回看这次放飞</button></div>':'')+'</section>';
      return '<div class="mdr-intro"><button type="button" id="magicDragonBack" class="magic-text-button">← 回到小屋</button><p>龙蛋孵化、长大，再由你决定何时放飞。</p></div><p class="hh-status'+(error?' is-error':'')+'" id="magicDragonStatus" role="status" aria-live="polite">'+esc(busy?'正在记入养龙账本……':notice||(!summary?'正在读取养龙账本……':'所有花费都由你主动确认，离线不会欠账，也不会失去成长。'))+'</p><div class="hh-art-alert" id="magicDragonArtAlert"'+(Array.from(assets.values()).some(a=>a.failed)?'':' hidden')+'><span>养龙图片暂未加载，进度与库存保留。</span><button type="button" id="magicDragonArtRetry" class="magic-button magic-button-small">重载养龙图片</button></div>'+current+supplies+memory;
    }
    function paintPanel(){
      if(!opened)return;
      const oldInput=host.querySelector('#magicDragonName'),focusName=doc.activeElement===oldInput,selection=focusName?[oldInput.selectionStart,oldInput.selectionEnd]:null;
      host.innerHTML=panelMarkup();
      const newInput=host.querySelector('#magicDragonName');
      newInput?.addEventListener('input',()=>{draftFor=summary?.active?.id;draftName=newInput.value;});
      if(focusName&&newInput){newInput.focus({preventScroll:true});try{newInput.setSelectionRange(...selection);}catch(_){}}
      host.querySelector('#magicDragonBack')?.addEventListener('click',()=>{stop();options.onBack?.();});
      host.querySelector('#magicDragonArtRetry')?.addEventListener('click',()=>retryArt());
      host.querySelector('#magicDragonBuyEgg')?.addEventListener('click',()=>act('egg'));
      host.querySelector('#magicDragonRelease')?.addEventListener('click',()=>act('release'));
      host.querySelector('#magicDragonNameSave')?.addEventListener('click',()=>act('name',host.querySelector('#magicDragonName')?.value));
      host.querySelectorAll('[data-dragon-buy]').forEach(b=>b.addEventListener('click',()=>act('buy',b.dataset.dragonBuy)));
      host.querySelectorAll('[data-dragon-use]').forEach(b=>b.addEventListener('click',()=>act('use',b.dataset.dragonUse)));
      host.querySelector('#magicDragonReplayRelease')?.addEventListener('click',()=>{const m=summary?.memories?.[selectedMemory];if(m)play('dragon-release',{...m,stage:'adult'});});
      host.querySelectorAll('[data-dragon-memory]').forEach(b=>b.addEventListener('click',()=>{selectedMemory=Number(b.dataset.dragonMemory);paintPanel();}));
      host.dataset.dragonStage=summary?.active?.stage||'none';host.dataset.dragonBusy=String(busy||effect==='dragon-release');
    }
    function effectMarkup(){
      if(effect==='dragon-hatch'&&summary?.active){const col=Math.max(0,TYPES.indexOf(summary.active.type));return '<span class="mdr-hatch-egg">'+art('hatching',3+col,3,3)+'</span><span class="mdr-hatch-bowl">'+art('hatching',6+col,3,3)+'</span>';}
      if(effect==='dragon-release'&&effectActor){const type=TYPES.includes(effectActor.type)?effectActor.type:'ember';return '<span class="mdr-release-nuzzle">'+actor(effectActor,'',7)+'</span><span class="mdr-release-hand">'+art('release',0,2,2,'mdr-hand-cropped')+'</span><span class="mdr-flight"><span class="mdr-flight-up">'+actor(effectActor,'',5)+'</span><span class="mdr-flight-down">'+actor(effectActor,'',6)+'</span></span><span class="mdr-release-scale">'+art('release',TYPES.indexOf(type)+1,2,2)+'</span>';}
      if(['dragon-feed','dragon-grow','dragon-adult'].includes(effect)){
        const mouth=({hatchling:[67.4,72.8],juvenile:[68,48.6],growing:[73.6,40.3],adult:[67.3,43.5]})[summary?.active?.stage]||[67.4,72.8];
        const dx=(mouth[0]-17)/18*100,dy=(mouth[1]-81.75)/13.5*100;
        return '<span class="mdr-feeding-piece" style="--mdr-food-dx:'+dx+'%;--mdr-food-dy:'+dy+'%">'+art('supplies',FOOD_FRAMES[foodId]??2,2,4)+'</span>';
      }
      return '';
    }
    function paintRoom(){
      const a=summary?.active,architectureReady=stage.classList.contains('cottage-v2-ready')||stage.classList.contains('cottage-v4-ready'),show=Boolean(roomVisible&&!doc.hidden&&architectureReady);
      inside.hidden=true;inside.innerHTML='';outside.hidden=!show;release.hidden=!show;
      outside.innerHTML=show&&a?'<div class="mdr-outside-window" data-dragon-stage="'+esc(a.stage)+'"><button type="button" class="mdr-room-dragon" data-dragon-stage="'+esc(a.stage)+'" aria-label="打开养龙小站，'+esc(a.name)+'">'+actor(a)+(a.stage==='egg'&&Number(a.hatchCount)>0?'<span class="mdr-egg-heat"></span>':'')+'</button></div><span class="mdr-glass-stile"></span><span class="mdr-glass-crossbar"></span>':'';
      outside.querySelector('button')?.addEventListener('click',()=>options.onOpen?.());
      release.innerHTML=show?effectMarkup():'';
      roomAlert.hidden=!show||!a||!Array.from(assets.values()).some(a=>a.failed);
    }
    function paint(){if(destroyed)return;ensureArt();paintPanel();paintRoom();options.onArtStatus?.();}
    function stop(keepPause=false){
      const hadEffect=Boolean(effect),keep=keepPause&&pauseRequested;
      clearTimeout(effectTimer);effectTimer=null;effect='';effectActor=null;foodId='';effectDeadline=effectRemaining=0;
      paused=pauseRequested=keep;stage.classList.toggle('mdr-paused',keep);host.classList.toggle('mdr-paused',keep);
      release.innerHTML='';stage.removeAttribute('data-dragon-effect');host.removeAttribute('data-dragon-effect');signature='';
      if(hadEffect){try{options.onStop?.();}catch(_){}}
    }
    function play(next,before,id){
      stop(true);if(!next||destroyed||pauseRequested||doc.hidden||!cottage.open||(!opened&&!options.allowRoomEffects))return;
      effectActor=next==='dragon-release'?before:summary?.active||before;foodId=id||'';ensureArt();
      const actorKey=effectActor?.stage==='egg'?'hatching':effectActor?.type;
      const missing=opened&&!ready('balcony')||actorKey&&!ready(actorKey)||next==='dragon-release'&&!ready('release')||next==='dragon-hatch'&&!ready('hatching')||['dragon-feed','dragon-grow','dragon-adult'].includes(next)&&!ready('supplies');
      if(missing){notice='成长与操作已经保存。图片还在加载，可重载图片；纪念册中可以回看放飞。';effectActor=null;foodId='';paintPanel();paintRoom();return;}
      effect=next;
      const duration=reduced()?Math.min(900,DURATIONS[next]||1500):DURATIONS[next]||2000;
      stage.dataset.dragonEffect=host.dataset.dragonEffect=next;
      try{options.onCue?.(next==='dragon-release'?'portal':next==='dragon-hatch'?'awaken':'delight');}catch(_){}
      effectRemaining=duration;effectDeadline=Date.now()+duration;
      effectTimer=setTimeout(()=>{stop();summary=read();paint();},duration);
      paintPanel();paintRoom();
    }
    async function act(kind,value){
      if(busy||destroyed||effect==='dragon-release')return;
      const before=summary?.active?{...summary.active}:null,requestedView=viewEpoch;
      const method={egg:'buyDragonEgg',buy:'buyDragonSupply',use:'useDragonSupply',release:'releaseDragon',name:'setDragonName'}[kind];
      if(typeof ledger[method]!=='function'){notice=reasonText('dragon-unavailable');error=true;paintPanel();return;}
      busy=true;notice='';error=false;paintPanel();
      const op='dragon-ui-'+Date.now()+'-'+(++sequence)+'-'+(view.crypto?.randomUUID?.()||Math.random().toString(36).slice(2));
      try{
        const result=kind==='buy'||kind==='use'?await ledger[method](value,op):kind==='name'?await ledger[method](value,op):await ledger[method](op);
        if(destroyed)return;
        busy=false;summary=read();error=!result?.ok;
        if(result?.ok&&kind==='name'){draftName=null;draftFor=null;}
        notice=result?.ok?kind==='buy'?'物资已存好，亲手使用才会消耗。':kind==='name'?'名字已保存。':kind==='release'?'放飞已经记入纪念册。你可以迎接下一颗龙蛋了。':kind==='egg'?'龙蛋已经来到小屋，下一步准备地狱火种。':'今天的照看已保存；同一天不会重复扣食物。':reasonText(result?.reason);
        options.onChange?.(result?.snapshot);
        paint();if(result?.ok&&result.effect&&opened&&requestedView===viewEpoch)play(result.effect,before,value);
      }catch(_){if(destroyed)return;busy=false;summary=read();error=true;notice='这次尚未确认保存。请重新查看账本后再操作，不会自动重复购买。';options.onChange?.();paint();}
    }
    function render(state={}){
      if(destroyed)return;
      if(opened!==Boolean(state.opened))viewEpoch++;
      opened=Boolean(state.opened);roomVisible=Boolean(state.roomVisible);arranging=Boolean(state.arranging);
      const current=read(),nextSignature=JSON.stringify([current,opened,roomVisible,arranging,stage.classList.contains('cottage-v2-ready'),stage.classList.contains('cottage-v4-ready')]);summary=current;
      if((!opened&&!roomVisible)||doc.hidden){stop();inside.hidden=outside.hidden=true;roomAlert.hidden=true;return;}
      if(signature!==nextSignature){signature=nextSignature;paint();}
    }
    function retryArt(){if(effect)stop();for(const a of assets.values())if(a.failed)load(a.key,true);paint();}
    function pause(){
      if(destroyed)return;pauseRequested=true;if(paused)return;paused=true;
      if(effect){clearTimeout(effectTimer);effectRemaining=Math.max(0,effectDeadline-Date.now());}
      stage.classList.add('mdr-paused');host.classList.add('mdr-paused');
      try{options.onStop?.();}catch(_){}
    }
    function resume(){
      pauseRequested=false;if(!paused)return;paused=false;stage.classList.remove('mdr-paused');host.classList.remove('mdr-paused');
      if(!effect||doc.hidden||!cottage.open||(!opened&&!options.allowRoomEffects))return;
      effectDeadline=Date.now()+effectRemaining;effectTimer=setTimeout(()=>{stop();summary=read();paint();},effectRemaining);
    }
    const onHidden=()=>{if(doc.hidden){stop();inside.hidden=outside.hidden=true;roomAlert.hidden=true;}else render({opened,roomVisible,arranging});};
    doc.addEventListener('visibilitychange',onHidden);
    const onOnline=()=>{if(cottage.open&&(opened||roomVisible))retryArt();};view.addEventListener?.('online',onOnline);
    return {render,play,stop,pause,resume,retryArt,durations:DURATIONS,getArtStatus:()=>({ready:Array.from(assets.values()).every(a=>a.ready),failedCount:Array.from(assets.values()).filter(a=>a.failed).length,loaded:Array.from(assets.values()).filter(a=>a.ready).map(a=>a.key)}),destroy(){if(destroyed)return;destroyed=true;stop();for(const a of assets.values()){a.generation++;clearTimeout(a.timer);a.image?.removeAttribute('src');}doc.removeEventListener('visibilitychange',onHidden);view.removeEventListener?.('online',onOnline);inside.remove();outside.remove();release.remove();roomAlert.remove();host.innerHTML='';}};
  }
  global.HanziMagicDragonRoom=Object.freeze({create,durations:DURATIONS});
})(typeof window!=='undefined'?window:globalThis);
