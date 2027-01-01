(function (window) {
  'use strict';

  const STAGES = ['transfigure', 'sprites', 'letter'];
  const ENDING_TIMES = Object.freeze({transfigure:7000, sprites:9000, letter:3200});
  const ASSETS = Object.freeze({
    classroom:'assets/story/enchant-transfigure-room-v1.webp',
    sitting:'assets/story/enchant-sprites-room-v2.webp',
    basin:'assets/story/enchant-letter-basin-v1.webp',
    actors:'assets/story/enchant-actors-atlas-v1.webp',
    cage:'assets/story/enchant-cage-atlas-v2.webp',
    potion:'assets/story/enchant-potion-bottle-v2.webp',
    ink:'assets/story/enchant-letter-calligraphy-v2.webp',
    veil:'assets/story/enchant-transfigure-veil-v3.webp'
  });
  const MESSAGE = '你就是那个天选魔法师';
  const RUNE_PATHS = [
    'M-14 16L0-19 14 16M-9 4H9M0-19V23',
    'M-17-14L17 14M17-14L-17 14M0-21V23',
    'M0-22V22M-15-12L0-2 15-12M-15 8L0 18 15 8',
    'M0-21L17 0 0 21-17 0Z M-11 0H11',
    'M-14 20V-20L14-5-14 5 14 20V-20',
    'M-17 19L0-20 17 19M-20-2H20M-11 19H11',
    'M-16-16H16L-16 16H16M0-23V23',
    'M-14-20L14 0-14 20M14-20L-14 0 14 20',
    'M0-23V23M-18-9L0 6 18-9M-18 13H18',
    'M-18 0L0-21 18 0 0 21Z M0-11V11M-8 0H8'
  ];
  const RUNE_POSITIONS = [[150,496],[196,371],[284,259],[388,184],[500,157],[612,184],[716,259],[804,371],[850,496],[500,846]];
  // Free flight stays outside the cage's solid volume. Captures can then take
  // a continuous route above it and through its real right-side doorway.
  const FLIGHTS = [[19,31,12,-9],[42,24,-15,7],[67,30,10,3],[30,45,-13,-12],[90,45,-6,6],[16,58,11,-8],[39,48,-8,-10],[85,61,-6,-7],[30,68,8,3],[62,23,-15,-8]];
  let instances = 0;

  function spriteMarkup(index, released = false) {
    const [x,y,dx,dy]=FLIGHTS[index];
    return `<div class="enc-sprite${released?' enc-released-sprite':''}" data-sprite="${index}" style="--sprite-x:${x}%;--sprite-y:${y}%;--flight-x:${dx}%;--flight-y:${dy}%;--sprite-turn:${index%2?-11:14}deg;--sprite-delay:${-index*.39}s;--sprite-speed:${3.2+index*.19}s;--release-delay:${index*.1}s;--cage-x:${30+(index%5)*9}%;--cage-y:${58+Math.floor(index/5)*17}%">
      <i class="enc-fairy-halo"></i><i class="enc-sprite-body enc-sprite-variant-${index%2}"></i>
      <svg class="enc-sprite-fallback" viewBox="0 0 100 100"><path d="M49 45C7 4 1 45 39 58 7 57 15 90 43 66M52 45C91 4 99 45 62 58 93 57 86 88 58 66" fill="#c8c69b80" stroke="#e6dab3" stroke-width="1.4"/><path d="M47 36L42 17 56 18 55 36 66 56 58 67 64 85 56 91 49 70 43 86 35 82 40 62 32 56Z" fill="#3a6a47" stroke="#deb77a" stroke-width="2"/><circle cx="50" cy="28" r="10" fill="#d4b394"/></svg>
    </div>`;
  }

  function create({document:doc}) {
    const id='enchant-'+(++instances);
    const scene=doc.createElement('div');
    scene.className='story-enchantment';scene.hidden=true;scene.setAttribute('aria-hidden','true');
    scene.style.setProperty('--enc-actors',`url("${ASSETS.actors}")`);
    scene.style.setProperty('--enc-ink-art',`url("${ASSETS.ink}")`);
    scene.innerHTML=`<div class="enc-frame">
      <section class="enc-panel enc-transfigure" data-enc-stage="transfigure" hidden>
        <div class="enc-room-fallback"></div><img class="enc-background" src="${ASSETS.classroom}" alt="" draggable="false">
        <div class="enc-magic-floor"></div><div class="enc-dais-shadow"></div>
        <svg class="enc-runes" viewBox="0 0 1000 1333" preserveAspectRatio="none">${RUNE_PATHS.map((path,index)=>`<g class="enc-rune" data-rune="${index}" transform="translate(${RUNE_POSITIONS[index][0]} ${RUNE_POSITIONS[index][1]})"><circle r="27"/><path d="${path}"/></g>`).join('')}</svg>
        <div class="enc-frog"><div class="enc-actor enc-frog-art"></div><svg class="enc-frog-fallback" viewBox="0 0 160 120"><ellipse cx="80" cy="80" rx="48" ry="26" fill="#416942" stroke="#c2b67c" stroke-width="2"/><path d="M38 76Q4 82 16 104L49 98M123 76Q155 82 143 104L112 98" fill="#315135" stroke="#b5b471" stroke-width="3"/><circle cx="55" cy="57" r="15" fill="#8c9e52"/><circle cx="105" cy="57" r="15" fill="#8c9e52"/><circle cx="55" cy="54" r="6" fill="#172315"/><circle cx="105" cy="54" r="6" fill="#172315"/></svg></div>
        <div class="enc-prince"><div class="enc-actor enc-prince-art"></div><svg class="enc-prince-fallback" viewBox="0 0 180 380"><path d="M61 91L32 132 17 224 38 232 56 166 61 248 120 248 126 164 147 216 168 209 145 128 115 92Z" fill="#192f4a" stroke="#b59b60" stroke-width="4"/><path d="M65 244L60 357H84L93 272 101 357H125L118 244" fill="#192333" stroke="#6c6352" stroke-width="3"/><path d="M63 46C60 6 123 3 124 46L118 85 94 101 70 83Z" fill="#d2af91"/><path d="M64 53Q47 1 94 8Q136 1 125 54L111 27 78 34Z" fill="#211b1c"/></svg></div>
        <div class="enc-transform-veil enc-transform-veil-back"><img src="${ASSETS.veil}" alt="" draggable="false"></div>
        <div class="enc-transform-veil enc-transform-veil-front"><img src="${ASSETS.veil}" alt="" draggable="false"></div>
        <div class="enc-spell-dust">${Array.from({length:28},(_,i)=>`<i style="--dust-x:${18+(i*23)%65}%;--dust-y:${17+(i*19)%73}%;--dust-delay:${(i%7)*.15}s;--dust-drift:${(i%2?1:-1)*(6+i%11)}px"></i>`).join('')}</div>
      </section>
      <section class="enc-panel enc-sprites" data-enc-stage="sprites" hidden>
        <div class="enc-room-fallback"></div><img class="enc-background" src="${ASSETS.sitting}" alt="" draggable="false">
        <div class="enc-free-sprites">${FLIGHTS.map((_,i)=>spriteMarkup(i)).join('')}</div>
        <div class="enc-catch-travel">${spriteMarkup(0)}<i class="enc-catching-ring"></i></div>
        <div class="enc-cage-journey"><div class="enc-cage-shadow"></div><div class="enc-cage">
          <div class="enc-captive-sprites">${FLIGHTS.map((_,i)=>spriteMarkup(i)).join('')}</div>
          <div class="enc-cage-art enc-cage-art-closed"><img src="${ASSETS.cage}" alt="" draggable="false"></div>
          <div class="enc-cage-art enc-cage-art-open"><img src="${ASSETS.cage}" alt="" draggable="false"></div>
        </div></div>
        <div class="enc-release-flock">${FLIGHTS.map((_,i)=>spriteMarkup(i,true)).join('')}</div>
        <div class="enc-window-shimmer"></div>
      </section>
      <section class="enc-panel enc-letter" data-enc-stage="letter" hidden>
        <div class="enc-room-fallback"></div><img class="enc-background" src="${ASSETS.basin}" alt="" draggable="false">
        <div class="enc-basin-water"><div class="enc-letter-text" aria-label="${MESSAGE}">${[...MESSAGE].map((char,index)=>`<span class="enc-letter-char" data-letter="${index}" data-character="${char}" style="--letter-i:${index};--ink-x:${(index%5)*25}%;--ink-y:${Math.floor(index/5)*100}%"><i class="enc-ink-bleed"></i><i class="enc-ink-print"></i></span>`).join('')}</div><i class="enc-water-reflection"></i><i class="enc-water-ring enc-water-ring-a"></i><i class="enc-water-ring enc-water-ring-b"></i></div>
        <div class="enc-potion"><img src="${ASSETS.potion}" alt="" draggable="false"><i class="enc-potion-mouth"></i></div><i class="enc-potion-drop"></i><div class="enc-letter-awakening"></div>
      </section>
      <div class="enc-frame-vignette"></div>
    </div>`;
    doc.body.insertBefore(scene,doc.body.firstChild);
    const panels=Array.from(scene.querySelectorAll('[data-enc-stage]'));
    const runes=Array.from(scene.querySelectorAll('[data-rune]'));
    const letters=Array.from(scene.querySelectorAll('[data-letter]'));
    const freeSprites=Array.from(scene.querySelectorAll('.enc-free-sprites [data-sprite]'));
    const captives=Array.from(scene.querySelectorAll('.enc-captive-sprites [data-sprite]'));
    const motion=window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const reduced=()=>Boolean(motion?.matches);
    const timers=new Set();let stage,count=0,generation=0,disposed=false,endingDeadline=0;
    const now=()=>window.performance?.now?.()??Date.now();
    function clearTimers(){generation++;timers.forEach(timer=>window.clearTimeout(timer));timers.clear();}
    function later(delay,fn){const token=generation;const timer=window.setTimeout(()=>{timers.delete(timer);if(!disposed&&token===generation)fn();},delay);timers.add(timer);}
    function finalPose(){endingDeadline=0;scene.classList.remove('enc-ending','enc-pulse','enc-drop-active','enc-drop-contact','enc-capture-active','enc-catch-active');scene.classList.toggle('enc-finished',count===10);scene.dataset.capturePhase='closed';scene.dataset.phase=count===10?({transfigure:'prince',sprites:'released',letter:'revealed'}[stage]||'finished'):'progress';}
    function resetExit(){clearTimers();finalPose();scene.querySelectorAll('.enc-arriving').forEach(item=>item.classList.remove('enc-arriving'));}
    function beginEnding(){
      clearTimers();
      if(reduced()||doc.hidden){finalPose();return 0;}
      scene.classList.remove('enc-finished','enc-ending');void scene.offsetWidth;scene.classList.add('enc-ending');
      endingDeadline=now()+ENDING_TIMES[stage];
      scene.dataset.phase={transfigure:'transforming',sprites:'carrying',letter:'revealing'}[stage];
      if(stage==='sprites')later(5200,()=>{scene.dataset.phase='releasing';});
      later(ENDING_TIMES[stage],finalPose);
      return ENDING_TIMES[stage];
    }
    const failedArt=new Set();
    scene.querySelectorAll('img').forEach(img=>{
      let hiddenByError=false,previousHidden=false;
      img.addEventListener('error',()=>{
        if(disposed)return;
        if(!hiddenByError)previousHidden=img.hidden;
        hiddenByError=true;img.dataset.artErrorHidden='true';img.hidden=true;
        failedArt.add(img);scene.classList.add('enc-background-unavailable');
      });
      img.addEventListener('load',()=>{
        if(disposed||!hiddenByError||!(img.naturalWidth>0))return;
        img.hidden=previousHidden;hiddenByError=false;delete img.dataset.artErrorHidden;
        failedArt.delete(img);scene.classList.toggle('enc-background-unavailable',failedArt.size>0);
      });
    });
    const actors=doc.createElement('img');
    actors.addEventListener('load',()=>scene.classList.toggle('enc-has-actors',Boolean(actors.naturalWidth)));
    actors.addEventListener('error',()=>scene.classList.remove('enc-has-actors'));
    actors.src=ASSETS.actors;
    const ink=doc.createElement('img');
    ink.addEventListener('load',()=>{if(!disposed&&ink.naturalWidth>0)scene.classList.remove('enc-ink-unavailable');});
    ink.addEventListener('error',()=>scene.classList.add('enc-ink-unavailable'));
    ink.src=ASSETS.ink;
    function artRecovered(source,replacement){
      if(disposed||!source||!replacement)return false;
      const absolute=value=>{try{return new (doc.defaultView||window).URL(value,doc.baseURI).href;}catch(_){return String(value);}};
      let matched=false;
      [[actors,ASSETS.actors],[ink,ASSETS.ink]].forEach(([probe,original])=>{
        if(![original,probe.src].some(value=>absolute(value)===absolute(source)))return;
        matched=true;
        // The actual detached probe must load, too. Do not fake readiness from
        // an unrelated preloader or clear the calligraphy fallback prematurely.
        if(probe.src!==replacement)probe.src=replacement;
      });
      return matched;
    }
    function artSources(nextStage=stage){
      if(disposed)return [];
      return nextStage==='letter'?[ink.src]:['transfigure','sprites'].includes(nextStage)?[actors.src]:[];
    }
    function beginPotionDrop(){
      scene.classList.remove('enc-drop-active','enc-drop-contact');
      scene.dataset.dropContact='waiting';
      later(550,()=>{
        // The mouth marker rotates with the painted glass bottle. Measure that
        // actual point, rather than guessing a drop origin elsewhere on screen.
        const mouth=scene.querySelector('.enc-potion-mouth').getBoundingClientRect?.(),frame=scene.querySelector('.enc-frame').getBoundingClientRect?.();
        let x=53,y=37;
        if(mouth&&frame?.width&&frame?.height){x=(mouth.left+mouth.width/2-frame.left)/frame.width*100;y=(mouth.top+mouth.height/2-frame.top)/frame.height*100;}
        scene.style.setProperty('--drop-x',x+'%');scene.style.setProperty('--drop-y',y+'%');
        scene.classList.add('enc-drop-active');scene.dataset.dropContact='falling';
        later(650,()=>{scene.classList.add('enc-drop-contact');scene.dataset.dropContact='paper';});
      });
    }
    function beginCapture(index,origin){
      const [x,y]=origin||FLIGHTS[index],cageX=30+(index%5)*9,cageY=58+Math.floor(index/5)*17;
      // Reach a point ABOVE the cage from the current safe side, then go
      // around its right exterior. Never cut diagonally through the bars.
      const safeX=x<49?43:x>77?82:x;
      scene.style.setProperty('--catch-x',x+'%');scene.style.setProperty('--catch-y',y+'%');
      scene.style.setProperty('--catch-safe-x',safeX+'%');scene.style.setProperty('--catch-safe-y','28%');
      scene.style.setProperty('--catch-target-x',(43+.38*cageX)+'%');scene.style.setProperty('--catch-target-y',(36.4+.285*cageY)+'%');
      const body=scene.querySelector('.enc-catch-travel .enc-sprite-body');body.classList.toggle('enc-sprite-variant-0',index%2===0);body.classList.toggle('enc-sprite-variant-1',index%2===1);
      scene.classList.remove('enc-catch-active','enc-capture-active');void scene.offsetWidth;
      scene.classList.add('enc-catch-active','enc-capture-active');scene.dataset.capturePhase='opening';
      later(300,()=>{scene.dataset.capturePhase='routing';});
      later(1500,()=>{scene.dataset.capturePhase='approaching';});
      later(1850,()=>{scene.dataset.capturePhase='entering';});
      later(2200,()=>{scene.dataset.capturePhase='closing';});
      later(2450,()=>{scene.classList.remove('enc-catch-active','enc-capture-active');scene.dataset.capturePhase='closed';});
    }
    function render(nextStage,nextCount,animate=false){
      if(disposed)return;
      const switched=stage!==nextStage;
      scene.hidden=!STAGES.includes(nextStage);
      if(scene.hidden){resetExit();stage=nextStage;return;}
      const next=Math.max(0,Math.min(10,Math.floor(Number(nextCount)||0)));
      const previous=count,changed=Boolean(animate&&!switched&&next>previous);
      if(changed)clearTimers();
      if(switched||next<previous)resetExit();
      stage=nextStage;count=next;
      scene.dataset.stage=stage;scene.dataset.count=String(count);
      scene.dataset.free=String(10-count);scene.dataset.captured=String(count);
      scene.style.setProperty('--enc-progress',String(count/10));
      panels.forEach(panel=>{panel.hidden=panel.dataset.encStage!==stage;});
      runes.forEach((rune,index)=>rune.classList.toggle('is-lit',index<count));
      letters.forEach((letter,index)=>{
        letter.classList.toggle('is-revealed',index<count);
        if(switched||next!==previous)letter.classList.remove('enc-arriving');
        if(changed&&index===count-1)letter.classList.add('enc-arriving');
      });
      let captureOrigin;
      if(stage==='sprites'&&changed){
        const box=freeSprites[count-1]?.getBoundingClientRect?.(),frame=scene.querySelector('.enc-frame').getBoundingClientRect?.();
        if(box?.width&&frame?.width&&frame?.height)captureOrigin=[(box.left+box.width/2-frame.left)/frame.width*100,(box.top+box.height/2-frame.top)/frame.height*100];
      }
      freeSprites.forEach((sprite,index)=>{sprite.hidden=index<count;});
      captives.forEach((sprite,index)=>{
        sprite.hidden=index>=count;
        if(switched||next!==previous)sprite.classList.remove('enc-arriving');
        if(stage==='sprites'&&changed&&index===count-1&&!reduced()&&!doc.hidden)sprite.classList.add('enc-arriving');
      });
      if(switched||next!==previous)scene.classList.remove('enc-catch-active','enc-capture-active');
      if(changed&&!reduced()&&!doc.hidden){scene.classList.remove('enc-pulse');void scene.offsetWidth;scene.classList.add('enc-pulse');later(stage==='letter'?3100:1700,()=>scene.classList.remove('enc-pulse'));}
      if(count===10){if(changed)beginEnding();else if(switched||previous!==count)finalPose();}
      else if(switched||previous!==count){scene.classList.remove('enc-ending','enc-finished');scene.dataset.phase='progress';}
      if(stage==='letter'&&changed&&!reduced()&&!doc.hidden)beginPotionDrop();
      if(stage==='sprites'&&changed&&!reduced()&&!doc.hidden)beginCapture(count-1,captureOrigin);
    }
    function playExit(nextStage){if(nextStage!==stage||count!==10||scene.classList.contains('enc-finished'))return 0;if(scene.classList.contains('enc-ending'))return Math.max(0,endingDeadline-now());return beginEnding();}
    function onVisibility(){if(doc.hidden)resetExit();}
    function onMotion(){if(reduced())resetExit();}
    doc.addEventListener('visibilitychange',onVisibility);
    motion?.addEventListener?.('change',onMotion);
    function dispose(){resetExit();disposed=true;doc.removeEventListener?.('visibilitychange',onVisibility);motion?.removeEventListener?.('change',onMotion);scene.remove?.();}
    return {element:scene,render,playExit,resetExit,dispose,artRecovered,artSources,isEndingComplete:nextStage=>nextStage===stage&&count===10&&scene.classList.contains('enc-finished'),arrivalTime:(nextStage=stage)=>STAGES.includes(nextStage)&&!reduced()&&!doc.hidden?ENDING_TIMES[nextStage]:0};
  }
  window.HanziEnchantmentRoomStory=Object.freeze({create,STAGES:Object.freeze(STAGES),ENDING_TIMES,ASSETS});
})(window);
