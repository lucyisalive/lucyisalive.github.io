(function (global) {
  'use strict';
  // Pure presentation. The caller owns the saved household and only calls play
  // after a successful transaction. This module never reads or writes a store.
  const ART = Object.freeze({ props:'assets/shop/cottage-care-props-v2.webp', cat:'assets/shop/cottage-cat-poses-v2.webp' });
  const durations = Object.freeze({ clean:8400, goblin:8200, temper:10000, 'feed-cat':11200, 'feed-bird':8000, mirror:6200, portrait:6600, repair:6500 });
  const DEFAULT_BEAMS = [
    { polygon:[[2,13.4],[96,13.4],[96,16.9],[2,16.9]], origin:[49,15],dx:-.4,dy:-2.0,rotate:-.65 },
    { polygon:[[2.3,17],[6.3,17],[6.3,58],[2.3,59]],origin:[4,18],dx:-1.1,dy:.2,rotate:-1.4 },
    { polygon:[[93.2,16.8],[97,16],[97,70],[93.2,66]],origin:[95,18],dx:1.3,dy:-.3,rotate:1.35 },
    { polygon:[[26.3,26],[30.3,26],[30.3,58.6],[26.3,58.6]],origin:[28,27],dx:-.8,dy:-.5,rotate:-.9 },
    { polygon:[[72,26],[76,26],[76,58.5],[72,58.5]],origin:[74,27],dx:.9,dy:-.6,rotate:1.1 }
  ];
  let serial = 0;
  const polygon = points => 'polygon(' + points.map(p=>Number(p[0])+'% '+Number(p[1])+'%').join(',') + ')';
  function create(options) {
    const doc=options?.document, cottage=options?.cottage, stage=cottage?.querySelector('#magicRoomStage');
    if(!doc||!cottage||!stage)return {render(){},play(){return 0;},stop(){},destroy(){},getArtStatus:()=>({failedCount:0,loading:false,ready:false,catReady:false,failedURLs:[]})};
    const view=doc.defaultView||global, resolve=source=>typeof options.resolveArt==='function'?String(options.resolveArt(source)):source;
    const instance='ccv2-'+(++serial), state={summary:null,arranging:false,visible:false,today:''};
    const art=[{key:'props',ready:false,loading:false,failed:false,generation:0},{key:'cat',ready:false,loading:false,failed:false,generation:0}];
    const cues=new Set();let destroyed=false, started=false, effect='', timerJobs=[], paused=false, entry=0, action=0, lastArtStatus='', lastCat=null;
    const make=(tag,cls,html)=>{const node=doc.createElement(tag);node.className=cls;if(html)node.innerHTML=html;return node;};
    const architecture=make('div','ccv2-architecture');architecture.setAttribute('aria-hidden','true');
    const layer=make('div','ccv2-layer');layer.setAttribute('aria-hidden','true');
    const dust=make('div','ccv2-dust');
    dust.innerHTML='<div class="ccv2-wall-film"></div><div class="ccv2-floor-surface">'+Array.from({length:4},(_,i)=>'<div class="ccv2-floor-zone ccv2-floor-zone-'+i+'"><span class="ccv2-dust-mounds"></span><span class="ccv2-dirty-tracks"></span></div>').join('')+'</div>'+
      '<div class="ccv2-furniture-film"></div>'+Array.from({length:3},(_,i)=>'<span class="ccv2-cobweb ccv2-cobweb-'+i+'"><svg viewBox="0 0 100 100"><g fill="none" stroke="#a39b8e" stroke-width=".75"><path d="M0 0 100 100M0 0 100 55M0 0 55 100M0 0 100 15M0 0 15 100M10 0Q12 12 0 10M32 0Q36 36 0 32M57 0Q64 64 0 57M84 0Q96 96 0 84"/><path d="M20 20Q44 19 52 29M20 20Q19 44 29 52M40 40Q68 37 80 44M40 40Q37 68 44 80"/></g></svg></span>').join('');
    const debris=make('div','ccv2-mischief');
    debris.innerHTML='<span class="ccv2-prop ccv2-ripped-cushion"></span><span class="ccv2-prop ccv2-toppled-books"></span>'+Array.from({length:9},(_,i)=>'<i class="ccv2-cotton" style="--piece:'+i+'"></i>').join('')+Array.from({length:5},(_,i)=>'<i class="ccv2-paper-fragment" style="--piece:'+i+'"></i>').join('');
    const cleaning=make('div','ccv2-cleaning','<span class="ccv2-painted-broom"></span><span class="ccv2-dust-gather"></span><span class="ccv2-clean-trail"></span><span class="ccv2-clean-sheen"></span>');
    const scent=make('div','ccv2-scent','<span class="ccv2-prop ccv2-spray-bottle"><i class="ccv2-nozzle-mist"></i></span><span class="ccv2-spray-cone"></span><span class="ccv2-scent-ribbon ccv2-ribbon-a"></span><span class="ccv2-scent-ribbon ccv2-ribbon-b"></span><span class="ccv2-scent-ribbon ccv2-ribbon-c"></span>');
    const feeding=make('div','ccv2-feeding','<span class="ccv2-prop ccv2-feed-bowl ccv2-bowl-empty"></span><span class="ccv2-prop ccv2-feed-bowl ccv2-bowl-full"></span><span class="ccv2-pet-warmth"></span><span class="ccv2-pet-stars">✧　·　✦<br>　·　✧　·<br>✧　·　✦</span>');
    const restoration=make('div','ccv2-restoration','<span class="ccv2-repair-dust"></span><span class="ccv2-mirror-wipe"></span><span class="ccv2-portrait-brush"></span>');
    [debris,cleaning,scent,feeding,restoration].forEach(n=>layer.appendChild(n));
    stage.appendChild(architecture);stage.appendChild(layer);

    function setGeometry(value) {
      const list=Array.isArray(value?.beams)?value.beams:Array.isArray(value)?value:value&&typeof value==='object'?Object.values(value):DEFAULT_BEAMS;
      // Wood cutouts must come from the same camera as the architecture. A
      // fallback removes this override instead of leaving a newer room behind.
      if(typeof value?.art==='string'&&value.art)stage.style.setProperty('--ccv2-architecture-art',cssUrl(resolve(value.art)));
      else stage.style.removeProperty('--ccv2-architecture-art');
      architecture.innerHTML='';
      list.forEach((raw,i)=>{
        const spec=Array.isArray(raw)?{polygon:raw}:raw;
        if(!Array.isArray(spec?.polygon)||spec.polygon.length<3)return;
        const voidNode=make('span','ccv2-joint-void'),beam=make('span','ccv2-wood-beam');
        voidNode.style.clipPath=beam.style.clipPath=polygon(spec.polygon);
        const origin=spec.origin||[50,20];beam.style.transformOrigin=origin[0]+'% '+origin[1]+'%';
        beam.style.setProperty('--beam-x',(spec.dx??(i%2?1:-1))+'%');beam.style.setProperty('--beam-y',(spec.dy??-1.5)+'%');beam.style.setProperty('--beam-r',(spec.rotate??(i%2?1:-1))+'deg');beam.style.setProperty('--beam-delay',(i*.18)+'s');
        beam.dataset.beam=String(i);architecture.appendChild(voidNode);architecture.appendChild(beam);
      });
      // Deposited dirt belongs on the room surfaces, below the real furniture.
      // The broom and airborne loose objects use the separate foreground layer.
      architecture.appendChild(dust);
    }
    setGeometry(options.roomGeometry);
    function getArtStatus(){return {failedCount:art.filter(x=>x.failed).length,loading:art.some(x=>x.loading),ready:art[0].ready,catReady:art[1].ready,failedURLs:art.filter(x=>x.failed).map(x=>ART[x.key])};}
    function announce(){const s=getArtStatus(),key=JSON.stringify(s);if(key===lastArtStatus)return;lastArtStatus=key;try{options.onArtStatus?.(s);}catch(_){} }
    function cssUrl(url){return 'url("'+String(url).replace(/["\\\n\r]/g,'')+'")';}
    function requestArt(index,retry){
      const asset=art[index],generation=++asset.generation,image=doc.createElement('img');
      if(asset.timeout)clearTimeout(asset.timeout);asset.image=image;asset.loading=true;asset.failed=false;
      const source=resolve(ART[asset.key]),src=retry&&!/^(?:data:|blob:)/i.test(source)?source+(source.includes('?')?'&':'?')+'care_art_retry='+Date.now()+'-'+generation:source;
      stage.style.setProperty('--ccv2-'+asset.key+'-art',cssUrl(src));
      const current=()=>!destroyed&&asset.generation===generation;
      const finish=ok=>{if(!current())return;clearTimeout(asset.timeout);asset.loading=false;asset.failed=!ok;asset.ready=ok;announce();paint();};
      image.addEventListener('load',()=>{if(!current())return;const decoded=typeof image.decode==='function'?image.decode():Promise.resolve();Promise.resolve(decoded).then(()=>finish(image.naturalWidth>0),()=>finish(false));});
      image.addEventListener('error',()=>finish(false));
      asset.timeout=setTimeout(()=>{if(current()&&!asset.ready){asset.loading=false;asset.failed=true;announce();}},8000);image.src=src;announce();
    }
    function ensureArt(){if(started||destroyed)return;started=true;requestArt(0,false);requestArt(1,false);}
    function retryArt(){if(destroyed)return;if(!started){ensureArt();return;}art.forEach((a,i)=>{if(a.failed)requestArt(i,true);});}
    function isLive(){return !destroyed&&state.visible&&!state.arranging&&!doc.hidden&&cottage.open;}
    function sound(kind,key){if(!isLive()||paused)return;const id=instance+':'+entry+':'+key;if(cues.has(id))return;cues.add(id);if(cues.size>160)cues.delete(cues.values().next().value);try{if(options.onCue)options.onCue(kind,{onceKey:id});else view.HanziGameFeedback?.playHouseholdCue?.(kind,{onceKey:id});}catch(_){} }
    function stopSound(){try{if(options.onStopCue)options.onStopCue();else view.HanziGameFeedback?.stopHouseholdAudio?.();}catch(_){} }
    function later(delay,callback){const job={remaining:delay,due:Date.now()+delay,callback,id:null};job.id=setTimeout(()=>{timerJobs=timerJobs.filter(j=>j!==job);if(!destroyed&&!paused&&isLive())callback();},delay);timerJobs.push(job);}
    function clearJobs(){timerJobs.forEach(j=>clearTimeout(j.id));timerJobs=[];}
    function anchor(selector,fallback){
      const node=stage.querySelector(selector);if(!node)return fallback;
      // Anchor food and mess to the saved layout, not to a cat/chair currently
      // travelling through an animation. Repainting must not move its bowl twice.
      const css=view.getComputedStyle?.(node),values=['x','y','w','h'].map(k=>parseFloat(css?.getPropertyValue('--room-'+k)));
      if(values.every(Number.isFinite)&&values[2]>0&&values[3]>0){
        // V4 furnishings are individually cropped. Read their measured contact
        // point; the old square-cell camera keeps its original anchor contract.
        const contact=stage.classList.contains('cottage-v4-ready')?parseFloat(css?.getPropertyValue('--contact-y')):88;
        const foot=values[1]+values[3]*((Number.isFinite(contact)?contact:88)/100-.5);
        return{x:values[0],y:foot,width:values[2],height:values[3],centerY:values[1]};
      }
      const box=stage.getBoundingClientRect(),r=node.getBoundingClientRect();if(!box.width||!box.height||!r.width)return fallback;
      return{x:(r.left+r.width*.5-box.left)/box.width*100,y:(r.top+r.height*.88-box.top)/box.height*100,width:r.width/box.width*100};
    }
    function placeAnchors(){
      const cat=anchor('.magic-room-cat',{x:77,y:88,width:17}),bird=anchor('.magic-room-bird',{x:16,y:40,width:10}),cushion=anchor('.magic-room-cushion',{x:83,y:81,width:20}),books=anchor('.magic-room-books',{x:13,y:58,width:17}),mirror=anchor('.magic-room-mirror',{x:23,y:51,width:10.5}),portrait=anchor('.magic-room-portrait',{x:87.5,y:25,width:10.8});
      for(const [key,a]of Object.entries({cat,bird,cushion,books,mirror,portrait})){stage.style.setProperty('--ccv2-'+key+'-x',a.x+'%');stage.style.setProperty('--ccv2-'+key+'-y',a.y+'%');stage.style.setProperty('--ccv2-'+key+'-w',a.width+'%');}
      // The eating painting faces left. Its muzzle meets the rim on the floor,
      // rather than intersecting a bowl painted behind the cat's belly.
      const wallRoom=stage.classList.contains('cottage-v4-ready'),catScale=cat.width/(wallRoom?12:17);
      stage.style.setProperty('--ccv2-bowl-x',(cat.x-(wallRoom?6.5:8.2)*catScale)+'%');stage.style.setProperty('--ccv2-bowl-y',Math.min(96,cat.y+(wallRoom?3.7:1)*catScale)+'%');stage.style.setProperty('--ccv2-bowl-w',((wallRoom?7.05:10)*catScale)+'%');
      const item=stage.querySelector('.magic-room-cat');
      if(item){item.style.setProperty('--ccv2-walk-x',(wallRoom?-48.9:-7.3/17*100)+'%');item.style.setProperty('--ccv2-walk-y',wallRoom?'40%':'2%');}
    }
    function attachCat(){
      const item=stage.querySelector('.magic-room-cat');
      if(lastCat&&lastCat!==item)lastCat.classList.remove('ccv2-cat-owner','ccv2-cat-feeding');lastCat=item;
      if(!item)return;
      let body=item.querySelector('.ccv2-cat-body');if(!body){body=make('span','ccv2-cat-body');body.setAttribute('aria-hidden','true');item.appendChild(body);}
      item.classList.toggle('ccv2-cat-owner',art[1].ready&&stage.classList.contains('ccv2-active'));
      item.classList.toggle('ccv2-cat-feeding',effect==='feed-cat'&&isLive());
      item.dataset.ccv2Cat=effect==='feed-cat'?'feeding':state.summary?.pets?.cat?.canFeed?'hungry':'idle';
    }
    function paint(){
      if(destroyed)return;
      const active=isLive()&&(stage.classList.contains('cottage-v2-ready')||stage.classList.contains('cottage-v4-ready'))&&art[0].ready;
      stage.classList.toggle('ccv2-active',active);stage.classList.toggle('ccv2-paused',paused);stage.classList.toggle('ccv2-cat-ready',art[1].ready);
      stage.dataset.ccv2Effect=effect;stage.dataset.ccv2Dust=String(Boolean(state.summary?.dust));stage.dataset.ccv2Event=state.summary?.event?.kind||'';
      stage.dataset.ccv2Hungry=String(Boolean(state.summary?.pets?.cat?.owned&&state.summary.pets.cat.canFeed&&!effect));
      stage.dataset.ccv2PetLevel=String(state.summary?.pets?.cat?.level||0);
      attachCat();placeAnchors();
      if(active&&art[1].ready&&state.summary?.pets?.cat?.canFeed&&!effect)sound('cat-hungry','hungry:'+state.today+':'+(state.summary.pets.cat.care||0));
      if(active&&!effect&&state.summary?.event?.kind==='goblin')sound('sprites-mischief','mischief:'+state.summary.event.id);
      if(active&&!effect&&state.summary?.event?.kind==='temper')sound('wood-grumble','temper:'+state.summary.event.id);
    }
    function render(next){
      if(destroyed)return;
      const was=state.visible;state.summary=next?.summary||null;state.visible=Boolean(next?.visible);state.arranging=Boolean(next?.arranging);state.today=String(next?.today||'');
      if(state.visible&&!was)entry++;
      if(isLive())ensureArt();else if(effect)stop();
      paint();
    }
    function play(next){
      if(!Object.hasOwn(durations,next)||!isLive())return 0;
      clearJobs();stopSound();paused=false;effect=next;const cueKey=next+':action:'+(++action);
      // Restart CSS timelines even when the same action is replayed in the
      // independent review page. No saved counter is changed here.
      stage.dataset.ccv2Effect='';void stage.offsetWidth;paint();
      const start={clean:'sweep',goblin:'sprites-mischief',temper:'wood-grumble','feed-cat':'cat-hungry',repair:'sweep',mirror:'perfume-spray',portrait:'perfume-spray'}[next];if(start)sound(start,cueKey+':start');
      if(next==='clean'){later(2600,()=>sound('sweep',cueKey+':middle'));later(5900,()=>sound('sweep',cueKey+':finish'));}
      if(next==='temper')later(1600,()=>sound('perfume-spray',cueKey+':spray'));
      if(next==='feed-cat'){later(2850,()=>sound('cat-eat',cueKey+':eat'));later(6800,()=>sound('cat-content',cueKey+':content'));}
      if(next==='goblin')later(2500,()=>sound('sweep',cueKey+':restore'));
      later(durations[next],()=>{effect='';paint();});return durations[next];
    }
    function stop(){clearJobs();stopSound();effect='';paused=false;stage.classList.remove('ccv2-paused');if(lastCat)lastCat.classList.remove('ccv2-cat-feeding');if(!destroyed)paint();}
    function pause(){if(destroyed||paused)return;paused=true;timerJobs.forEach(j=>{clearTimeout(j.id);j.remaining=Math.max(0,j.due-Date.now());});stage.classList.add('ccv2-paused');stopSound();}
    function resume(){if(destroyed||!paused||!isLive())return;paused=false;stage.classList.remove('ccv2-paused');const pending=timerJobs;timerJobs=[];pending.forEach(j=>later(j.remaining,j.callback));}
    const onClick=event=>{if(!effect&&isLive()&&event.target?.closest?.('.magic-room-cat')){sound('cat-content','cat:free:'+Date.now());const item=stage.querySelector('.magic-room-cat');item?.classList.add('ccv2-cat-greeting');later(2400,()=>item?.classList.remove('ccv2-cat-greeting'));}};
    stage.addEventListener('click',onClick);
    const observer=typeof view.MutationObserver==='function'?new view.MutationObserver(records=>{if(records.some(r=>Array.from(r.addedNodes||[]).some(n=>n.nodeType===1&&!n.classList?.contains('ccv2-cat-body'))))paint();}):null;
    const objects=stage.querySelector('#magicRoomObjects');if(objects)observer?.observe(objects,{childList:true});
    const onResize=()=>{if(!destroyed)placeAnchors();};view.addEventListener?.('resize',onResize);
    return {render,play,stop,pause,resume,retryArt,getArtStatus,setRoomGeometry:setGeometry,durations,handles:kind=>Object.hasOwn(durations,kind),destroy(){if(destroyed)return;destroyed=true;stop();observer?.disconnect();stage.removeEventListener('click',onClick);view.removeEventListener?.('resize',onResize);art.forEach(a=>{a.generation++;clearTimeout(a.timeout);a.image?.removeAttribute('src');});lastCat?.classList.remove('ccv2-cat-owner','ccv2-cat-feeding','ccv2-cat-greeting');lastCat?.querySelector('.ccv2-cat-body')?.remove();architecture.remove();layer.remove();stage.style.removeProperty('--ccv2-architecture-art');stage.classList.remove('ccv2-active','ccv2-paused','ccv2-cat-ready');for(const key of ['ccv2Effect','ccv2Dust','ccv2Event','ccv2Hungry','ccv2PetLevel'])delete stage.dataset[key];}};
  }
  global.HanziCottageCareEffectsV2=Object.freeze({create,durations,ART});
})(typeof window!=='undefined'?window:globalThis);
