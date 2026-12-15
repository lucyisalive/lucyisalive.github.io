(function (window) {
  'use strict';
  const DURATION = Object.freeze({hearth:10000, store:7500, sword:7000});
  const ASSETS = Object.freeze({
    hearth:'assets/story/castle-secret-hearth-v1.webp',
    store:'assets/story/castle-secret-store-v1.webp',
    sword:'assets/story/castle-secret-sword-v1.webp',
    road:'assets/story/castle-secret-road-v1.webp',
    atlas:'assets/story/castle-secret-atlas-v1.webp',
    fireCycle:'assets/story/castle-secret-fire-cycle-v2.webp',
    castleCycle:'assets/story/castle-secret-walking-castle-v2.webp',
    faces:'assets/story/castle-secret-mirror-faces-v2.webp',
    swordArt:'assets/story/castle-secret-sword-v3.webp',
    playerArms:'assets/story/castle-secret-forearms-v3.webp'
  });
  const CELLS = Object.freeze({castle:[0,0],spinach:[1,0],blade:[2,0],hands:[0,1],necklace:[1,1],woman:[2,1],man:[0,2],log:[1,2],candle:[2,2]});
  const CANDLES = [
    [16,41.9,6],[84,43.6,6],[17,56.9,7.5],[81,57.2,7.5],
    [33,56.3,7],[67,56.3,7],[20,78.2,10],[79,78.2,10],[42,78.2,11],[59,78.2,11]
  ];
  const blobUrls=new Map();
  let instance=0;
  function imageUrl(src,doc) {
    if(!/^data:image\/[^,]+;base64,/i.test(src))return src;
    if(blobUrls.has(src))return blobUrls.get(src);
    try {
      const view=doc.defaultView||window,comma=src.indexOf(','),binary=view.atob(src.slice(comma+1));
      const data=new Uint8Array(binary.length);
      for(let i=0;i<binary.length;i++)data[i]=binary.charCodeAt(i);
      const url=view.URL.createObjectURL(new view.Blob([data],{type:src.slice(5,comma).split(';')[0]}));
      blobUrls.set(src,url);return url;
    }catch(_){return src;}
  }
  function create({document:doc}) {
    const id='castle-secret-'+(++instance),art=Object.fromEntries(Object.entries(ASSETS).map(([k,v])=>[k,imageUrl(v,doc)]));
    const element=doc.createElement('div');element.className='story-scene story-castle-secrets';element.hidden=true;element.setAttribute('aria-hidden','true');
    element.style.setProperty('--cs-atlas',`url("${art.atlas}")`);
    element.style.setProperty('--cs-faces',`url("${art.faces}")`);
    element.style.setProperty('--cs-sword-rig',`url("${art.swordArt}")`);
    const sprite=(kind,cls='',attrs='')=>{
      const [x,y]=CELLS[kind];return `<i class="cs-sprite cs-${kind} ${cls}" style="--cs-sx:${x*50}%;--cs-sy:${y*50}%" ${attrs}></i>`;
    };
    // These are painted animation frames, not vector substitutes for flames or legs.
    // Browser view boxes select unchanged atlas pixels; no bitmap edits are needed.
    const flames=Array.from({length:8},(_,i)=>`<svg class="cs-fire-frame cs-raster-frame" data-fire-frame="${i}" viewBox="${(i%4)*313.5} ${i<4?100:610} 313.5 440" preserveAspectRatio="none" style="--cycle-delay:${-((8-i)%8)*.14}s"><image href="${art.fireCycle}" width="1254" height="1254"/></svg>`).join('');
    const castleFrames=Array.from({length:6},(_,i)=>`<svg class="cs-castle-frame cs-raster-frame" data-castle-frame="${i}" viewBox="${(i%3)*512} ${Math.floor(i/3)*512} 512 512" preserveAspectRatio="xMidYMid meet" style="--cycle-delay:${-((6-i)%6)*.3}s"><image href="${art.castleCycle}" width="1536" height="1024"/></svg>`).join('');
    const logs=Array.from({length:10},(_,i)=>`<div class="cs-fire-log" data-log="${i}" style="--log-x:${29+(i%5)*9}%;--log-y:${63-Math.floor(i/5)*1.8}%;--log-turn:${-13+(i%4)*9}deg">${sprite('log')}</div>`).join('');
    element.innerHTML=`
      <section class="cs-panel cs-hearth" data-castle-scene="hearth" hidden><div class="cs-frame">
        <div class="cs-furnace-room"><img class="cs-room-art" src="${art.hearth}" alt=""/>
          <div class="cs-furnace-glow"></div><div class="cs-firewood">${logs}</div>
          <div class="cs-fire">${flames}</div><img class="cs-room-art cs-furnace-front" src="${art.hearth}" alt=""/>
          <div class="cs-embers">${Array.from({length:18},(_,i)=>`<i style="--ember-x:${26+(i*17)%49}%;--ember-delay:${i*-.27}s;--ember-drift:${(i%5-2)*19}px"></i>`).join('')}</div>
          <svg class="cs-power-pipes" viewBox="0 0 600 800"><path d="M202 380C125 363 91 334 90 245V178Q90 138 148 143L228 171M390 381C467 355 494 315 480 243L432 214V145M320 337V15"/></svg>
        </div>
        <div class="cs-castle-outside"><div class="cs-valley-drift"><img class="cs-room-art" src="${art.road}" alt=""/></div>
          <div class="cs-castle-shadow"></div><div class="cs-walking-castle">${castleFrames}</div>
          <div class="cs-road-dust">${Array.from({length:8},(_,i)=>`<i style="--dust-i:${i}"></i>`).join('')}</div>
        </div><div class="cs-frame-shade"></div>
      </div></section>
      <section class="cs-panel cs-store" data-castle-scene="store" hidden><div class="cs-frame">
        <div class="cs-store-world"><img class="cs-room-art cs-store-art" src="${art.store}" alt=""/>
          <div class="cs-candle-warmth"></div>
          <div class="cs-mirror-faces"><i class="cs-mirror-face cs-face-a" data-mirror-face="elf"></i><i class="cs-mirror-face cs-face-b" data-mirror-face="old-man"></i><i class="cs-mirror-face cs-face-c" data-mirror-face="girl"></i><div class="cs-mirror-sheen"></div></div>
          <p class="cs-necklace-message">戴上项链，便能任意变化容颜。</p>
          <div class="cs-found-necklace">${sprite('necklace')}<i class="cs-jewel-spark"></i></div>
          <div class="cs-candles">${CANDLES.map(([x,y,w],i)=>`<div class="cs-candle-unit" data-candle="${i}" style="--candle-x:${x}%;--candle-y:${y}%;--candle-w:${w}%">${sprite('candle')}<i class="cs-candle-flame"></i><i class="cs-candle-halo"></i></div>`).join('')}</div>
          <div class="cs-store-darkness"></div>
        </div><div class="cs-frame-shade"></div>
      </div></section>
      <section class="cs-panel cs-sword" data-castle-scene="sword" hidden><div class="cs-frame">
        <div class="cs-sword-world"><img class="cs-room-art" src="${art.sword}" alt=""/>
          <div class="cs-stone-aura"></div><div class="cs-sword-rig" data-sword-rig="continuous"><i class="cs-blade-layer" data-sword-layer="same-blade"></i></div>
          <img class="cs-room-art cs-stone-front" src="${art.sword}" alt=""/>
          <div class="cs-player-arms" data-sword-rig="player-foreground"><div class="cs-hands-approach"><svg class="cs-arms-grip cs-contact-hands" data-sword-layer="gripping-hands" viewBox="0 0 1086 492" preserveAspectRatio="none"><image href="${art.playerArms}" width="1086" height="1448"/></svg><svg class="cs-arms-sleeves" data-sword-layer="continuous-sleeves" viewBox="0 492 1086 956" preserveAspectRatio="none"><image href="${art.playerArms}" width="1086" height="1448"/></svg></div></div>
          <div class="cs-stone-contact"><i></i><i></i><i></i><i></i><i></i><i></i></div>
          <div class="cs-strength-streams">${Array.from({length:10},(_,i)=>`<i data-strength="${i}" style="--strength-i:${i}"></i>`).join('')}</div>
          <div class="cs-spinach-tray">${Array.from({length:10},(_,i)=>`<div class="cs-spinach-item" data-spinach="${i}" style="--leaf-x:${10+i*6}%;--leaf-y:${84.5+(i%3)*1.9}%;--leaf-turn:${-34+i*8}deg">${sprite('spinach')}</div>`).join('')}</div>
          <div class="cs-spinach-bite">${sprite('spinach')}</div><div class="cs-sword-rays"></div>
        </div><div class="cs-frame-shade"></div>
      </div></section>`;
    doc.body.appendChild(element);
    const scenes=Object.fromEntries(Object.keys(DURATION).map(k=>[k,element.querySelector(`[data-castle-scene="${k}"]`)]));
    const logsEls=Array.from(element.querySelectorAll('[data-log]')),candles=Array.from(element.querySelectorAll('[data-candle]')),
      spinach=Array.from(element.querySelectorAll('[data-spinach]')),strength=Array.from(element.querySelectorAll('[data-strength]'));
    const counts={hearth:0,store:0,sword:0},phases={hearth:'progress',store:'progress',sword:'progress'};
    let current=null,epoch=0,disposed=false;const timers=new Set();
    const motion=doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)');
    const reduced=()=>Boolean(motion?.matches);
    function layoutPlayerArms(){
      const rect=scenes.sword.querySelector('.cs-frame').getBoundingClientRect?.();
      if(!rect?.width||!rect?.height)return;
      // A perspective warp widens the unchanged lower robe texture toward the
      // viewer. Its top edge exactly meets the unwarped wrist image; its bottom
      // stays beyond the viewport even after the entire grip moves upward.
      const w=rect.width*.5,h=rect.height*.984;
      element.style.setProperty('--cs-sleeve-warp',`matrix3d(1,0,0,0,${-w/(4*h)},0.5,0,${-.5/h},0,0,1,0,0,0,0,1)`);
    }
    function cancel(){epoch++;timers.forEach(t=>window.clearTimeout(t));timers.clear();}
    function later(ms,fn){const token=epoch;const t=window.setTimeout(()=>{timers.delete(t);if(!disposed&&token===epoch)fn();},ms);timers.add(t);}
    function clearPhase(stage){const s=scenes[stage];s.classList.remove('cs-is-ending','cs-is-finished','cs-outside','cs-jewel-revealed','cs-face-changed','cs-face-old','cs-face-child','cs-sword-gripped','cs-sword-pulling','cs-sword-raised');s.dataset.contact='none';}
    function finalPose(stage){clearPhase(stage);if(counts[stage]!==10){phases[stage]='progress';return;}phases[stage]='done';scenes[stage].classList.add('cs-is-finished');if(stage==='hearth')scenes[stage].classList.add('cs-outside');if(stage==='store')scenes[stage].classList.add('cs-jewel-revealed','cs-face-child','cs-face-changed');if(stage==='sword'){scenes[stage].classList.add('cs-sword-gripped','cs-sword-raised');scenes[stage].dataset.contact='clear';}}
    function resetExit(){cancel();Object.keys(scenes).forEach(finalPose);}
    function begin(stage){cancel();clearPhase(stage);if(reduced()||doc.hidden){finalPose(stage);return 0;}const scene=scenes[stage];phases[stage]='ending';scene.classList.add('cs-is-ending');
      if(stage==='hearth')later(2800,()=>scene.classList.add('cs-outside'));
      if(stage==='store'){later(1100,()=>scene.classList.add('cs-jewel-revealed'));later(3100,()=>scene.classList.add('cs-face-old'));later(5000,()=>scene.classList.add('cs-face-child','cs-face-changed'));}
      if(stage==='sword'){later(800,()=>{scene.classList.add('cs-sword-gripped');scene.dataset.contact='gripped';});later(2300,()=>{scene.classList.add('cs-sword-pulling');scene.dataset.contact='pulling';});later(5200,()=>{scene.classList.add('cs-sword-raised');scene.dataset.contact='clear';});}
      later(DURATION[stage],()=>{phases[stage]='done';scene.classList.add('cs-is-finished');});return DURATION[stage];
    }
    function render(stage,count,animate=false){
      if(disposed)return;const switching=current!==stage;Object.entries(scenes).forEach(([k,s])=>{s.hidden=k!==stage;});element.hidden=!scenes[stage];
      if(!scenes[stage]){resetExit();current=stage;return;}
      const next=Math.max(0,Math.min(10,Math.floor(Number(count)||0))),previous=counts[stage];
      if(!switching&&next===previous)return;
      if(switching||next<previous)resetExit();
      const scene=scenes[stage],changed=animate&&!switching&&next>previous&&!reduced()&&!doc.hidden;
      scene.dataset.count=String(next);element.dataset.stage=stage;element.dataset.count=String(next);scene.style.setProperty('--cs-progress',String(next/10));scene.classList.toggle('cs-has-progress',next>0);
      if(stage==='sword')layoutPlayerArms();
      if(stage==='hearth')logsEls.forEach((e,i)=>{e.classList.toggle('cs-added',i<next);e.classList.remove('cs-new');if(changed&&i===next-1){void e.offsetWidth;e.classList.add('cs-new');}});
      if(stage==='store')candles.forEach((e,i)=>{e.classList.toggle('cs-lit',i<next);e.classList.remove('cs-new');if(changed&&i===next-1){void e.offsetWidth;e.classList.add('cs-new');}});
      if(stage==='sword'){spinach.forEach((e,i)=>e.classList.toggle('cs-eaten',i<next));strength.forEach((e,i)=>e.classList.toggle('cs-powered',i<next));scene.classList.remove('cs-take-bite');if(changed){void scene.offsetWidth;scene.classList.add('cs-take-bite');}}
      counts[stage]=next;current=stage;
      if(next===10){if(changed)begin(stage);else finalPose(stage);}else{clearPhase(stage);phases[stage]='progress';}
    }
    const visibility=()=>{element.classList.toggle('cs-paused',Boolean(doc.hidden));if(doc.hidden)resetExit();};doc.addEventListener('visibilitychange',visibility);
    const motionChange=()=>{if(reduced())resetExit();};motion?.addEventListener?.('change',motionChange);
    doc.defaultView?.addEventListener?.('resize',layoutPlayerArms);
    visibility();
    element.querySelectorAll('img').forEach(img=>img.addEventListener('error',()=>{img.hidden=true;}));
    return {element,render,resetExit,playExit:()=>0,arrivalTime:stage=>reduced()?0:DURATION[stage]||0,
      isEndingComplete:stage=>counts[stage]===10&&phases[stage]==='done',
      dispose(){disposed=true;cancel();doc.removeEventListener?.('visibilitychange',visibility);motion?.removeEventListener?.('change',motionChange);doc.defaultView?.removeEventListener?.('resize',layoutPlayerArms);element.remove?.();}};
  }
  window.HanziCastleSecretsStory=Object.freeze({create});
})(window);
