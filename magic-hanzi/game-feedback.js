/* 汉字魔法门：独立声音和星光反馈。音频随游戏打包，无判分或学习进度逻辑。
   Load game-feedback.css and this script, then use window.HanziGameFeedback.
   Web Audio starts only after a user gesture; unavailable or muted audio is optional. */
(function (window, document) {
  'use strict';
  if (window.HanziGameFeedback) return;

  const CELEBRATION_MS = 2400;
  const RESULT_SOUND_WAIT_MS = 500;
  const particles = new Set();
  const timers = new Set();
  const voices = new Set();
  const clockbirdVoices = new Set();
  const fairyVoices = new Set();
  const FAIRY_VOICE_ASSET = 'assets/story/fairy-found-v1.wav';
  let fairyBytesPromise = null;
  let fairyBuffer = null;
  let fairyBufferContext = null;
  let fairyDecodePromise = null;
  let fairyDecodeContext = null;
  let fairyEpoch = 0;
  const eagleVoices = new Set();
  const EAGLE_VOICE_ASSET = 'assets/story/sky-summon-eagle-cry-v2.wav';
  let eagleBytesPromise = null;
  let eagleBuffer = null;
  let eagleBufferContext = null;
  let eagleDecodePromise = null;
  let eagleDecodeContext = null;
  let eagleEpoch = 0;
  const mermaidVoices = new Set();
  const MERMAID_ARRIVAL_ASSET = 'assets/story/mermaid-arrival-v2.wav';
  const MERMAID_ARRIVAL_MS = 6500;
  let mermaidBytesPromise = null;
  let mermaidBuffer = null;
  let mermaidBufferContext = null;
  let mermaidDecodePromise = null;
  let mermaidDecodeContext = null;
  let mermaidEpoch = 0;
  // Cottage foley is finite and shares the existing grading audio context.
  const HOUSEHOLD_AUDIO = Object.freeze({
    'cat-hungry': Object.freeze({asset:'assets/shop/cottage-cat-hungry-v2.wav',seconds:1.8,gain:1}),
    'cat-eat': Object.freeze({asset:'assets/shop/cottage-cat-eat-v2.wav',seconds:2.05,gain:.9}),
    'cat-content': Object.freeze({asset:'assets/shop/cottage-cat-content-v2.wav',seconds:1.35,gain:1.1}),
    sweep: Object.freeze({asset:'assets/shop/cottage-sweep-v2.wav',seconds:2.6,gain:.85}),
    'sprites-mischief': Object.freeze({asset:'assets/shop/cottage-sprites-mischief-v2.wav',seconds:2.6,gain:.8}),
    'wood-grumble': Object.freeze({asset:'assets/shop/cottage-wood-grumble-v2.wav',seconds:2.8,gain:.9}),
    'perfume-spray': Object.freeze({asset:'assets/shop/cottage-perfume-spray-v2.wav',seconds:2.5,gain:.8}),
    'ward-hit': Object.freeze({asset:'assets/shop/cottage-ward-hit-v2.wav',seconds:1.8,gain:.95})
  });
  const householdClips = new Map(), householdVoices = new Set(), householdKeys = new Set();
  let householdEpoch = 0;
  let context = null;
  let master = null;
  let resuming = null;
  let waitingSound = null;
  let muted = false;
  let layer = null;
  let stage = null;
  let banner = null;
  let bannerText = null;
  let bannerChar = null;
  let announcer = null;
  let celebrationTimer = null;
  let hideTimer = null;

  // Short, event-driven foley. No music loop and no second audio context.
  const storyVoices = new Set();
  const storyTimers = new Set();
  const STORY_AUDIO = Object.freeze({
    herbs: ['bubble', 'portal', 950], stars: ['star', 'wings', 1100],
    giant: ['soup', 'giant', 900], bridge: ['plank', 'bridge', 700],
    train: ['inflate', 'steam', 650], tomb: ['petrify', 'gate', 1200],
    sea: ['note', 'mermaid', 400], dunes: ['sand', 'dragon', 900],
    library: ['book', 'spellbook', 1300], ice: ['ice', 'thaw', 1800],
    armor: ['chain', 'kneel', 1800], beans: ['vine', 'whistle', 7200],
    rose: ['bloom', 'awaken', 2000], bagua: ['seal', 'unlock', 600],
    goose: ['waddle', 'delight', 2200], clockbird: ['gear', 'spring', 500],
    elves: ['cloth', 'tiptoe', 2700], zoo: ['key', 'lights', 1700],
    butterfly: ['foliage', 'fairy', 1200], laser: ['laser', 'alarm', 3800],
    arrows: ['parry', 'unfold', 2000], map: ['map', 'ocean', 2300],
    pirate: ['bone', 'sail', 4300], seed: ['doll', 'cosmos', 500],
    transfigure: ['rune', 'transform', 650], sprites: ['capture', 'release', 5200],
    letter: ['inkdrop', 'signature', 1800], hearth: ['fuel', 'walking', 2400],
    store: ['candle', 'jewel', 1300], pegasus: ['feed', 'horsewing', 900],
    sword: ['spinach', 'extract', 1500], eagle: ['feather', 'summon', 900]
  });

  function stopStoryAudio() {
    storyTimers.forEach(cancelTimer); storyTimers.clear();
    stopMermaidArrival();
    stopHouseholdAudio();
    storyVoices.forEach(function (voice) {
      try {
        const now = context ? context.currentTime : 0;
        voice.gain.gain.cancelScheduledValues(now);
        voice.gain.gain.setValueAtTime(voice.gain.gain.value, now);
        voice.gain.gain.linearRampToValueAtTime(0.0001, now + 0.012);
        voice.oscillator.stop(now + 0.015);
        voice.aux?.forEach(node=>node.stop(now+0.015));
      } catch (_) {}
      voices.delete(voice);
    });
    storyVoices.clear();
  }

  function storyLater(fn, ms) {
    const handle = later(function () { storyTimers.delete(handle); fn(); }, ms);
    storyTimers.add(handle);
  }

  function storyTone(f, at, duration, volume, type, end) {
    const voice = tone(f, at, duration, volume * 1.6, type || 'sine', end);
    if (voice) {
      storyVoices.add(voice);
      const original = voice.oscillator.onended;
      voice.oscillator.onended = function () { storyVoices.delete(voice); original?.(); };
    }
  }

  function storyNoise(at, duration, volume, frequency, bandwidth) {
    if (!context || !master) return;
    try {
      const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * duration), context.sampleRate);
      const samples = buffer.getChannelData(0);
      // A smooth envelope and a bandpass make rustles, air, stone and wood distinct.
      let seed = 0x6152;
      for (let i = 0; i < samples.length; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
        samples[i] = ((seed >>> 0) / 2147483648 - 1);
      }
      const source = context.createBufferSource(), filter = context.createBiquadFilter(), gain = context.createGain();
      source.buffer = buffer; filter.type = 'bandpass'; filter.frequency.value = frequency;
      filter.Q.value = bandwidth || 0.6;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.linearRampToValueAtTime(volume * 1.6, at + Math.min(0.03, duration * 0.18));
      gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
      source.connect(filter); filter.connect(gain); gain.connect(master);
      const voice = {oscillator: source, gain: gain}; voices.add(voice); storyVoices.add(voice);
      source.onended = function () { voices.delete(voice); storyVoices.delete(voice); source.disconnect(); filter.disconnect(); gain.disconnect(); };
      source.start(at); source.stop(at + duration + 0.012);
    } catch (_) { /* Missing optional noise nodes never disable grading audio. */ }
  }

  function playStoryCue(kind, index) {
    if (kind === 'mermaid') return playMermaidArrival();
    const base = startSound(true); if (base == null) return 0;
    const p = Math.max(1, Math.min(10, Number(index) || 1));
    // Leave room for the existing correct chime. All scheduled sources end within 3s.
    const s = base + 0.22;
    const t = (f,o,d,v=0.14,type='sine',end) => storyTone(f,s+o,d,v,type,end);
    const n = (o,d,v,f,q) => storyNoise(s+o,d,v,f,q);
    const glint = (f=880) => {t(f,0,.32,.14);t(f*1.5,.10,.42,.09);t(f*2,.20,.55,.055);};
    const knock = (f=160) => {n(0,.10,.32,650);t(f,0,.17,.18,'triangle',f*.65);};
    const air = () => {n(0,.55,.20,1000);n(.28,.52,.12,1800);};
    switch(kind) {
      case 'bubble': case 'soup': case 'inkdrop':
        t(kind==='soup'?180:560,0,.13,.22,'sine',kind==='soup'?430:1250);n(.10,.16,.09,2300);break;
      case 'star': case 'note': case 'rune': case 'seal':
        glint((kind==='note'?[523,587,659,698,784,880,988,1046,1175,1318][p-1]:kind==='rune'?392:kind==='seal'?330:784)*Math.pow(2,(p%3)/12));break;
      case 'plank': case 'book': case 'bone': case 'doll': case 'gear':
        knock({plank:145,book:105,bone:540,doll:230,gear:900}[kind]);n(.14,.18,.10,kind==='book'?1400:3200);break;
      case 'inflate': t(160,0,.3,.10,'sine',240);n(.02,.52,.19,2800);break;
      case 'petrify': t(94,0,.48,.12,'triangle',56);n(.06,.40,.24,720);n(.27,.13,.15,2400);break;
      case 'sand': n(0,.46,.30,900);t(90,.03,.11,.12,'triangle',60);break;
      case 'ice': n(0,.12,.18,4400,2);t(2100,0,.4,.12,'sine',1050);t(3010,.06,.3,.045);break;
      case 'chain': case 'key':
        t(1200,0,.14,.13,'triangle');t(1917,.04,.24,.07);t(2609,.07,.21,.035);knock(kind==='chain'?140:240);break;
      case 'vine': case 'foliage': case 'cloth': case 'bloom':
        n(0,.45,.22,kind==='cloth'?2500:1300);t(kind==='bloom'?660:210,.1,.32,.055,'sine',kind==='bloom'?990:420);break;
      case 'waddle': t(210,0,.13,.14,'triangle',130);t(260,.16,.12,.11,'triangle',160);break;
      case 'laser': t(1700,0,.23,.09,'sine',310);n(.03,.30,.16,3200);break;
      case 'parry': air();t(1400,.13,.25,.16,'triangle');t(2900,.14,.32,.05);n(.16,.10,.18,4200);break;
      case 'map': n(0,.50,.20,1600);glint(550+p*22);break;
      case 'capture':
        t(900,0,.14,.09,'triangle');n(.65,.30,.16,1800);n(1.12,.25,.10,2400);
        t(280,2.14,.14,.13,'triangle',180);t(1150,2.18,.16,.07);break;
      case 'fuel': knock(125);n(.15,.55,.22,1700);n(.26,.13,.12,3500);break;
      case 'candle': n(0,.13,.18,2800);t(380,.08,.24,.07,'sine',710);break;
      case 'feed': n(0,.26,.22,1500);n(.22,.12,.17,2300);n(.38,.13,.13,1700);t(140,.08,.15,.045);break;
      case 'spinach': n(0,.14,.20,1900);n(.17,.12,.14,2600);t(220,.12,.22,.06,'sine',330);break;
      case 'feather': air();glint(1100);break;
      case 'portal': case 'spellbook': case 'transform': case 'cosmos':
        n(0,1.5,.20,900);t(110,0,1.1,.09,'sine',440);
        [440,660,880,1320].forEach((f,i)=>t(f,.18+i*.16,.78,.07));break;
      case 'wings': case 'horsewing': case 'summon': case 'release':
        [0,.34,.72,1.15].forEach((o,i)=>n(o,.34,.22-i*.025,650+i*250));
        if(kind==='horsewing')t(160,0,.6,.07,'sine',280);else glint(kind==='summon'?330:990);break;
      case 'giant': case 'dragon': case 'gate': case 'walking':
        [0,.50,1.02,1.60].forEach((o,i)=>{t(65-i*3,o,.30,.15,'triangle',40);n(o,.27,.24,350);});
        if(kind==='dragon')n(.5,1.25,.21,700);break;
      case 'bridge': n(0,.7,.16,500);knock(110);air();break;
      case 'steam': case 'sail': case 'ocean':
        n(0,1.8,.28,kind==='ocean'?650:1400);n(.4,1.8,.16,2600);
        if(kind==='steam')t(490,.15,.6,.09,'sine',540);if(kind==='sail')knock(130);break;
      case 'thaw': case 'awaken': case 'jewel': case 'signature': case 'fairy':
        [523,784,1046,1568].forEach((f,i)=>{t(f,.15*i,.60,.08);t(f*2.005,.15*i,.28,.018);});
        n(0,.6,.08,2200);break;
      case 'kneel': knock(90);t(520,.18,.55,.09,'triangle');t(1031,.2,.65,.045);break;
      case 'whistle': n(0,.9,.14,1800);t(660,.08,.75,.08,'sine',700);t(880,.08,.72,.035,'sine',930);break;
      case 'unlock': case 'spring': t(820,0,.16,.10,'triangle');t(1640,.06,.35,.06);n(.08,.18,.11,2600);break;
      case 'delight': [392,523,659,784].forEach((f,i)=>t(f,i*.18,.15,.11,'triangle',f*1.16));break;
      case 'tiptoe': [0,.25,.48,.70,1,1.25].forEach(o=>{n(o,.08,.15,800);t(230,o,.1,.055,'triangle');});break;
      case 'lights': [0,.25,.55,.85,1.15].forEach((o,i)=>{n(o,.1,.11,3000);t(650+i*140,o,.3,.07);});break;
      case 'alarm': t(160,0,.8,.09,'triangle',80);[0,.35,.7].forEach(o=>t(880,o,.12,.075));n(.12,1.1,.14,550);break;
      case 'unfold': n(0,.75,.25,1600);n(.32,.52,.12,2400);break;
      case 'extract': n(0,.65,.20,1300);t(360,0,.65,.12,'triangle',1250);n(.48,.18,.22,3500);t(1350,.6,.80,.10);t(2707,.61,.55,.025);break;
      default: return 0;
    }
    return 3000;
  }

  function createStoryAudio() {
    let stage = '', count = 0, ended = false;
    const interactive = new Set(['butterfly','seed']);
    function reset() { stopStoryAudio(); stage = ''; count = 0; ended = false; }
    function render(next, value, animate) {
      const spec = STORY_AUDIO[next]; if (!spec) { reset(); return; }
      const n = Math.max(0,Math.min(10,Math.floor(Number(value)||0)));
      const changed = stage !== next || n < count;
      if (changed) { reset(); stage = next; }
      // Preload the finite arrival cue while the child collects the notes.
      // This never unlocks audio or delays the scene, question or saved progress.
      if (next === 'sea') void prepareMermaidArrival();
      const increased = n > count; count = n;
      // Restoring a completed page never plays its old reward or ending again.
      if (!animate || !increased) return;
      const contactDelay={letter:1100,hearth:550,pegasus:850};
      if(contactDelay[next])storyLater(function(){playStoryCue(spec[0],n);},contactDelay[next]);
      else playStoryCue(spec[0],n);
      if(n===10&&!interactive.has(next)) {
        ended = true;
        storyLater(function () { playStoryCue(spec[1],n); },spec[2]);
      }
    }
    function exit() {
      const spec=STORY_AUDIO[stage];if(!spec||count!==10)return;
      // Leaving can happen before the 400ms arrival callback or its decode.
      // Cancel both before travel, without silencing grading/victory chimes.
      if (stage === 'sea') stopStoryAudio();
      if(interactive.has(stage)&&!ended){ended=true;playStoryCue(spec[1],10);}
      else if(['herbs','stars','giant','bridge','train','tomb','sea','dunes','library','ice'].includes(stage))playStoryCue('portal',10);
    }
    return Object.freeze({render:render,exit:exit,reset:reset});
  }


  function later(callback, delay) {
    const handle = window.setTimeout(function () {
      timers.delete(handle);
      callback();
    }, delay);
    timers.add(handle);
    return handle;
  }

  function cancelTimer(handle) {
    if (handle == null) return;
    window.clearTimeout(handle);
    timers.delete(handle);
  }

  function prefersReducedMotion() {
    try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
    catch (error) { return false; }
  }

  function ensureLayer() {
    if (layer && layer.isConnected) return true;
    if (!document.body) return false;
    layer = document.createElement('div');
    layer.id = 'hanzi-game-feedback';
    layer.className = 'hg-feedback';
    // These remain safe even if the optional visual stylesheet cannot be loaded.
    layer.style.pointerEvents = 'none';
    layer.style.position = 'fixed';
    layer.style.inset = '0';
    layer.style.zIndex = '9';
    stage = document.createElement('div');
    stage.className = 'hg-feedback-stage';
    stage.setAttribute('aria-hidden', 'true');
    banner = document.createElement('div');
    banner.className = 'hg-feedback-banner';
    banner.setAttribute('aria-hidden', 'true');
    banner.hidden = true;
    bannerChar = document.createElement('span');
    bannerChar.className = 'hg-feedback-character';
    bannerText = document.createElement('span');
    bannerText.className = 'hg-feedback-message';
    banner.appendChild(bannerChar);
    banner.appendChild(bannerText);
    announcer = document.createElement('span');
    announcer.className = 'hg-feedback-announcer';
    announcer.setAttribute('role', 'status');
    announcer.setAttribute('aria-live', 'polite');
    announcer.setAttribute('aria-atomic', 'true');
    layer.appendChild(stage);
    layer.appendChild(banner);
    layer.appendChild(announcer);
    document.body.appendChild(layer);
    return true;
  }

  function ensureAudio() {
    try {
      if (!context || context.state === 'closed') {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) return null;
        context = new AudioContext();
        master = context.createGain();
        master.gain.value = 0.2;
        master.connect(context.destination);
      }
      return context;
    } catch (error) {
      context = null;
      master = null;
      return null;
    }
  }

  function primeAudio(audio) {
    try {
      // A one-frame silent source primes older iPad Safari implementations. It is
      // started synchronously inside the gesture, never after an awaited operation.
      const silent = audio.createBufferSource();
      silent.buffer = audio.createBuffer(1, 1, audio.sampleRate);
      silent.connect(master);
      silent.onended = function () { try { silent.disconnect(); } catch (error) {} };
      silent.start(0);
    } catch (error) { /* A priming failure must not skip resume(). */ }
  }

  function audioClock() {
    return window.performance?.now?.() ?? Date.now();
  }

  function clearWaitingSound() {
    if (!waitingSound) return;
    cancelTimer(waitingSound.timer);
    waitingSound = null;
  }

  function playWaitingSound(audio) {
    if (waitingSound?.audio !== audio) return;
    const pending = waitingSound;
    clearWaitingSound();
    if (muted || document.hidden || audioClock() >= pending.deadline) return;
    pending.patterns.forEach(function (pattern) { pattern(); });
  }

  function playResultSound(pattern, followsCorrect) {
    if (muted || document.hidden || !context) return;
    if (!followsCorrect) clearWaitingSound();
    if (context.state === 'running') {
      if (followsCorrect) playWaitingSound(context);
      pattern();
      return;
    }
    // Avoid a late chime if no trusted gesture has started resuming this context.
    if (resuming?.audio !== context || !resuming.pending) return;
    if (!waitingSound) {
      waitingSound = {audio: context, deadline: audioClock() + RESULT_SOUND_WAIT_MS, patterns: [],
        timer: later(clearWaitingSound, RESULT_SOUND_WAIT_MS)};
    }
    waitingSound.patterns.push(pattern);
  }

  function unlock() {
    if (muted || document.hidden) return Promise.resolve(false);
    const audio = ensureAudio();
    if (!audio) return Promise.resolve(false);
    if (audio.state !== 'running') primeAudio(audio);
    if (audio.state === 'running') {
      playWaitingSound(audio);
      return Promise.resolve(true);
    }
    try {
      const attempt = resuming?.audio === audio ? resuming : {audio: audio, pending: 0};
      const resumed = audio.resume();
      resuming = attempt;
      attempt.pending++;
      function onResumeSettled() {
        attempt.pending--;
        const ready = audio === context && audio.state === 'running';
        if (ready) playWaitingSound(audio);
        if (resuming === attempt && !attempt.pending) {
          resuming = null;
          if (!ready) clearWaitingSound();
        }
        return ready;
      }
      return Promise.resolve(resumed).then(onResumeSettled, onResumeSettled);
    } catch (error) { return Promise.resolve(false); }
  }

  function stopSounds() {
    stopStoryAudio();
    voices.forEach(function (voice) {
      try {
        const now = context ? context.currentTime : 0;
        voice.gain.gain.cancelScheduledValues(now);
        voice.gain.gain.setValueAtTime(voice.gain.gain.value, now);
        voice.gain.gain.linearRampToValueAtTime(0, now + 0.012);
        voice.oscillator.stop(now + 0.015);
      } catch (error) {}
    });
    voices.clear();
    clockbirdVoices.clear();
    fairyVoices.clear();
    fairyEpoch++;
    eagleVoices.clear();
    eagleEpoch++;
  }

  function startSound(preserveExisting) {
    if (muted || document.hidden || !context || context.state !== 'running') return null;
    if (!preserveExisting) stopSounds();
    return context.currentTime + 0.008;
  }

  function tone(frequency, start, duration, volume, type, endFrequency) {
    if (!context || !master) return;
    let oscillator = null;
    let gain = null;
    try {
      oscillator = context.createOscillator();
      gain = context.createGain();
      oscillator.type = type || 'sine';
      oscillator.frequency.setValueAtTime(frequency, start);
      if (endFrequency) oscillator.frequency.exponentialRampToValueAtTime(endFrequency, start + duration * 0.75);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(volume, start + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      oscillator.connect(gain);
      gain.connect(master);
      const voice = {oscillator: oscillator, gain: gain};
      voices.add(voice);
      oscillator.onended = function () {
        voices.delete(voice);
        clockbirdVoices.delete(voice);
        try { oscillator.disconnect(); gain.disconnect(); } catch (error) {}
      };
      oscillator.start(start);
      oscillator.stop(start + duration + 0.012);
      return voice;
    } catch (error) {
      try { if (oscillator) oscillator.disconnect(); if (gain) gain.disconnect(); } catch (ignored) {}
    }
  }

  function bell(frequency, start, duration, volume) {
    tone(frequency, start, duration, volume, 'sine');
    tone(frequency * 2.01, start, duration * 0.58, volume * 0.15, 'sine');
  }

  function correctSound() {
    const start = startSound();
    if (start == null) return;
    bell(1046.50, start, 0.16, 0.38);
    bell(1567.98, start + 0.065, 0.18, 0.32);
    bell(2093.00, start + 0.135, 0.21, 0.30);
  }

  function wrongSound() {
    const start = startSound();
    if (start == null) return;
    // Two soft wooden catches: a door that has not opened, without a harsh buzzer.
    tone(196.00, start, 0.11, 0.38, 'triangle', 123.47);
    tone(130.81, start + 0.095, 0.18, 0.28, 'triangle', 98.00);
    tone(73.42, start + 0.1, 0.15, 0.15, 'sine');
  }

  function victorySound() {
    const base = startSound(true);
    if (base == null) return;
    // markPassed follows playCorrect: retain its small chime and answer it with
    // the victory phrase, rather than cutting it off or playing both at once.
    const start = base + 0.32;
    const notes = [
      [1046.50, 0.00, 0.18], [1318.51, 0.12, 0.18],
      [1567.98, 0.24, 0.21], [2093.00, 0.42, 0.24],
      [2637.02, 0.60, 0.22], [2093.00, 0.78, 0.32]
    ];
    notes.forEach(function (note) { bell(note[0], start + note[1], note[2], 0.28); });
    tone(523.25, start + 0.42, 0.62, 0.09, 'sine');
    tone(783.99, start + 0.42, 0.62, 0.06, 'sine');
  }

  function stoneDoorSound() {
    // A brief low rumble uses the already-unlocked effects context. Preserve the
    // correct/victory chime from the tenth pass while the stone door opens.
    const start = startSound(true);
    if (start == null) return;
    tone(64, start, 0.96, 0.105, 'triangle', 45);
    tone(96, start + 0.035, 0.78, 0.04, 'sine', 55);
    tone(52, start + 0.16, 0.86, 0.075, 'sine', 38);
  }

  function playStoneDoor() {
    if (muted || document.hidden || !context || context.state !== 'running') return 0;
    stoneDoorSound();
    return 1050;
  }

  function stopClockbirdChorus() {
    // A scene may leave while its scheduled calls are still pending. Cancel
    // only these voices so travel does not silence grading or victory chimes.
    clockbirdVoices.forEach(function (voice) {
      try {
        const now = context ? context.currentTime : 0;
        voice.gain.gain.cancelScheduledValues(now);
        voice.gain.gain.setValueAtTime(voice.gain.gain.value, now);
        voice.gain.gain.linearRampToValueAtTime(0, now + 0.012);
        voice.oscillator.stop(now + 0.015);
      } catch (_) {}
      voices.delete(voice);
    });
    clockbirdVoices.clear();
  }

  function playClockbirdChorus() {
    // Decorative call-and-response only; share the unlocked effects context and
    // retain the tenth-pass chimes. Never unlock or queue audio from a timer.
    const start = startSound(true);
    if (start == null) return 0;
    stopClockbirdChorus();
    const calls = [
      [0.00, 1568, 2350], [0.19, 2093, 1760], [0.43, 1760, 2637],
      [1.12, 1865, 2794], [1.39, 2349, 1976], [1.71, 2093, 3136],
      [2.16, 1397, 2093], [2.36, 1760, 2637], [2.73, 2349, 1865],
      [3.08, 1976, 2960], [3.34, 2637, 2093], [3.72, 1760, 2349],
      [4.15, 2093, 3136], [4.43, 1568, 2349], [4.80, 2349, 2794],
      [5.14, 1976, 2637], [5.48, 2637, 2093], [5.76, 2093, 1568]
    ];
    calls.forEach(function (call, index) {
      const duration = index < 3 ? 0.14 : 0.20;
      const main = tone(call[1], start + call[0], duration, index < 3 ? 0.065 : 0.045, 'sine', call[2]);
      const overtone = tone(call[1] * 2, start + call[0] + 0.018, duration * 0.65, 0.009, 'sine', call[2] * 2);
      if (main) clockbirdVoices.add(main);
      if (overtone) clockbirdVoices.add(overtone);
    });
    return 6000;
  }

  function prepareFairyFound() {
    // Fetch only after this optional scene is visited. Loading artwork/voice
    // never creates or resumes an audio context or touches the speech service.
    if (!fairyBytesPromise) {
      if (typeof window.fetch !== 'function') return Promise.resolve(false);
      fairyBytesPromise = Promise.resolve().then(function () {
        return window.fetch(FAIRY_VOICE_ASSET);
      }).then(function (response) {
        if (!response.ok) throw new Error('Optional fairy voice unavailable');
        return response.arrayBuffer();
      }).catch(function () { fairyBytesPromise = null; return null; });
    }
    const audio = context;
    return fairyBytesPromise.then(function (bytes) {
      if (!bytes || !audio || audio !== context || audio.state === 'closed') return false;
      if (fairyBuffer && fairyBufferContext === audio) return true;
      if (fairyDecodePromise && fairyDecodeContext === audio) return fairyDecodePromise;
      fairyDecodeContext = audio;
      fairyDecodePromise = new Promise(function (resolve, reject) {
        try {
          const decoding = audio.decodeAudioData(bytes.slice(0), resolve, reject);
          decoding?.then?.(resolve, reject);
        } catch (error) { reject(error); }
      }).then(function (buffer) {
        if (audio !== context || audio.state === 'closed') return false;
        fairyBuffer = buffer; fairyBufferContext = audio;
        return true;
      }).catch(function () { return false; }).finally(function () {
        if (fairyDecodeContext === audio) fairyDecodePromise = null;
      });
      return fairyDecodePromise;
    });
  }

  function stopFairyFound() {
    fairyEpoch++;
    fairyVoices.forEach(function (voice) {
      try {
        const now = context ? context.currentTime : 0;
        voice.gain.gain.cancelScheduledValues(now);
        voice.gain.gain.setValueAtTime(voice.gain.gain.value, now);
        voice.gain.gain.linearRampToValueAtTime(0, now + 0.012);
        voice.oscillator.stop(now + 0.015);
      } catch (_) {}
      voices.delete(voice);
    });
    fairyVoices.clear();
  }

  function playFairyFound() {
    if (muted || document.hidden || !context || context.state === 'closed') return 0;
    stopFairyFound();
    const ticket = fairyEpoch;
    const requestedAt = window.performance?.now?.() ?? Date.now();
    function playReady() {
      const now = window.performance?.now?.() ?? Date.now();
      if (ticket !== fairyEpoch || now - requestedAt > RESULT_SOUND_WAIT_MS ||
          !fairyBuffer || fairyBufferContext !== context) return;
      const start = startSound(true);
      if (start == null) return;
      let source = null, gain = null;
      try {
        source = context.createBufferSource(); source.buffer = fairyBuffer;
        gain = context.createGain(); gain.gain.setValueAtTime(0.8, start);
        source.connect(gain); gain.connect(master);
        const voice = { oscillator: source, gain: gain };
        voices.add(voice); fairyVoices.add(voice);
        source.onended = function () {
          voices.delete(voice); fairyVoices.delete(voice);
          try { source.disconnect(); gain.disconnect(); } catch (_) {}
        };
        source.start(start); source.stop(start + fairyBuffer.duration + 0.025);
      } catch (_) {
        try { source?.disconnect(); gain?.disconnect(); } catch (_) {}
      }
    }
    const requestReady = function () { playResultSound(playReady, true); };
    if (fairyBuffer && fairyBufferContext === context) requestReady();
    else void prepareFairyFound().then(requestReady).catch(function () {});
    return 1900;
  }

  function prepareEagleCry() {
    // Fetch only after this optional scene is visited. Loading artwork/voice
    // never creates or resumes an audio context or touches the speech service.
    if (!eagleBytesPromise) {
      if (typeof window.fetch !== 'function') return Promise.resolve(false);
      eagleBytesPromise = Promise.resolve().then(function () {
        return window.fetch(EAGLE_VOICE_ASSET);
      }).then(function (response) {
        if (!response.ok) throw new Error('Optional bundled eagle cry unavailable');
        return response.arrayBuffer();
      }).catch(function () { eagleBytesPromise = null; return null; });
    }
    const audio = context;
    return eagleBytesPromise.then(function (bytes) {
      if (!bytes || !audio || audio !== context || audio.state === 'closed') return false;
      if (eagleBuffer && eagleBufferContext === audio) return true;
      if (eagleDecodePromise && eagleDecodeContext === audio) return eagleDecodePromise;
      eagleDecodeContext = audio;
      eagleDecodePromise = new Promise(function (resolve, reject) {
        try {
          const decoding = audio.decodeAudioData(bytes.slice(0), resolve, reject);
          decoding?.then?.(resolve, reject);
        } catch (error) { reject(error); }
      }).then(function (buffer) {
        if (audio !== context || audio.state === 'closed') return false;
        eagleBuffer = buffer; eagleBufferContext = audio;
        return true;
      }).catch(function () { return false; }).finally(function () {
        if (eagleDecodeContext === audio) eagleDecodePromise = null;
      });
      return eagleDecodePromise;
    });
  }

  function stopEagleCry() {
    eagleEpoch++;
    eagleVoices.forEach(function (voice) {
      try {
        const now = context ? context.currentTime : 0;
        voice.gain.gain.cancelScheduledValues(now);
        voice.gain.gain.setValueAtTime(voice.gain.gain.value, now);
        voice.gain.gain.linearRampToValueAtTime(0, now + 0.012);
        voice.oscillator.stop(now + 0.015);
      } catch (_) {}
      voices.delete(voice);
    });
    eagleVoices.clear();
  }

  function playEagleCry() {
    if (muted || document.hidden || !context || context.state === 'closed') return 0;
    stopEagleCry();
    const ticket = eagleEpoch;
    const requestedAt = window.performance?.now?.() ?? Date.now();
    function playReady() {
      const now = window.performance?.now?.() ?? Date.now();
      if (ticket !== eagleEpoch || now - requestedAt > RESULT_SOUND_WAIT_MS ||
          !eagleBuffer || eagleBufferContext !== context) return;
      const start = startSound(true);
      if (start == null) return;
      let source = null, gain = null;
      try {
        source = context.createBufferSource(); source.buffer = eagleBuffer;
        gain = context.createGain(); gain.gain.setValueAtTime(0.55, start);
        source.connect(gain); gain.connect(master);
        const voice = { oscillator: source, gain: gain };
        voices.add(voice); eagleVoices.add(voice);
        source.onended = function () {
          voices.delete(voice); eagleVoices.delete(voice);
          try { source.disconnect(); gain.disconnect(); } catch (_) {}
        };
        source.start(start); source.stop(start + eagleBuffer.duration + 0.025);
      } catch (_) {
        try { source?.disconnect(); gain?.disconnect(); } catch (_) {}
      }
    }
    const requestReady = function () { playResultSound(playReady, true); };
    if (eagleBuffer && eagleBufferContext === context) requestReady();
    else void prepareEagleCry().then(requestReady).catch(function () {});
    return 2300;
  }

  function prepareMermaidArrival() {
    if (!mermaidBytesPromise) {
      if (typeof window.fetch !== 'function') return Promise.resolve(false);
      mermaidBytesPromise = Promise.resolve().then(function () {
        return window.fetch(MERMAID_ARRIVAL_ASSET);
      }).then(function (response) {
        if (!response.ok) throw new Error('Optional mermaid arrival unavailable');
        return response.arrayBuffer();
      }).catch(function () { mermaidBytesPromise = null; return null; });
    }
    const audio = context;
    return mermaidBytesPromise.then(function (bytes) {
      if (!bytes || !audio || audio !== context || audio.state === 'closed') return false;
      if (mermaidBuffer && mermaidBufferContext === audio) return true;
      if (mermaidDecodePromise && mermaidDecodeContext === audio) return mermaidDecodePromise;
      mermaidDecodeContext = audio;
      mermaidDecodePromise = new Promise(function (resolve, reject) {
        try {
          const decoding = audio.decodeAudioData(bytes.slice(0), resolve, reject);
          decoding?.then?.(resolve, reject);
        } catch (error) { reject(error); }
      }).then(function (buffer) {
        if (audio !== context || audio.state === 'closed') return false;
        mermaidBuffer = buffer; mermaidBufferContext = audio;
        return true;
      }).catch(function () { return false; }).finally(function () {
        if (mermaidDecodeContext === audio) mermaidDecodePromise = null;
      });
      return mermaidDecodePromise;
    });
  }

  function stopMermaidArrival() {
    mermaidEpoch++;
    mermaidVoices.forEach(function (voice) {
      try {
        const now = context ? context.currentTime : 0;
        voice.gain.gain.cancelScheduledValues(now);
        voice.gain.gain.setValueAtTime(voice.gain.gain.value, now);
        voice.gain.gain.linearRampToValueAtTime(0.0001, now + 0.08);
        voice.oscillator.stop(now + 0.085);
      } catch (_) {}
      voices.delete(voice);
    });
    mermaidVoices.clear();
  }

  function playMermaidArrival() {
    if (muted || document.hidden || !context || context.state === 'closed') return 0;
    stopMermaidArrival();
    const ticket = mermaidEpoch;
    const requestedAt = audioClock();
    function playReady() {
      if (ticket !== mermaidEpoch || audioClock() - requestedAt > RESULT_SOUND_WAIT_MS ||
          !mermaidBuffer || mermaidBufferContext !== context) return;
      const base = startSound(true);
      if (base == null) return;
      const duration = Math.min(6.2, mermaidBuffer.duration);
      if (!(duration > 0)) return;
      const start = base + 0.22;
      let source = null, gain = null;
      try {
        source = context.createBufferSource(); source.buffer = mermaidBuffer;
        gain = context.createGain();
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(0.9, start + Math.min(0.08, duration / 3));
        gain.gain.setValueAtTime(0.9, start + Math.max(duration / 2, duration - 0.32));
        gain.gain.linearRampToValueAtTime(0.0001, start + duration);
        source.connect(gain); gain.connect(master);
        const voice = {oscillator: source, gain: gain};
        voices.add(voice); mermaidVoices.add(voice);
        source.onended = function () {
          voices.delete(voice); mermaidVoices.delete(voice);
          try { source.disconnect(); gain.disconnect(); } catch (_) {}
        };
        source.start(start); source.stop(start + duration + 0.025);
      } catch (_) {
        try { source?.disconnect(); gain?.disconnect(); } catch (_) {}
      }
    }
    const requestReady = function () { playResultSound(playReady, true); };
    if (mermaidBuffer && mermaidBufferContext === context) requestReady();
    else void prepareMermaidArrival().then(requestReady).catch(function () {});
    return MERMAID_ARRIVAL_MS;
  }

  function prepareHouseholdClip(kind, options) {
    const spec = Object.prototype.hasOwnProperty.call(HOUSEHOLD_AUDIO, kind) ? HOUSEHOLD_AUDIO[kind] : null;
    if (!spec) return Promise.resolve(false);
    let clip = householdClips.get(spec.asset);
    if (!clip) { clip = {}; householdClips.set(spec.asset, clip); }
    if (!clip.bytesPromise) {
      // The independent offline preview may supply embedded copies of these
      // same eight recordings. The live game uses the bundled asset by default.
      if (typeof options?.resolveAsset === 'function') {
        try { const source = options.resolveAsset(spec.asset); if (typeof source === 'string' && source) clip.source = source; } catch (_) {}
      }
      if (typeof window.fetch !== 'function') return Promise.resolve(false);
      clip.bytesPromise = Promise.resolve().then(function () { return window.fetch(clip.source || spec.asset); })
        .then(function (response) { if (!response.ok) throw new Error('Optional cottage foley unavailable'); return response.arrayBuffer(); })
        .catch(function () { clip.bytesPromise = null; return null; });
    }
    const audio = context;
    return clip.bytesPromise.then(function (bytes) {
      // Preloading never creates a context. The next real gesture can decode
      // cached bytes in the same context used by grading feedback.
      if (!bytes || !audio || audio !== context || audio.state === 'closed') return false;
      if (clip.buffer && clip.bufferContext === audio) return true;
      if (clip.decodePromise && clip.decodeContext === audio) return clip.decodePromise;
      clip.decodeContext = audio;
      clip.decodePromise = new Promise(function (resolve, reject) {
        try { const decoding = audio.decodeAudioData(bytes.slice(0), resolve, reject); decoding?.then?.(resolve, reject); }
        catch (error) { reject(error); }
      }).then(function (buffer) {
        if (audio !== context || audio.state === 'closed') return false;
        clip.buffer = buffer; clip.bufferContext = audio; return true;
      }).catch(function () { return false; }).finally(function () {
        if (clip.decodeContext === audio) clip.decodePromise = null;
      });
      return clip.decodePromise;
    });
  }

  function preloadHouseholdAudio(kinds, options) {
    const selected = Array.isArray(kinds) ? kinds : Object.keys(HOUSEHOLD_AUDIO);
    return Promise.all([...new Set(selected)].filter(kind => Object.prototype.hasOwnProperty.call(HOUSEHOLD_AUDIO, kind)).map(kind => prepareHouseholdClip(kind, options)));
  }

  function stopHouseholdAudio() {
    householdEpoch++; householdKeys.clear();
    householdVoices.forEach(function (voice) {
      try {
        const now = context ? context.currentTime : 0;
        voice.gain.gain.cancelScheduledValues(now);
        voice.gain.gain.setValueAtTime(voice.gain.gain.value, now);
        voice.gain.gain.linearRampToValueAtTime(0.0001, now + 0.012);
        voice.oscillator.stop(now + 0.015);
      } catch (_) {}
      voices.delete(voice);
    });
    householdVoices.clear();
  }

  function playHouseholdCue(kind, options) {
    const spec = Object.prototype.hasOwnProperty.call(HOUSEHOLD_AUDIO, kind) ? HOUSEHOLD_AUDIO[kind] : null;
    if (!spec || muted || document.hidden || !context || context.state === 'closed') return 0;
    const key = options?.onceKey == null ? null : String(options.onceKey);
    if (key && householdKeys.has(key)) return 0;
    if (key) householdKeys.add(key);
    const ticket = householdEpoch, audio = context, requestedAt = audioClock();
    function playReady() {
      const clip = householdClips.get(spec.asset);
      if (ticket !== householdEpoch || audio !== context || audioClock() - requestedAt > RESULT_SOUND_WAIT_MS ||
          !clip?.buffer || clip.bufferContext !== context || muted || document.hidden) return;
      const base = startSound(true); if (base == null) return;
      const duration = Math.min(spec.seconds, clip.buffer.duration); if (!(duration > 0)) return;
      let source = null, gain = null;
      try {
        source = context.createBufferSource(); source.buffer = clip.buffer;
        gain = context.createGain(); const start = base + .012;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(spec.gain, start + Math.min(.02, duration / 4));
        gain.gain.setValueAtTime(spec.gain, start + Math.max(duration / 2, duration - .06));
        gain.gain.linearRampToValueAtTime(0.0001, start + duration);
        source.connect(gain); gain.connect(master);
        const voice = {oscillator:source,gain}; voices.add(voice); householdVoices.add(voice);
        source.onended = function () { voices.delete(voice); householdVoices.delete(voice); try { source.disconnect(); gain.disconnect(); } catch (_) {} };
        source.start(start); source.stop(start + duration + .015);
      } catch (_) { try { source?.disconnect(); gain?.disconnect(); } catch (_) {} }
    }
    const clip = householdClips.get(spec.asset), requestReady = function () { playResultSound(playReady, true); };
    if (clip?.buffer && clip.bufferContext === context) requestReady();
    else void prepareHouseholdClip(kind).then(requestReady).catch(function () {});
    return Math.ceil(spec.seconds * 1000);
  }

  function targetRect() {
    const ids = ['writeTile', 'writeSlot', 'doorpanel'];
    for (let i = 0; i < ids.length; i++) {
      const target = document.getElementById(ids[i]);
      if (!target || !target.getBoundingClientRect) continue;
      const rect = target.getBoundingClientRect();
      if (rect.width > 1 && rect.height > 1) return rect;
    }
    const width = window.innerWidth || 375;
    const height = window.innerHeight || 667;
    return {left: width / 2 - 120, top: height / 2 - 120, width: 240, height: 240};
  }

  function removeParticle(element) {
    particles.delete(element);
    if (element.parentNode) element.parentNode.removeChild(element);
  }

  function addParticle(element, lifetime) {
    particles.add(element);
    stage.appendChild(element);
    element.addEventListener('animationend', function () { removeParticle(element); }, {once: true});
    later(function () { removeParticle(element); }, lifetime);
  }

  function clearStars() {
    particles.forEach(function (element) { if (element.parentNode) element.parentNode.removeChild(element); });
    particles.clear();
  }

  function sparkle(large) {
    if (!ensureLayer()) return;
    clearStars();
    const rect = targetRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const reduced = prefersReducedMotion();
    const ring = document.createElement('span');
    ring.className = 'hg-feedback-ring' + (large ? ' hg-feedback-ring-victory' : '');
    ring.style.left = (rect.left - 5) + 'px';
    ring.style.top = (rect.top - 5) + 'px';
    ring.style.width = (rect.width + 10) + 'px';
    ring.style.height = (rect.height + 10) + 'px';
    addParticle(ring, reduced ? 360 : (large ? 1050 : 650));
    if (reduced) return;
    const count = large ? 24 : 12;
    const colors = ['#fff6b8', '#eac76c', '#adf2d4', '#ffffff'];
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.18;
      const x = Math.cos(angle), y = Math.sin(angle);
      const star = document.createElement('span');
      star.className = 'hg-feedback-star' + (i % 3 === 0 ? ' hg-feedback-star-small' : '');
      star.textContent = '✦';
      star.style.left = (centerX + x * rect.width * 0.37) + 'px';
      star.style.top = (centerY + y * rect.height * 0.37) + 'px';
      star.style.color = colors[i % colors.length];
      star.style.setProperty('--hg-dx', (x * (large ? 75 : 46)) + 'px');
      star.style.setProperty('--hg-dy', (y * (large ? 65 : 42) - (large ? 20 : 8)) + 'px');
      star.style.setProperty('--hg-spin', ((i % 2 ? 1 : -1) * 60) + 'deg');
      star.style.setProperty('--hg-life', (large ? 860 : 440) + 'ms');
      star.style.animationDelay = ((i % 5) * (large ? 35 : 14)) + 'ms';
      addParticle(star, large ? 1250 : 700);
    }
  }

  function hideBanner() {
    if (!banner) return;
    banner.classList.remove('hg-feedback-banner-visible');
    banner.classList.add('hg-feedback-banner-leaving');
    hideTimer = later(function () {
      banner.hidden = true;
      banner.classList.remove('hg-feedback-banner-leaving');
      bannerText.textContent = '';
      bannerChar.textContent = '';
      announcer.textContent = '';
      hideTimer = null;
    }, 180);
  }

  function playCorrect() {
    playResultSound(correctSound);
    sparkle(false);
    return 700;
  }

  function playWrong() {
    playResultSound(wrongSound);
    return 300;
  }

  function celebrate(char) {
    playResultSound(victorySound, true);
    sparkle(true);
    if (!ensureLayer()) return CELEBRATION_MS;
    cancelTimer(celebrationTimer);
    cancelTimer(hideTimer);
    const rect = targetRect();
    banner.style.top = Math.max(16, Math.min(rect.top - 106, (window.innerHeight || 667) - 120)) + 'px';
    // textContent deliberately treats caller-provided characters as plain text.
    bannerChar.textContent = typeof char === 'string' ? Array.from(char)[0] || '✦' : '✦';
    bannerText.textContent = '今天这个字学会啦，改天再考。';
    announcer.textContent = (typeof char === 'string' && char ? char + '，' : '') + bannerText.textContent;
    banner.classList.remove('hg-feedback-banner-leaving');
    banner.hidden = false;
    banner.classList.add('hg-feedback-banner-visible');
    celebrationTimer = later(function () { celebrationTimer = null; hideBanner(); }, 2200);
    return CELEBRATION_MS;
  }

  function reset() {
    clearWaitingSound();
    timers.forEach(function (handle) { window.clearTimeout(handle); });
    timers.clear();
    celebrationTimer = hideTimer = null;
    clearStars();
    if (banner) {
      banner.hidden = true;
      banner.classList.remove('hg-feedback-banner-visible', 'hg-feedback-banner-leaving');
      bannerText.textContent = '';
      bannerChar.textContent = '';
      announcer.textContent = '';
    }
    stopSounds();
  }

  function releaseAudio() {
    reset();
    const audio = context;
    const output = master;
    context = master = resuming = null;
    try { output?.disconnect(); } catch (error) { /* The context may already be closed. */ }
    try {
      if (audio && audio.state !== 'closed') Promise.resolve(audio.close?.()).catch(function () {});
    } catch (error) { /* Recreate the context only on the next gesture. */ }
  }

  function setMuted(value) {
    muted = Boolean(value);
    if (muted) {
      clearWaitingSound();
      stopSounds();
    }
    return muted;
  }

  window.HanziGameFeedback = Object.freeze({
    createStoryAudio: createStoryAudio,
    playStoryCue: playStoryCue,
    stopStoryAudio: stopStoryAudio,
    preloadHouseholdAudio: preloadHouseholdAudio,
    playHouseholdCue: playHouseholdCue,
    stopHouseholdAudio: stopHouseholdAudio,
    householdAudioCatalog: HOUSEHOLD_AUDIO,
    storyAudioCatalog: STORY_AUDIO,
    unlock: unlock,
    playCorrect: playCorrect,
    playWrong: playWrong,
    playStoneDoor: playStoneDoor,
    playClockbirdChorus: playClockbirdChorus,
    stopClockbirdChorus: stopClockbirdChorus,
    prepareFairyFound: prepareFairyFound,
    playFairyFound: playFairyFound,
    stopFairyFound: stopFairyFound,
    prepareEagleCry: prepareEagleCry,
    eagleCry: playEagleCry,
    stopEagleCry: stopEagleCry,
    celebrate: celebrate,
    reset: reset,
    setMuted: setMuted,
    celebrationMs: CELEBRATION_MS
  });

  // Start resuming directly on the gesture. In Safari a pen or touch pointer-up
  // can activate audio even when pointer-down did not.
  function unlockFromGesture(event) {
    if (event.isTrusted === false || event.target?.closest?.('#speakBtn, #sentenceBtn')) return;
    if (!context || context.state !== 'running') unlock();
  }
  document.addEventListener('pointerdown', unlockFromGesture, {capture: true, passive: true});
  document.addEventListener('pointerup', unlockFromGesture, {capture: true, passive: true});
  document.addEventListener('touchend', unlockFromGesture, {capture: true, passive: true});
  document.addEventListener('keydown', unlockFromGesture, {capture: true});
  document.addEventListener('visibilitychange', function () { if (document.hidden) releaseAudio(); });
  window.addEventListener('pagehide', releaseAudio);
  if (document.body) ensureLayer();
  else document.addEventListener('DOMContentLoaded', ensureLayer, {once: true});
})(window, document);
