'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../sky-summons-story.js'),'utf8');
let assertions=0;
function check(actual,expected,label){assert.deepEqual(actual,expected,label);assertions++;}
function fixture({reduced=false,hidden=false}={}){
  let time=0,serial=0;const timers=new Map(),listeners=new Map(),probes=[],audio=[];
  class Node{
    constructor(tag='div'){this.tagName=tag;this.children=[];this.parentNode=null;this.attrs={};this.dataset={};this.className='';this.hidden=false;this.events=new Map();this.style={setProperty(k,v){this[k]=String(v);}};this.classList={contains:n=>this.className.split(/\s+/).includes(n),add:(...ns)=>{this.className=[...new Set(this.className.split(/\s+/).filter(Boolean).concat(ns))].join(' ');},remove:(...ns)=>{this.className=this.className.split(/\s+/).filter(n=>!ns.includes(n)).join(' ');},toggle:(n,f)=>{const on=f===undefined?!this.classList.contains(n):f;this.classList[on?'add':'remove'](n);return on;}};}
    setAttribute(k,v){this.attrs[k]=String(v);if(k==='class')this.className=String(v);if(k.startsWith('data-'))this.dataset[k.slice(5).replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]=String(v);}
    set innerHTML(html){this.children=[];const stack=[this];for(const m of html.matchAll(/<\/?([a-z][\w:-]*)\b([^>]*)>/gi)){if(m[0].startsWith('</')){if(stack.length>1)stack.pop();continue;}const n=new Node(m[1]);for(const a of m[2].matchAll(/([\w-]+)=["']([^"']*)["']/g))n.setAttribute(a[1],a[2]);stack.at(-1).appendChild(n);if(!m[0].endsWith('/>')&&!['img','input','br','meta','link'].includes(m[1]))stack.push(n);}}
    appendChild(n){n.parentNode=this;this.children.push(n);return n;}
    insertBefore(n,b){const i=this.children.indexOf(b);if(i<0)return this.appendChild(n);n.parentNode=this;this.children.splice(i,0,n);return n;}
    querySelectorAll(selector){const tokens=selector.split(/\s+/),out=[];function has(n,t){return t[0]==='.'?n.classList.contains(t.slice(1)):n.tagName===t;}const visit=n=>{for(const c of n.children){if(has(c,tokens.at(-1))){let p=c.parentNode,i=tokens.length-2;while(p&&i>=0){if(has(p,tokens[i]))i--;p=p.parentNode;}if(i<0)out.push(c);}visit(c);}};visit(this);return out;}
    querySelector(s){return this.querySelectorAll(s)[0]||null;}
    addEventListener(k,f){this.events.set(k,f);}
    removeEventListener(k){this.events.delete(k);}
    remove(){if(this.parentNode)this.parentNode.children=this.parentNode.children.filter(n=>n!==this);}
  }
  const motion={matches:reduced,addEventListener(k,f){this.change=f;},removeEventListener(){this.change=null;}};
  const body=new Node('body');
  const window={performance:{now:()=>time},matchMedia:()=>motion,setTimeout(f,ms){timers.set(++serial,{at:time+ms,f});return serial;},clearTimeout:id=>timers.delete(id)};
  window.HanziGameFeedback={prepareEagleCry(){audio.push(['prepare',time]);},eagleCry(){audio.push(['cry',time]);},stopEagleCry(){audio.push(['stop',time]);}};
  const document={body,defaultView:window,hidden,createElement(t){const n=new Node(t);if(t==='img')probes.push(n);return n;},addEventListener:(k,f)=>listeners.set(k,f),removeEventListener:k=>listeners.delete(k)};
  vm.runInNewContext(source,{window,document,Date});
  const story=window.HanziSkySummonsStory.create({document});
  return{story,node:story.element,timers,motion,document,probes,listeners,audio,advance(ms){const stop=time+ms;for(;;){const due=[...timers].filter(([,t])=>t.at<=stop).sort((a,b)=>a[1].at-b[1].at);if(!due.length)break;const[id,t]=due[0];timers.delete(id);time=t.at;t.f();}time=stop;}};
}
for(const stage of ['pegasus','eagle']){
  const e=fixture(),node=e.node;
  e.story.render(stage,0,false);
  check(node.hidden,false,'Visited scene shows');check(node.dataset.phase,'progress','Zero starts in progress');
  check(node.querySelectorAll('.ss-food-tray .ss-grass').length,10,'Exactly ten actual food stalks');
  check(node.querySelectorAll('.ss-feather').length,10,'Exactly ten actual feathers');
  for(let i=1;i<=9;i++){
    e.story.render(stage,i,true);
    check(node.dataset.count,String(i),'Visual count remains exact');
    check(node.querySelectorAll('.ss-food-tray .ss-is-eaten').length,i,'One stalk consumed per visual increment');
    check(node.querySelectorAll('.ss-is-collected').length,i,'One feather collected per visual increment');
    check(e.story.isEndingComplete(stage),false,'No early ending before tenth increment');
    if(stage==='pegasus'){
      check(node.dataset.feedPhase,'pluck','Child first plucks actual hay from the bucket');e.advance(1250);
      check(node.dataset.feedPhase,'muzzle-contact','Hay is offered at the actual horse muzzle');e.advance(600);
      check(node.dataset.feedPhase,'consumed','Hay is eaten while the hand stays in contact');e.advance(500);
    }else e.advance(2350);
  }
  e.story.render(stage,10,true);
  check(node.dataset.phase,stage==='pegasus'?'revealed':'calling','Tenth increment starts its own ending');
  check(node.style['--ss-mount-opacity'],stage==='pegasus'?'1':'0','Eagle remains absent until actually summoned');
  let elapsed;
  if(stage==='pegasus'){
    e.advance(2700);elapsed=2700;check(node.dataset.phase,'inviting','Fed horse visibly invites the rider');
  }else{
    e.advance(1200);check(node.dataset.phase,'approaching','Eagle appears far away before landing');
    const firstFrame=node.dataset.wingFrame;e.advance(120);check(node.dataset.wingFrame!==firstFrame,true,'Generated wing frames actually change');
    e.advance(2180);check(e.audio.filter(([name])=>name==='cry').length,1,'Arrival cry plays once at3500ms');
    e.advance(3400);elapsed=6900;check(node.dataset.phase,'landing','Eagle reaches the foreground before landing');
    check(node.dataset.wingFrame,'3','Landing uses the actual raster talons frame');
  }
  const total=stage==='pegasus'?11000:15000;
  e.advance(total-elapsed-1);
  check(node.dataset.phase,'flying','First-person flight plays before settlement');
  check(e.story.playExit(stage),1,'Only the remaining millisecond is waited');
  e.advance(1);check(node.dataset.phase,'arrived','Ending settles on recognizable first-person flight');
  check(e.story.isEndingComplete(stage),true,'Ending reports complete');check(e.timers.size,0,'No callbacks remain after ending');
  e.story.render(stage,10,true);check(node.dataset.phase,'arrived','Repeated full count never replays');check(e.timers.size,0,'Repeated full count adds no timers');
  e.story.render(stage,3,false);check(node.dataset.phase,'progress','Reset partial removes flight');check(node.classList.contains('ss-is-flight'),false,'Flight layer hidden on reset');
  e.story.render(stage,10,false);check(node.dataset.phase,'arrived','Restored finished state skips old animation');check(e.story.playExit(stage),0,'Restoration incurs no old wait');
  e.story.render('herbs',0,false);check(node.hidden,true,'Unrelated stage hides this module');check(e.timers.size,0,'Switching stage cancels all old work');
  e.story.dispose();check(e.listeners.size,0,'Disposal removes document listeners');
}
const reveal=fixture();
for(const n of [0,1,2,3,4,5,6,7,8,9,10]){
  reveal.story.render('pegasus',n,false);
  const node=reveal.node,mask=node.style['--ss-reveal-mask'];
  check(node.dataset.appearance,n===10?'visible':n>=8?'recognizable':n>=4?'local-hints':'invisible','Only meal8 discloses a recognizable whole Pegasus');
  if(n<=3)check(node.style['--ss-mount-opacity'],'0','The first three meals never expose a faint full horse');
  if(n<8)check(mask.includes('radial-gradient'),true,'Before meal8 only isolated local hint patches are unmasked');
  if(n>=8)check(mask,'linear-gradient(#000,#000)','Meal8 onwards permits the head/body/wings to become visible');
  if(n<=5)check(node.style['--ss-agitation'],'1','Early invisible-creature movement remains strong');
}
reveal.story.render('pegasus',7,false);check(reveal.node.dataset.appearance,'local-hints','Refreshing a seventh meal does not reveal the whole horse');
reveal.story.render('pegasus',8,false);check(reveal.node.style['--ss-mount-opacity'],'0.6','Eighth meal clearly reveals the creature');
reveal.story.render('pegasus',9,false);check(reveal.node.style['--ss-mount-opacity'],'0.83','Ninth meal becomes clearer');
reveal.story.render('pegasus',10,false);check(reveal.node.style['--ss-mount-opacity'],'1','Tenth meal restores a fully visible finished horse');
for(const options of [{reduced:true},{hidden:true}])for(const stage of ['pegasus','eagle']){
  const e=fixture(options);e.story.render(stage,9,false);e.story.render(stage,10,true);
  check(e.node.dataset.phase,'arrived','Reduced or hidden page goes directly to finished state');check(e.timers.size,0,'Reduced/hidden page has no ending timers');
}
for(const stage of ['pegasus','eagle']){
  const e=fixture();e.story.render(stage,9,false);e.story.render(stage,10,true);e.advance(2300);
  e.document.hidden=true;e.listeners.get('visibilitychange')();check(e.node.dataset.phase,'arrived','Hiding during ending safely settles');check(e.timers.size,0,'Hidden ending cancels future phase changes');
  check(e.audio.filter(([name])=>name==='cry').length,0,'Hiding before arrival prevents a late bird cry');
  e.document.hidden=false;e.listeners.get('visibilitychange')();e.advance(20000);check(e.node.dataset.phase,'arrived','Returning to page never replays flight');
  e.story.render(stage,9,false);e.story.render(stage,10,true);e.motion.matches=true;e.motion.change();check(e.node.dataset.phase,'arrived','Changing motion preference immediately settles');
  e.probes.forEach(img=>img.events.get('error')());check(e.node.classList.contains('ss-'+stage+'-art-unavailable'),true,'Missing art is contained by visual fallback');
  e.story.render(stage,2,true);check(e.node.dataset.count,'2','Missing image does not block subsequent progress');
  e.story.render(stage,10,false);e.story.resetExit();check(e.timers.size,0,'Explicit exit reset does not replay');
}
const files=[...source.matchAll(/assets\/story\/sky-summon-[a-z0-9-]+\.webp/g)].map(m=>m[0]);
check(files.length,5,'Two scene atlases plus three detailed raster prop/wing resources');
for(const file of files){const bytes=fs.readFileSync(path.join(__dirname,'..',file));check(bytes.subarray(0,4).toString(),'RIFF','Generated WebP resource exists');}
check(/<svg|<path/.test(source),false,'No vector stand-ins remain for grass, hands, pails, feathers or eagle');
console.log('sky-summons-story: '+assertions+' checks passed; ten-step feeding/feather collection, summoning, invitation, flight, restore/reduced/hidden/failure and cancellation.');
