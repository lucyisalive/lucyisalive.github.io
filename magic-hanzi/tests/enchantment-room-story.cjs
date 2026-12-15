'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../enchantment-room-story.js'),'utf8');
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
    querySelectorAll(selector){const tokens=selector.split(/\s+/),out=[];function has(n,t){if(t[0]==='['){const m=/^\[([\w-]+)(?:=[\"']?([^\"'\]]+)[\"']?)?\]$/.exec(t);return !!m&&Object.hasOwn(n.attrs,m[1])&&(m[2]===undefined||n.attrs[m[1]]===m[2]);}return t[0]==='.'?n.classList.contains(t.slice(1)):n.tagName===t;}const visit=n=>{for(const c of n.children){if(has(c,tokens.at(-1))){let p=c.parentNode,i=tokens.length-2;while(p&&i>=0){if(has(p,tokens[i]))i--;p=p.parentNode;}if(i<0)out.push(c);}visit(c);}};visit(this);return out;}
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
  const story=window.HanziEnchantmentRoomStory.create({document});
  return{story,node:story.element,timers,motion,document,probes,listeners,advance(ms){const stop=time+ms;for(;;){const due=[...timers].filter(([,t])=>t.at<=stop).sort((a,b)=>a[1].at-b[1].at);if(!due.length)break;const[id,t]=due[0];timers.delete(id);time=t.at;t.f();}time=stop;}};
}
const durations={transfigure:7000,sprites:9000,letter:3200};
const final={transfigure:'prince',sprites:'released',letter:'revealed'};
for(const stage of Object.keys(durations)){
 const e=fixture(),n=e.node;e.story.render(stage,0,false);
 check(n.hidden,false,'Visited scene is visible');check(n.dataset.phase,'progress','Zero is not complete');
 check(n.querySelectorAll('[data-rune]').length,10,'Exactly ten distinct magical glyphs');
 check(n.querySelectorAll('[data-letter]').length,10,'Ten real reveal positions');
 check(n.querySelectorAll('.enc-free-sprites [data-sprite]').length,10,'Ten flying sprites');
 check(n.querySelectorAll('.enc-captive-sprites [data-sprite]').length,10,'Ten captives behind cage bars');
 for(let count=1;count<=9;count++){
  e.story.render(stage,count,true);
  check(n.dataset.count,String(count),'Count is exact');
  check(n.querySelectorAll('.is-lit').length,count,'One glyph per increment');
  check(n.querySelectorAll('.is-revealed').length,count,'One exact Chinese character per increment');
  check(n.querySelectorAll('.enc-free-sprites [data-sprite]').filter(x=>!x.hidden).length,10-count,'Captured sprites stop flying in room');
  check(n.querySelectorAll('.enc-captive-sprites [data-sprite]').filter(x=>!x.hidden).length,count,'Exactly corresponding captives are visible');
  check(e.story.isEndingComplete(stage),false,'No early final result');e.advance(1700);
 }
 e.story.render(stage,10,true);check(n.classList.contains('enc-ending'),true,'Tenth step starts one ending');
 const remaining=e.story.playExit(stage);check(remaining,durations[stage],'Exit waits existing ending without replay');
 e.advance(durations[stage]-1);check(e.story.playExit(stage),1,'Wait only remaining millisecond');
 e.advance(1);check(n.dataset.phase,final[stage],'Final state matches story');check(e.story.isEndingComplete(stage),true,'Completion reports actual final state');check(e.timers.size,0,'Ending leaves no scheduled callbacks');
 e.story.render(stage,10,true);check(n.dataset.phase,final[stage],'Repeated full progress never replays');check(e.timers.size,0,'Repeated full count does not schedule');
 e.story.render(stage,3,false);check(n.classList.contains('enc-finished'),false,'Partial restore removes old ending');
 e.story.render(stage,10,false);check(n.dataset.phase,final[stage],'Finished restore shows final result directly');check(e.story.playExit(stage),0,'Finished restore never waits an old animation');
 e.story.render('herbs',0,false);check(n.hidden,true,'Switching away hides scene');check(e.timers.size,0,'Switch cancels all old callbacks');
 e.story.dispose();check(e.listeners.size,0,'Dispose removes global listeners');
}
for(const stage of Object.keys(durations))for(const options of [{reduced:true},{hidden:true}]){
 const e=fixture(options);e.story.render(stage,9,false);e.story.render(stage,10,true);
 check(e.node.dataset.phase,final[stage],'Reduced motion or hidden page settles directly');check(e.timers.size,0,'No latent visual callbacks');
}
for(const stage of Object.keys(durations)){
 const e=fixture();e.story.render(stage,9,false);e.story.render(stage,10,true);e.advance(1000);
 e.document.hidden=true;e.listeners.get('visibilitychange')();check(e.node.dataset.phase,final[stage],'Backgrounding settles completion');check(e.timers.size,0,'Backgrounding cancels every timer');
 e.document.hidden=false;e.story.render(stage,9,false);e.story.render(stage,10,true);e.motion.matches=true;e.motion.change();check(e.node.dataset.phase,final[stage],'Changing reduced-motion preference settles');
 e.probes.forEach(img=>img.events.get('error')?.());e.node.querySelectorAll('img').forEach(img=>img.events.get('error')?.());
 e.story.render(stage,4,true);check(e.node.dataset.count,'4','Missing image never blocks progress');
}
check([...source.matchAll(/assets\/story\/enchant-[a-z0-9-]+\.webp/g)].length,4,'Four generated bitmap assets are referenced');
check(source.includes("const MESSAGE = '你就是那个天选魔法师'"),true,'Exact requested ten-character sentence');
const css=fs.readFileSync(path.join(__dirname,'../enchantment-room-story.css'),'utf8');
check(css.includes('.enc-finished[data-stage=sprites] .enc-captive-sprites'),true,'Release ending explicitly empties cage');
check(css.includes('enc-cage-door-open'),true,'Release opens actual cage door');
check(css.includes('enc-release'),true,'Release sends ten sprites outside');
console.log('enchantment-room-story: '+assertions+' checks passed; ten runes, one-capture-per-step, exact letter text, automatic endings, refresh/reduced/hidden/error containment.');
