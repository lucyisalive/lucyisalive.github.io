'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../sky-summons-story.js'),'utf8');
let assertions=0;
function check(actual,expected,label){assert.deepEqual(actual,expected,label);assertions++;}
function fixture({reduced=false,hidden=false}={}){
  let time=0,serial=0;const timers=new Map(),listeners=new Map(),probes=[];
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
  const document={body,defaultView:window,hidden,createElement(t){const n=new Node(t);if(t==='img')probes.push(n);return n;},addEventListener:(k,f)=>listeners.set(k,f),removeEventListener:k=>listeners.delete(k)};
  vm.runInNewContext(source,{window,document,Date});
  const story=window.HanziSkySummonsStory.create({document});
  return{story,node:story.element,timers,motion,document,probes,listeners,advance(ms){const stop=time+ms;for(;;){const due=[...timers].filter(([,t])=>t.at<=stop).sort((a,b)=>a[1].at-b[1].at);if(!due.length)break;const[id,t]=due[0];timers.delete(id);time=t.at;t.f();}time=stop;}};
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
    e.advance(1250);
  }
  e.story.render(stage,10,true);
  check(node.dataset.phase,stage==='pegasus'?'revealed':'calling','Tenth increment starts its own ending');
  check(node.style['--ss-mount-opacity'],stage==='pegasus'?'1':'0','Eagle remains absent until actually summoned');
  e.advance(stage==='pegasus'?1600:2000);
  check(node.dataset.phase,stage==='pegasus'?'inviting':'landing','Mount bows or eagle visibly lands');
  const total=stage==='pegasus'?10000:11000;
  e.advance(total-(stage==='pegasus'?1600:2000)-1);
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
for(const options of [{reduced:true},{hidden:true}])for(const stage of ['pegasus','eagle']){
  const e=fixture(options);e.story.render(stage,9,false);e.story.render(stage,10,true);
  check(e.node.dataset.phase,'arrived','Reduced or hidden page goes directly to finished state');check(e.timers.size,0,'Reduced/hidden page has no ending timers');
}
for(const stage of ['pegasus','eagle']){
  const e=fixture();e.story.render(stage,9,false);e.story.render(stage,10,true);e.advance(2300);
  e.document.hidden=true;e.listeners.get('visibilitychange')();check(e.node.dataset.phase,'arrived','Hiding during ending safely settles');check(e.timers.size,0,'Hidden ending cancels future phase changes');
  e.document.hidden=false;e.listeners.get('visibilitychange')();e.advance(20000);check(e.node.dataset.phase,'arrived','Returning to page never replays flight');
  e.story.render(stage,9,false);e.story.render(stage,10,true);e.motion.matches=true;e.motion.change();check(e.node.dataset.phase,'arrived','Changing motion preference immediately settles');
  e.probes.forEach(img=>img.events.get('error')());check(e.node.classList.contains('ss-'+stage+'-art-unavailable'),true,'Missing art is contained by visual fallback');
  e.story.render(stage,2,true);check(e.node.dataset.count,'2','Missing image does not block subsequent progress');
  e.story.render(stage,10,false);e.story.resetExit();check(e.timers.size,0,'Explicit exit reset does not replay');
}
const files=[...source.matchAll(/assets\/story\/sky-summon-[a-z0-9-]+\.webp/g)].map(m=>m[0]);
check(files.length,2,'Exactly two atlas resources');
for(const file of files){const bytes=fs.readFileSync(path.join(__dirname,'..',file));check(bytes.subarray(0,4).toString(),'RIFF','Generated WebP resource exists');}
console.log('sky-summons-story: '+assertions+' checks passed; ten-step feeding/feather collection, summoning, invitation, flight, restore/reduced/hidden/failure and cancellation.');
