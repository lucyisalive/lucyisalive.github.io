(function (window) {
  'use strict';

  const ENDING_TIMES = Object.freeze({ pegasus: 11000, eagle: 15000 });
  const ASSETS = Object.freeze({
    pegasus: 'assets/story/sky-summon-pegasus-atlas-v1.webp',
    eagle: 'assets/story/sky-summon-eagle-atlas-v1.webp',
    stableProps: 'assets/story/sky-summon-stable-props-v2.webp',
    handsFeather: 'assets/story/sky-summon-hands-feather-v2.webp',
    eagleFlight: 'assets/story/sky-summon-eagle-flight-v2.webp'
  });
  const clamp = value => Math.max(0, Math.min(10, Math.floor(Number(value) || 0)));
  const FEATHERS = Array.from({length:10}, (_, i) => ({
    x: 39 + i * 2.45, y: 78 + Math.abs(i-4.5)*.38,
    tilt: -42 + i * 8, delay: i * .078
  }));
  // The early meals belong to an unknown invisible creature. A whole horse
  // silhouette would disclose the answer even at low opacity, so early hints
  // reveal only isolated hoof/wing edges, with no head or torso until meal8.
  const PEGASUS_OPACITY = Object.freeze([0,0,0,0,.10,.16,.23,.32,.60,.83,1]);
  const HOOF_HINT = 'radial-gradient(ellipse 7% 7% at 44% 79%,#000 20%,transparent 100%)';
  const WING_HINT = 'radial-gradient(ellipse 12% 9% at 82% 35%,#000 12%,transparent 100%)';
  const FULL_MOUNT = 'linear-gradient(#000,#000)';

  function imageUrl(source, doc, urls) {
    if (!/^data:image\/[^,]+;base64,/i.test(source)) return source;
    try {
      const view = doc.defaultView || window, comma = source.indexOf(',');
      const binary = view.atob(source.slice(comma + 1)), bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      const url = view.URL.createObjectURL(new view.Blob([bytes], {type:source.slice(5,comma).split(';')[0]}));
      urls.push([view.URL, url]);
      return url;
    } catch (_) { return source; }
  }

  function grassMarkup(i) {
    return `<span class="ss-grass" data-grass="${i + 1}" style="--grass-index:${i}"><i class="ss-grass-art"></i></span>`;
  }

  function featherMarkup(i) {
    const f = FEATHERS[i];
    return `<span class="ss-feather" data-feather="${i+1}" style="--feather-x:${f.x}%;--feather-y:${f.y}%;--feather-tilt:${f.tilt}deg;--feather-delay:${f.delay}s"><i class="ss-feather-art"></i></span>`;
  }

  function create({document:doc} = {}) {
    const urls = [], art = Object.fromEntries(Object.entries(ASSETS).map(([key,path]) => [key,imageUrl(path,doc,urls)]));
    const scene = doc.createElement('div');
    scene.className = 'story-sky-summons';
    scene.hidden = true;
    scene.setAttribute('aria-hidden', 'true');
    scene.style.setProperty('--ss-stable-props',`url("${art.stableProps}")`);
    scene.style.setProperty('--ss-hands-feather',`url("${art.handsFeather}")`);
    scene.style.setProperty('--ss-eagle-flight',`url("${art.eagleFlight}")`);
    scene.innerHTML = `<div class="ss-ambient"></div><div class="ss-frame">
      <div class="ss-world"><div class="ss-empty ss-paint"></div><div class="ss-mount ss-paint"></div>
        <div class="ss-disturbance"><i class="ss-air-warp"></i><i class="ss-hoof-dust ss-hoof-a"></i><i class="ss-hoof-dust ss-hoof-b"></i><i class="ss-hoof-dust ss-hoof-c"></i>
          ${Array.from({length:9},(_,i)=>`<i class="ss-straw-fleck" style="--straw-i:${i};left:${26+i*6}%;top:${78+(i%3)*3}%"></i>`).join('')}</div>
        <div class="ss-feedbucket"><i class="ss-bucket-back"></i><div class="ss-food-tray">${Array.from({length:10},(_,i)=>grassMarkup(i)).join('')}</div><i class="ss-bucket-front"></i></div>
        <div class="ss-feed-motion"><i class="ss-feeding-hand"></i><i class="ss-fed-grass ss-grass-art"></i></div>
        <div class="ss-collection"><i class="ss-hands-back"></i><div class="ss-feathers">${Array.from({length:10},(_,i)=>featherMarkup(i)).join('')}</div><i class="ss-hands-front"></i></div>
        <div class="ss-eagle-approach"><i class="ss-eagle-wing-frame"></i></div>
        <div class="ss-summon-light"><i></i><b></b></div>
        <div class="ss-flight"><div class="ss-riding ss-paint"></div><div class="ss-forward-mist ss-mist-far"></div><div class="ss-forward-mist ss-mist-near"></div></div>
        <div class="ss-feeding-spark"></div><div class="ss-edge-shade"></div>
      </div></div>`;
    doc.body.insertBefore(scene, doc.body.firstChild);
    const grasses = Array.from(scene.querySelectorAll('.ss-food-tray .ss-grass'));
    const feathers = Array.from(scene.querySelectorAll('.ss-feather'));
    const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const reduced = () => Boolean(motion?.matches);
    const now = () => window.performance?.now?.() ?? Date.now();
    const timers = new Set();
    let stage = '', count = 0, phase = 'progress', generation = 0, endingAt = 0, disposed = false;
    const artSources = {...art}, probes = new Map();
    const stageArt = {pegasus:['pegasus','stableProps'],eagle:['eagle','handsFeather','eagleFlight']};
    let artRetry = 0;
    function paintArt() {
      scene.style.setProperty('--ss-stable-props',`url("${art.stableProps}")`);
      scene.style.setProperty('--ss-hands-feather',`url("${art.handsFeather}")`);
      scene.style.setProperty('--ss-eagle-flight',`url("${art.eagleFlight}")`);
      if (art[stage]) scene.style.setProperty('--ss-art',`url("${art[stage]}")`);
    }
    function requestArt(nextStage, retry = false) {
      const keys = stageArt[nextStage];
      if (disposed || !keys) return false;
      if (retry) artRetry++;
      keys.forEach(key => {
        if (!retry && probes.has(key)) return;
        if (retry && !/^(?:blob:|data:)/i.test(artSources[key])) {
          const [source, hash] = artSources[key].split('#');
          art[key] = source + (source.includes('?') ? '&' : '?') + 'summon_retry=' + artRetry + (hash ? '#' + hash : '');
        }
        const image = doc.createElement('img'), entry = {image};
        probes.set(key, entry);
        const live = () => !disposed && probes.get(key) === entry && !entry.recovered;
        image.addEventListener('load', () => {
          if (live() && image.naturalWidth > 0) scene.classList.remove('ss-'+key+'-art-unavailable');
        });
        image.addEventListener('error', () => {
          if (live()) scene.classList.add('ss-'+key+'-art-unavailable');
        });
        // Bind before src, including cached and immediately failing resources.
        image.src = art[key];
        if (image.complete && image.naturalWidth > 0 && live()) scene.classList.remove('ss-'+key+'-art-unavailable');
      });
      paintArt();
      return true;
    }
    function retryArt(nextStage = stage) { return requestArt(nextStage, true); }
    function artRecovered(source, replacement) {
      if (disposed || !source || !replacement) return false;
      const absolute = value => {
        try { const url = new (doc.defaultView || window).URL(value, doc.baseURI); url.searchParams.delete('summon_retry'); url.searchParams.delete('__hanzi_art_retry'); return url.href; }
        catch (_) { return String(value); }
      };
      let recovered = false;
      Object.keys(art).forEach(key => {
        if (![artSources[key], art[key]].some(value => absolute(value) === absolute(source))) return;
        art[key] = replacement;
        const probe = probes.get(key);
        if (probe) probe.recovered = true;
        scene.classList.remove('ss-'+key+'-art-unavailable');
        recovered = true;
      });
      if (recovered) paintArt();
      return recovered;
    }

    function cancelTimers() {
      generation++;
      timers.forEach(timer => window.clearTimeout(timer));
      timers.clear();
    }
    function later(delay, fn) {
      const token = generation;
      const timer = window.setTimeout(() => {timers.delete(timer);if (!disposed && token===generation) fn();}, delay);
      timers.add(timer);
    }
    function setPhase(next) {
      phase = next;scene.dataset.phase = next;
      scene.classList.toggle('ss-is-flight', ['boarding','flying','arrived'].includes(next));
      scene.classList.toggle('ss-is-arrived', next==='arrived');
    }
    function paintReveal() {
      if(stage!=='pegasus'){
        scene.dataset.appearance='not-pegasus';
        scene.style.setProperty('--ss-reveal-mask',FULL_MOUNT);
        scene.style.setProperty('--ss-mount-opacity','0');return;
      }
      const opacity=PEGASUS_OPACITY[count];
      scene.dataset.appearance=count>=10?'visible':count>=8?'recognizable':count>=4?'local-hints':'invisible';
      scene.style.setProperty('--ss-reveal',String(opacity));
      scene.style.setProperty('--ss-mount-opacity',String(opacity));
      scene.style.setProperty('--ss-reveal-mask',count>=8?FULL_MOUNT:count>=6?HOOF_HINT+','+WING_HINT:HOOF_HINT);
      scene.style.setProperty('--ss-agitation',String(count<=5?1:count===6?.9:count===7?.8:count===8?.45:count===9?.2:0));
    }
    function clearTransient() {
      scene.classList.remove('ss-is-feeding','ss-is-inviting','ss-is-landing','ss-is-calling','ss-is-approaching');
      scene.dataset.feedPhase='idle';
      try { window.HanziGameFeedback?.stopEagleCry?.(); } catch (_) {}
      feathers.forEach(feather => feather.classList.remove('ss-new-feather'));
    }
    function feed() {
      scene.classList.remove('ss-is-feeding');void scene.offsetWidth;scene.classList.add('ss-is-feeding');
      scene.dataset.feedPhase='pluck';
      later(600,()=>{scene.dataset.feedPhase='offering';});
      later(1250,()=>{scene.dataset.feedPhase='muzzle-contact';});
      later(1850,()=>{scene.dataset.feedPhase='consumed';});
      later(2350,()=>{scene.classList.remove('ss-is-feeding');scene.dataset.feedPhase='idle';});
    }
    function wingbeat(index=0) {
      const order=[0,1,2,4,5,1];
      if(!['approaching','landing'].includes(phase))return;
      const frame=phase==='landing'?3:order[index%order.length];
      scene.dataset.wingFrame=String(frame);
      scene.style.setProperty('--ss-wing-x',(frame%3)*50+'%');
      scene.style.setProperty('--ss-wing-y',Math.floor(frame/3)*100+'%');
      if(phase==='approaching')later(120,()=>wingbeat(index+1));
    }
    function settle() {
      cancelTimers();clearTransient();
      scene.classList.remove('ss-is-ending');
      if(stage==='pegasus')paintReveal();
      scene.style.setProperty('--ss-mount-opacity','1');
      setPhase(count===10 ? 'arrived' : 'progress');
      scene.dataset.remaining = '0';
    }
    function resetExit() {
      cancelTimers();clearTransient();
      scene.classList.remove('ss-is-ending');
      if (count===10 && Object.hasOwn(ENDING_TIMES,stage)) settle();
      else setPhase('progress');
    }
    function playEnding() {
      cancelTimers();clearTransient();
      endingAt = now();
      scene.classList.add('ss-is-ending');
      scene.style.setProperty('--ss-mount-opacity',stage==='pegasus'?'1':'0');
      if (stage==='pegasus') {
        setPhase('revealed');feed();
        later(2700,()=>{setPhase('inviting');scene.classList.add('ss-is-inviting');});
        later(5300,()=>{setPhase('boarding');scene.classList.remove('ss-is-inviting');});
        later(8100,()=>setPhase('flying'));
      } else {
        setPhase('calling');scene.classList.add('ss-is-calling');
        later(1200,()=>{setPhase('approaching');scene.classList.add('ss-is-approaching');wingbeat();});
        later(3500,()=>{try{window.HanziGameFeedback?.eagleCry?.();}catch(_){}});
        later(6900,()=>{setPhase('landing');scene.classList.add('ss-is-landing');wingbeat();});
        later(7800,()=>{scene.style.setProperty('--ss-mount-opacity','1');scene.classList.remove('ss-is-approaching');});
        later(8900,()=>{setPhase('inviting');scene.classList.remove('ss-is-landing');scene.classList.add('ss-is-inviting');});
        later(10500,()=>{setPhase('boarding');scene.classList.remove('ss-is-inviting','ss-is-calling');});
        later(12700,()=>setPhase('flying'));
      }
      later(ENDING_TIMES[stage],settle);
    }
    function render(nextStage,nextCount,animate=false) {
      if (disposed) return;
      const own = Object.hasOwn(ENDING_TIMES,nextStage), switched = stage!==nextStage;
      scene.hidden = !own;
      if (!own) {cancelTimers();clearTransient();scene.classList.remove('ss-is-ending');stage=nextStage;setPhase('progress');return;}
      const next = clamp(nextCount), changed = !switched && next>count;
      if (switched || next!==count) {cancelTimers();clearTransient();}
      const previous = count;
      count=next;stage=nextStage;
      requestArt(stage, switched && stageArt[stage].some(key => scene.classList.contains('ss-'+key+'-art-unavailable')));
      if(switched&&stage==='eagle')try{window.HanziGameFeedback?.prepareEagleCry?.();}catch(_){}
      scene.dataset.stage=stage;scene.dataset.count=String(count);
      scene.dataset.fed=String(stage==='pegasus'?count:0);
      scene.dataset.feathers=String(stage==='eagle'?count:0);
      scene.style.setProperty('--ss-art',`url("${art[stage]}")`);
      paintReveal();
      grasses.forEach((grass,i)=>grass.classList.toggle('ss-is-eaten',i<count));
      feathers.forEach((feather,i)=>feather.classList.toggle('ss-is-collected',i<count));
      scene.classList.toggle('ss-is-complete',count===10);
      scene.classList.toggle('ss-is-still',reduced()||Boolean(doc.hidden));
      if (count<10) {
        setPhase('progress');scene.classList.remove('ss-is-ending');
        if (changed && animate && !reduced() && !doc.hidden) {
          if(stage==='pegasus') feed();
          else {feathers[count-1]?.classList.add('ss-new-feather');later(1250,()=>feathers.forEach(f=>f.classList.remove('ss-new-feather')));}
        }
      } else if (changed && previous===9 && animate && !reduced() && !doc.hidden) playEnding();
      else if (switched || previous!==count || !animate || reduced() || doc.hidden) settle();
    }
    function playExit(nextStage=stage) {
      if(nextStage!==stage || count!==10 || phase==='arrived') return 0;
      return Math.max(0,Math.ceil(ENDING_TIMES[stage]-(now()-endingAt)));
    }
    function isEndingComplete(nextStage=stage) {return nextStage===stage && count===10 && phase==='arrived';}
    function visibilityChanged() {
      scene.classList.toggle('ss-is-still',Boolean(doc.hidden)||reduced());
      if(doc.hidden) {if(count===10)settle();else{cancelTimers();clearTransient();}}
    }
    function motionChanged() {if(reduced()){if(count===10)settle();else{cancelTimers();clearTransient();}}scene.classList.toggle('ss-is-still',reduced()||Boolean(doc.hidden));}
    doc.addEventListener('visibilitychange',visibilityChanged);
    if(typeof motion?.addEventListener==='function')motion.addEventListener('change',motionChanged);
    else motion?.addListener?.(motionChanged);
    function dispose() {
      disposed=true;cancelTimers();doc.removeEventListener?.('visibilitychange',visibilityChanged);
      try{window.HanziGameFeedback?.stopEagleCry?.();}catch(_){}
      motion?.removeEventListener?.('change',motionChanged);motion?.removeListener?.(motionChanged);
      probes.clear();
      urls.forEach(([owner,url])=>{try{owner.revokeObjectURL(url);}catch(_){}});
      scene.remove?.();
    }
    return {element:scene,render,resetExit,playExit,isEndingComplete,dispose,retryArt,artRecovered,
      endingTime:(nextStage=stage)=>ENDING_TIMES[nextStage]||0};
  }
  window.HanziSkySummonsStory=Object.freeze({create,ENDING_TIMES});
})(window);
