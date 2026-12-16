'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../castle-secrets-story.js'),'utf8');
let assertions=0;
function check(actual,expected,label){assert.deepEqual(actual,expected,label);assertions++;}
function fixture({reduced=false,hidden=false}={}) {
 let now=0,serial=0;const timers=new Map(),listeners=new Map();
 class Node {
  constructor(tag='div'){this.tagName=tag;this.children=[];this.parentNode=null;this.attrs={};this.dataset={};this.className='';this.hidden=false;this.events=new Map();this.style={setProperty(k,v){this[k]=String(v);}};this.classList={contains:n=>this.className.split(/\s+/).includes(n),add:(...ns)=>{this.className=[...new Set(this.className.split(/\s+/).filter(Boolean).concat(ns))].join(' ');},remove:(...ns)=>{this.className=this.className.split(/\s+/).filter(n=>!ns.includes(n)).join(' ');},toggle:(n,f)=>{const on=f===undefined?!this.classList.contains(n):f;this.classList[on?'add':'remove'](n);return on;}};}
  setAttribute(k,v){this.attrs[k]=String(v);if(k==='class')this.className=String(v);if(k.startsWith('data-'))this.dataset[k.slice(5).replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]=String(v);}
  set innerHTML(html){this.children=[];const stack=[this];for(const m of html.matchAll(/<\/?([a-z][\w:-]*)\b([^>]*)>/gi)){if(m[0].startsWith('</')){if(stack.length>1)stack.pop();continue;}const n=new Node(m[1]);for(const a of m[2].matchAll(/([\w-]+)=["']([^"']*)["']/g))n.setAttribute(a[1],a[2]);stack.at(-1).appendChild(n);if(!m[0].endsWith('/>')&&!['img','input','br','meta','link'].includes(m[1]))stack.push(n);}}
  appendChild(n){n.parentNode=this;this.children.push(n);return n;}
  querySelectorAll(selector){const out=[];function has(n,t){if(t[0]==='.')return n.classList.contains(t.slice(1));const attr=/^\[([\w-]+)(?:="([^"]+)")?\]$/.exec(t);return attr?Object.hasOwn(n.attrs,attr[1])&&(attr[2]===undefined||n.attrs[attr[1]]===attr[2]):n.tagName===t;}const visit=n=>{for(const c of n.children){if(has(c,selector))out.push(c);visit(c);}};visit(this);return out;}
  querySelector(s){return this.querySelectorAll(s)[0]||null;}
  addEventListener(k,f){this.events.set(k,f);}removeEventListener(k){this.events.delete(k);}
  remove(){if(this.parentNode)this.parentNode.children=this.parentNode.children.filter(n=>n!==this);}
 }
 const motion={matches:reduced,addEventListener(k,f){this.change=f;},removeEventListener(){this.change=null;}};
 const window={matchMedia:()=>motion,setTimeout(f,ms){timers.set(++serial,{at:now+ms,f});return serial;},clearTimeout:id=>timers.delete(id)};
 const body=new Node('body'),document={body,defaultView:window,hidden,createElement:t=>new Node(t),addEventListener:(k,f)=>listeners.set(k,f),removeEventListener:k=>listeners.delete(k)};
 vm.runInNewContext(source,{window,document,Date});const story=window.HanziCastleSecretsStory.create({document});
 return {story,node:story.element,document,motion,timers,listeners,advance(ms){const until=now+ms;for(;;){const due=[...timers].filter(([,v])=>v.at<=until).sort((a,b)=>a[1].at-b[1].at);if(!due.length)break;const[id,t]=due[0];timers.delete(id);now=t.at;t.f();}now=until;}};
}
const stageSpecs={hearth:{duration:10000,progress:'.cs-added',finish:'cs-outside'},store:{duration:7500,progress:'.cs-lit',finish:'cs-face-changed'},sword:{duration:7000,progress:'.cs-eaten',finish:'cs-sword-raised'}};
{
 const e=fixture(),node=e.node;
 check(node.querySelectorAll('[data-fire-frame]').length,8,'Flame is an eight-frame painted animation');
 check(node.querySelectorAll('[data-castle-frame]').length,6,'Mechanical legs are painted with the complete castle in six frames');
 check(node.querySelectorAll('[data-mirror-face]').map(n=>n.dataset.mirrorFace),['elf','old-man','girl'],'Mirror offers the requested three amusing disguises');
 check(node.querySelectorAll('.cs-fire-tongue').length,0,'No simple vector flames remain');
 check(node.querySelectorAll('.cs-leg-machine').length,0,'No simple rod-and-joint castle legs remain');
 check(node.querySelectorAll('.cs-grasped-blade').length,0,'No disconnected hand-and-sword overlay remains');
 const blade=node.querySelector('[data-sword-layer="same-blade"]'),rig=node.querySelector('[data-sword-rig]'),hands=node.querySelector('.cs-hands-approach');
 check(blade.parentNode===rig,true,'The only blade belongs to the continuous withdrawal rig');
 check(hands.parentNode===node.querySelector('[data-sword-rig="player-foreground"]'),true,'Hands share the blade motion in a separate player foreground layer');
 check(node.querySelectorAll('.cs-natural-arms').length,1,'One complete anatomically painted arms image is used');
 check(node.querySelectorAll('.cs-arms-sleeves').length,0,'Sleeves are not cut and stretched separately from the wrists');
 check(node.querySelectorAll('.cs-stone-front').length,1,'Matching stone foreground physically occludes buried blade');
 check(node.querySelectorAll('.cs-furnace-front').length,1,'Matching furnace rim occludes logs after entering');
 e.story.render('sword',9,false);const s=node.querySelector('[data-castle-scene="sword"]');e.story.render('sword',10,true);
 e.advance(799);check(s.dataset.contact,'none','Hands approach before sword movement');
 e.advance(1);check(s.dataset.contact,'gripped','Hands make contact before first tug');
 e.advance(1500);check(s.dataset.contact,'pulling','Resistance and contact dust precede release');
 check(node.querySelector('[data-sword-layer="same-blade"]')===blade,true,'The same blade is retained during the pull');
 e.advance(2900);check(s.dataset.contact,'clear','Sword clears the stone only after sustained withdrawal');
 check(node.querySelectorAll('[data-sword-layer="same-blade"]').length,1,'No duplicate old blade is crossfaded under the hands');
 e.story.render('store',9,false);e.story.render('store',10,true);const store=node.querySelector('[data-castle-scene="store"]');
 e.advance(1100);check(store.classList.contains('cs-jewel-revealed'),true,'Finding necklace first shows elf face');
 e.advance(2000);check(store.classList.contains('cs-face-old'),true,'Enchanted mirror next becomes an ugly old man');
 e.advance(1900);check(store.classList.contains('cs-face-child'),true,'Mirror finally becomes a little girl');
 check(node.querySelectorAll('.cs-necklace-message').length,1,'In-world inscription explains arbitrary appearance changes');
 e.story.dispose();
}
for(const [stage,spec] of Object.entries(stageSpecs)) {
 const e=fixture(),panel=e.node.querySelector('[data-castle-scene="'+stage+'"]');
 e.story.render(stage,0,false);check(e.node.hidden,false,'Visited module appears');check(panel.hidden,false,'Correct panel visible');
 check(e.node.querySelectorAll('[data-log]').length,10,'Ten actual fire logs');check(e.node.querySelectorAll('[data-candle]').length,10,'Ten actual candleholders');check(e.node.querySelectorAll('[data-spinach]').length,10,'Ten actual spinach stalks');
 for(let n=1;n<10;n++){
  e.story.render(stage,n,true);check(e.node.dataset.count,String(n),'Visual step count exact');check(panel.querySelectorAll(spec.progress).length,n,'Each visual step changes exactly one target');check(e.story.isEndingComplete(stage),false,'No premature finale before ten');
  check(panel.classList.contains(spec.finish),false,'No completed narrative pose before ten');
  e.advance(1200);
 }
 e.story.render(stage,10,true);check(panel.classList.contains('cs-is-ending'),true,'Tenth visual step begins the narrative ending');check(panel.querySelectorAll(spec.progress).length,10,'All ten targets finished');
 const timerCount=e.timers.size;e.story.render(stage,10,true);check(e.timers.size,timerCount,'Repeating the count does not reschedule ending');
 e.advance(spec.duration-1);check(e.story.isEndingComplete(stage),false,'Ending remains active until final millisecond');e.advance(1);check(e.story.isEndingComplete(stage),true,'Ending settles at exact configured duration');check(panel.classList.contains(spec.finish),true,'Recognizable story outcome retained');check(e.timers.size,0,'Completed ending has no future callbacks');
 e.story.render(stage,10,true);check(e.timers.size,0,'Completed restore does not replay');check(e.story.playExit(stage),0,'Automatic outcome is never replayed by exit');
 e.story.render(stage,3,false);check(panel.classList.contains(spec.finish),false,'Partial reset clears former outcome');check(panel.querySelectorAll(spec.progress).length,3,'Partial reset recomputes exactly three changes');
 e.story.render(stage,10,false);check(e.story.isEndingComplete(stage),true,'Full saved count shows final pose directly');check(e.timers.size,0,'Restoring does not create timers');
 e.story.render('herbs',0,false);check(e.node.hidden,true,'Unrelated stage hides entire module');check(e.timers.size,0,'Stage switch cancels old callbacks');
 e.story.dispose();check(e.listeners.size,0,'Disposal removes visibility listener');check(e.motion.change,null,'Disposal removes motion listener');
}
for(const [stage,spec] of Object.entries(stageSpecs)) {
 for(const options of [{reduced:true},{hidden:true}]){
  const e=fixture(options);e.story.render(stage,9,false);e.story.render(stage,10,true);check(e.story.isEndingComplete(stage),true,'Reduced or hidden state immediately settles');check(e.timers.size,0,'Reduced/hidden state schedules no decorative timers');
 }
 const e=fixture();e.story.render(stage,9,false);e.story.render(stage,10,true);e.advance(1500);e.document.hidden=true;e.listeners.get('visibilitychange')();check(e.story.isEndingComplete(stage),true,'Hiding during finale settles safely');check(e.timers.size,0,'Hidden page cancels callbacks');
 e.document.hidden=false;e.listeners.get('visibilitychange')();e.advance(20000);check(e.story.isEndingComplete(stage),true,'Returning to page does not replay finale');
 e.story.render(stage,9,false);e.story.render(stage,10,true);e.motion.matches=true;e.motion.change();check(e.story.isEndingComplete(stage),true,'Motion preference change settles ongoing finale');check(e.timers.size,0,'Motion change cancels future phase work');
 for(const img of e.node.querySelectorAll('img'))img.events.get('error')();check(e.node.querySelectorAll('img').every(img=>img.hidden),true,'Unavailable art never shows broken-image glyph');e.story.render(stage,2,true);check(e.node.dataset.count,'2','Missing art never blocks later visual progress');
}
for(const file of [...new Set([...source.matchAll(/assets\/story\/castle-secret-[a-z0-9-]+\.webp/g)].map(m=>m[0]))]){
 const bytes=fs.readFileSync(path.join(__dirname,'..',file));check(bytes.subarray(0,4).toString(),'RIFF','Production image exists as real WebP');
}
console.log('castle-secrets-story: '+assertions+' checks passed; exact ten logs/candles/spinach, walking castle, face change, sword release, restore, reduced/hidden/failure and cancellation.');
