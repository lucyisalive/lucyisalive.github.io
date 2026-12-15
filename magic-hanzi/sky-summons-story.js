(function (window) {
  'use strict';

  const ENDING_TIMES = Object.freeze({ pegasus: 10000, eagle: 11000 });
  const ASSETS = Object.freeze({
    pegasus: 'assets/story/sky-summon-pegasus-atlas-v1.webp',
    eagle: 'assets/story/sky-summon-eagle-atlas-v1.webp'
  });
  const clamp = value => Math.max(0, Math.min(10, Math.floor(Number(value) || 0)));
  const FEATHERS = Array.from({length:10}, (_, i) => ({
    x: 24 + (i % 5) * 12.5, y: 75 + Math.floor(i / 5) * 8,
    tilt: -34 + (i % 5) * 17, delay: i * .078
  }));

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
    return `<span class="ss-grass" data-grass="${i + 1}" style="--grass-index:${i}"><svg viewBox="0 0 48 100" aria-hidden="true"><path d="M22 96C18 61 14 24 4 4C28 18 31 45 25 80C34 52 31 25 41 12C49 47 35 63 25 88" fill="#497d43"/><path d="M24 97C24 69 22 37 15 14M24 89C28 61 35 34 40 17" fill="none" stroke="#a5c475" stroke-width="1.6"/></svg></span>`;
  }

  function featherMarkup(i) {
    const f = FEATHERS[i];
    return `<span class="ss-feather" data-feather="${i+1}" style="--feather-x:${f.x}%;--feather-y:${f.y}%;--feather-tilt:${f.tilt}deg;--feather-delay:${f.delay}s"><svg viewBox="0 0 60 150" aria-hidden="true"><path d="M28 135C4 113 5 81 18 49C27 27 44 9 54 3C60 37 54 71 43 97C38 111 32 124 28 135Z" fill="#c5a669" stroke="#f0d599" stroke-width="1.7"/><path d="M23 148C27 115 36 75 51 14M29 117L12 97M33 101L13 77M38 81L20 58M43 58L28 36M33 105L48 92M39 80L54 68M44 56L57 44" fill="none" stroke="#fff0be" stroke-width="1.4" stroke-linecap="round"/></svg></span>`;
  }

  function create({document:doc} = {}) {
    const urls = [], art = Object.fromEntries(Object.entries(ASSETS).map(([key,path]) => [key,imageUrl(path,doc,urls)]));
    const scene = doc.createElement('div');
    scene.className = 'story-sky-summons';
    scene.hidden = true;
    scene.setAttribute('aria-hidden', 'true');
    scene.innerHTML = `<div class="ss-ambient"></div><div class="ss-frame">
      <div class="ss-world"><div class="ss-empty ss-paint"></div><div class="ss-mount ss-paint"></div>
        <div class="ss-disturbance"><i class="ss-air-warp"></i><i class="ss-hoof-dust ss-hoof-a"></i><i class="ss-hoof-dust ss-hoof-b"></i><i class="ss-hoof-dust ss-hoof-c"></i>
          <span class="ss-moving-pail"><svg viewBox="0 0 72 70"><path d="M10 22L18 62Q37 69 54 60L62 21Z" fill="#735333" stroke="#c0a16b" stroke-width="2"/><ellipse cx="36" cy="21" rx="27" ry="9" fill="#2d261d" stroke="#ab9067" stroke-width="3"/><path d="M20 28L23 60M33 30L34 64M47 28L46 62" stroke="#392f26" stroke-width="2"/><path d="M11 35Q-1 -8 36 1Q73 -2 63 36" fill="none" stroke="#9e8b67" stroke-width="3"/></svg></span>
          ${Array.from({length:9},(_,i)=>`<i class="ss-straw-fleck" style="--straw-i:${i};left:${26+i*6}%;top:${78+(i%3)*3}%"></i>`).join('')}</div>
        <div class="ss-food-tray">${Array.from({length:10},(_,i)=>grassMarkup(i)).join('')}</div>
        <div class="ss-feed-motion">${grassMarkup(10)}</div>
        <div class="ss-feathers">${Array.from({length:10},(_,i)=>featherMarkup(i)).join('')}</div>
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
    function clearTransient() {
      scene.classList.remove('ss-is-feeding','ss-is-inviting','ss-is-landing','ss-is-calling');
      feathers.forEach(feather => feather.classList.remove('ss-new-feather'));
    }
    function settle() {
      cancelTimers();clearTransient();
      scene.classList.remove('ss-is-ending');
      scene.style.setProperty('--ss-reveal', stage==='pegasus'?'1':'0');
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
        setPhase('revealed');scene.classList.add('ss-is-feeding');
        later(1250,()=>scene.classList.remove('ss-is-feeding'));
        later(1600,()=>{setPhase('inviting');scene.classList.add('ss-is-inviting');});
        later(4500,()=>{setPhase('boarding');scene.classList.remove('ss-is-inviting');});
        later(7000,()=>setPhase('flying'));
      } else {
        setPhase('calling');scene.classList.add('ss-is-calling');
        later(2000,()=>{setPhase('landing');scene.classList.add('ss-is-landing');scene.style.setProperty('--ss-mount-opacity','1');});
        later(4300,()=>{setPhase('inviting');scene.classList.remove('ss-is-landing');scene.classList.add('ss-is-inviting');});
        later(6500,()=>{setPhase('boarding');scene.classList.remove('ss-is-inviting','ss-is-calling');});
        later(8500,()=>setPhase('flying'));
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
      scene.dataset.stage=stage;scene.dataset.count=String(count);
      scene.dataset.fed=String(stage==='pegasus'?count:0);
      scene.dataset.feathers=String(stage==='eagle'?count:0);
      scene.style.setProperty('--ss-art',`url("${art[stage]}")`);
      scene.style.setProperty('--ss-reveal',String(count/10));
      scene.style.setProperty('--ss-mount-opacity',stage==='pegasus'?String(count/10):'0');
      scene.style.setProperty('--ss-agitation',String(1-count/10));
      grasses.forEach((grass,i)=>grass.classList.toggle('ss-is-eaten',i<count));
      feathers.forEach((feather,i)=>feather.classList.toggle('ss-is-collected',i<count));
      scene.classList.toggle('ss-is-complete',count===10);
      scene.classList.toggle('ss-is-still',reduced()||Boolean(doc.hidden));
      if (count<10) {
        setPhase('progress');scene.classList.remove('ss-is-ending');
        if (changed && animate && !reduced() && !doc.hidden) {
          if(stage==='pegasus') {scene.classList.add('ss-is-feeding');later(1250,()=>scene.classList.remove('ss-is-feeding'));}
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
    const probes = Object.entries(art).map(([key,source])=>{
      const image=doc.createElement('img');image.src=source;
      image.addEventListener('error',()=>scene.classList.add('ss-'+key+'-art-unavailable'));
      return image;
    });
    function dispose() {
      disposed=true;cancelTimers();doc.removeEventListener?.('visibilitychange',visibilityChanged);
      motion?.removeEventListener?.('change',motionChanged);motion?.removeListener?.(motionChanged);
      probes.forEach(image=>{image.src='';});
      urls.forEach(([owner,url])=>{try{owner.revokeObjectURL(url);}catch(_){}});
      scene.remove?.();
    }
    return {element:scene,render,resetExit,playExit,isEndingComplete,dispose,
      endingTime:(nextStage=stage)=>ENDING_TIMES[nextStage]||0};
  }
  window.HanziSkySummonsStory=Object.freeze({create,ENDING_TIMES});
})(window);
