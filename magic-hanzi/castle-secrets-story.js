(function (window) {
  'use strict';
  const DURATION = Object.freeze({hearth:10000, store:7500, sword:7000});
  const ASSETS = Object.freeze({
    hearth:'assets/story/castle-secret-hearth-v1.webp',
    store:'assets/story/castle-secret-store-v1.webp',
    sword:'assets/story/castle-secret-sword-v1.webp',
    road:'assets/story/castle-secret-road-v1.webp',
    atlas:'assets/story/castle-secret-atlas-v1.webp'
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
    const sprite=(kind,cls='',attrs='')=>{
      const [x,y]=CELLS[kind];return `<i class="cs-sprite cs-${kind} ${cls}" style="--cs-sx:${x*50}%;--cs-sy:${y*50}%" ${attrs}></i>`;
    };
    const flames=Array.from({length:7},(_,i)=>`<g class="cs-fire-tongue" style="--fire-i:${i};--fire-delay:${-.19*i}s" transform="translate(${90+i*63} 0)"><path d="M0 260C-45 200-47 161-27 117C-20 177 9 146 4 87C0 51 28 25 32 0C40 68 84 77 59 145C92 119 102 181 80 210C66 244 39 267 0 260Z" fill="url(#${id}-fire)"/><path d="M8 260C-7 234 1 216 21 194C17 224 40 216 37 179C63 213 65 244 38 260Z" fill="#fff3b6"/></g>`).join('');
    const logs=Array.from({length:10},(_,i)=>`<div class="cs-fire-log" data-log="${i}" style="--log-x:${23+(i%5)*10}%;--log-y:${64-Math.floor(i/5)*2.4}%;--log-turn:${-13+(i%4)*9}deg">${sprite('log')}</div>`).join('');
    const rod=(path)=>`<path class="cs-leg-outline" d="${path}"/><path class="cs-leg-metal" d="${path}"/><path class="cs-leg-sheen" d="${path}"/>`;
    const joint=(x,y,r)=>`<g transform="translate(${x} ${y})"><circle class="cs-joint" r="${r}"/><circle class="cs-joint-inner" r="${r*.63}"/><circle class="cs-joint-bolt" r="${r*.22}"/><path class="cs-joint-slot" d="M-2-1L2 1"/></g>`;
    const legs=Array.from({length:4},(_,i)=>`<g class="cs-walking-leg cs-walking-leg-${i}" transform="translate(${190+i*120} 0)" style="--leg-delay:${i%2?'-1.25s':'0s'}"><g class="cs-upper-leg">${rod('M0 0L-26 93')}<path class="cs-piston" d="M12 13L-5 76"/><path class="cs-piston-core" d="M12 13L2 49"/>${joint(-26,93,11)}<g class="cs-lower-leg" transform="translate(-26 93)">${rod('M0 0L21 93')}<path class="cs-piston" d="M-10 20L5 78"/><path class="cs-piston-core" d="M-10 20L-2 50"/><ellipse class="cs-foot-shadow" cx="24" cy="109" rx="38" ry="4"/><path class="cs-mechanical-foot" d="M2 88L40 91L52 103L48 108L-8 108L-11 101Z"/><path class="cs-foot-bevel" d="M-8 101L46 103M8 95L36 97"/><circle class="cs-foot-rivet" cx="6" cy="102" r="2"/><circle class="cs-foot-rivet" cx="35" cy="103" r="2"/></g></g>${joint(0,0,15)}</g>`).join('');
    element.innerHTML=`
      <section class="cs-panel cs-hearth" data-castle-scene="hearth" hidden><div class="cs-frame">
        <div class="cs-furnace-room"><img class="cs-room-art" src="${art.hearth}" alt=""/>
          <div class="cs-furnace-glow"></div><div class="cs-firewood">${logs}</div>
          <svg class="cs-fire" viewBox="0 0 600 300"><defs><linearGradient id="${id}-fire" x2="0" y2="1"><stop stop-color="#fff2b0"/><stop offset=".38" stop-color="#ffb13c"/><stop offset=".75" stop-color="#d44712"/><stop offset="1" stop-color="#6f1708"/></linearGradient></defs>${flames}</svg>
          <div class="cs-embers">${Array.from({length:18},(_,i)=>`<i style="--ember-x:${26+(i*17)%49}%;--ember-delay:${i*-.27}s;--ember-drift:${(i%5-2)*19}px"></i>`).join('')}</div>
          <svg class="cs-power-pipes" viewBox="0 0 600 800"><path d="M202 380C125 363 91 334 90 245V178Q90 138 148 143L228 171M390 381C467 355 494 315 480 243L432 214V145M320 337V15"/></svg>
        </div>
        <div class="cs-castle-outside"><div class="cs-valley-drift"><img class="cs-room-art" src="${art.road}" alt=""/></div>
          <div class="cs-castle-shadow"></div><div class="cs-walking-castle"><svg class="cs-leg-machine" viewBox="0 0 800 450" style="--cs-metal:url(#${id}-brass);--cs-joint:url(#${id}-joint)"><defs><linearGradient id="${id}-brass" x1="-30" y1="0" x2="35" y2="8" gradientUnits="userSpaceOnUse"><stop stop-color="#222b29"/><stop offset=".22" stop-color="#5a6457"/><stop offset=".4" stop-color="#a19470"/><stop offset=".49" stop-color="#d2c298"/><stop offset=".61" stop-color="#6e715a"/><stop offset="1" stop-color="#222b28"/></linearGradient><radialGradient id="${id}-joint" cx="33%" cy="26%"><stop stop-color="#b9ac87"/><stop offset=".35" stop-color="#777e69"/><stop offset=".75" stop-color="#454f43"/><stop offset="1" stop-color="#202a26"/></radialGradient></defs><g transform="translate(0 235)">${legs}</g></svg>${sprite('castle','cs-castle-body')}<div class="cs-castle-heart"></div><div class="cs-chimney-steam"><i></i><i></i><i></i></div></div>
          <div class="cs-road-dust">${Array.from({length:8},(_,i)=>`<i style="--dust-i:${i}"></i>`).join('')}</div>
        </div><div class="cs-frame-shade"></div>
      </div></section>
      <section class="cs-panel cs-store" data-castle-scene="store" hidden><div class="cs-frame">
        <div class="cs-store-world"><img class="cs-room-art cs-store-art" src="${art.store}" alt=""/>
          <div class="cs-candle-warmth"></div>
          <div class="cs-mirror-faces">${sprite('woman','cs-mirror-face cs-face-a')}${sprite('man','cs-mirror-face cs-face-b')}<div class="cs-mirror-sheen"></div></div>
          <div class="cs-found-necklace">${sprite('necklace')}<i class="cs-jewel-spark"></i></div>
          <div class="cs-candles">${CANDLES.map(([x,y,w],i)=>`<div class="cs-candle-unit" data-candle="${i}" style="--candle-x:${x}%;--candle-y:${y}%;--candle-w:${w}%">${sprite('candle')}<i class="cs-candle-flame"></i><i class="cs-candle-halo"></i></div>`).join('')}</div>
          <div class="cs-store-darkness"></div>
        </div><div class="cs-frame-shade"></div>
      </div></section>
      <section class="cs-panel cs-sword" data-castle-scene="sword" hidden><div class="cs-frame">
        <div class="cs-sword-world"><img class="cs-room-art" src="${art.sword}" alt=""/>
          <div class="cs-stone-aura"></div><div class="cs-embedded-blade">${sprite('blade')}</div>
          <div class="cs-grasped-blade">${sprite('hands')}</div>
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
    function cancel(){epoch++;timers.forEach(t=>window.clearTimeout(t));timers.clear();}
    function later(ms,fn){const token=epoch;const t=window.setTimeout(()=>{timers.delete(t);if(!disposed&&token===epoch)fn();},ms);timers.add(t);}
    function clearPhase(stage){const s=scenes[stage];s.classList.remove('cs-is-ending','cs-is-finished','cs-outside','cs-jewel-revealed','cs-face-changed','cs-sword-gripped','cs-sword-raised');}
    function finalPose(stage){clearPhase(stage);if(counts[stage]!==10){phases[stage]='progress';return;}phases[stage]='done';scenes[stage].classList.add('cs-is-finished');if(stage==='hearth')scenes[stage].classList.add('cs-outside');if(stage==='store')scenes[stage].classList.add('cs-jewel-revealed','cs-face-changed');if(stage==='sword')scenes[stage].classList.add('cs-sword-gripped','cs-sword-raised');}
    function resetExit(){cancel();Object.keys(scenes).forEach(finalPose);}
    function begin(stage){cancel();clearPhase(stage);if(reduced()||doc.hidden){finalPose(stage);return 0;}const scene=scenes[stage];phases[stage]='ending';scene.classList.add('cs-is-ending');
      if(stage==='hearth')later(2800,()=>scene.classList.add('cs-outside'));
      if(stage==='store'){later(1100,()=>scene.classList.add('cs-jewel-revealed'));later(4200,()=>scene.classList.add('cs-face-changed'));}
      if(stage==='sword'){later(800,()=>scene.classList.add('cs-sword-gripped'));later(2300,()=>scene.classList.add('cs-sword-raised'));}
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
      if(stage==='hearth')logsEls.forEach((e,i)=>{e.classList.toggle('cs-added',i<next);e.classList.remove('cs-new');if(changed&&i===next-1){void e.offsetWidth;e.classList.add('cs-new');}});
      if(stage==='store')candles.forEach((e,i)=>{e.classList.toggle('cs-lit',i<next);e.classList.remove('cs-new');if(changed&&i===next-1){void e.offsetWidth;e.classList.add('cs-new');}});
      if(stage==='sword'){spinach.forEach((e,i)=>e.classList.toggle('cs-eaten',i<next));strength.forEach((e,i)=>e.classList.toggle('cs-powered',i<next));scene.classList.remove('cs-take-bite');if(changed){void scene.offsetWidth;scene.classList.add('cs-take-bite');}}
      counts[stage]=next;current=stage;
      if(next===10){if(changed)begin(stage);else finalPose(stage);}else{clearPhase(stage);phases[stage]='progress';}
    }
    const visibility=()=>{element.classList.toggle('cs-paused',Boolean(doc.hidden));if(doc.hidden)resetExit();};doc.addEventListener('visibilitychange',visibility);
    const motionChange=()=>{if(reduced())resetExit();};motion?.addEventListener?.('change',motionChange);
    visibility();
    element.querySelectorAll('img').forEach(img=>img.addEventListener('error',()=>{img.hidden=true;}));
    return {element,render,resetExit,playExit:()=>0,arrivalTime:stage=>reduced()?0:DURATION[stage]||0,
      isEndingComplete:stage=>counts[stage]===10&&phases[stage]==='done',
      dispose(){disposed=true;cancel();doc.removeEventListener?.('visibilitychange',visibility);motion?.removeEventListener?.('change',motionChange);element.remove?.();}};
  }
  window.HanziCastleSecretsStory=Object.freeze({create});
})(window);
