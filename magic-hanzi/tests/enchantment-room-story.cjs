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
check([...source.matchAll(/assets\/story\/enchant-[a-z0-9-]+\.webp/g)].length,8,'Eight generated bitmap assets are referenced');
check(source.includes("const MESSAGE = '你就是那个天选魔法师'"),true,'Exact requested ten-character sentence');
const css=fs.readFileSync(path.join(__dirname,'../enchantment-room-story.css'),'utf8');
check(css.includes('.enc-finished[data-stage=sprites] .enc-captive-sprites'),true,'Release ending explicitly empties cage');
check(css.includes('enc-cage-door-open'),true,'Release opens actual cage door');
check(css.includes('enc-release'),true,'Release sends ten sprites outside');
check(source.includes('<svg class="enc-cage-bars"'),false,'The crude vector cage is removed');
check(source.includes('enc-potion-neck'),false,'The vector bottle is removed');
check(source.includes('enc-cage-art-open'),true,'Open outward-facing cage uses actual painted raster art');
check(source.includes('enchant-letter-calligraphy-v2.webp'),true,'Letter uses real handwritten brush strokes');
const drop=fixture();drop.story.render('letter',0,false);drop.story.render('letter',1,true);
check(drop.node.dataset.dropContact,'waiting','Ink stays hidden while painted bottle tilts');
drop.advance(549);check(drop.node.classList.contains('enc-drop-active'),false,'No drop appears before reaching pouring pose');
drop.advance(1);check(drop.node.dataset.dropContact,'falling','Drop is emitted from measured painted mouth');
drop.advance(649);check(drop.node.dataset.dropContact,'falling','No contact effect until droplet reaches paper');
drop.advance(1);check(drop.node.dataset.dropContact,'paper','Paper contact starts ripple and timed ink emergence');
drop.story.render('letter',2,true);drop.advance(550);check(drop.node.dataset.dropContact,'falling','A new response starts a fresh measured drop');
drop.story.render('herbs',0,false);drop.advance(6000);check(drop.timers.size,0,'Leaving the scene cancels outstanding drops');
const capture=fixture();capture.story.render('sprites',0,false);capture.story.render('sprites',1,true);
check(capture.node.dataset.capturePhase,'opening','Capture begins by opening the actual side door');
capture.advance(300);check(capture.node.dataset.capturePhase,'routing','Only after door opens does the fairy approach it');
capture.advance(1200);check(capture.node.dataset.capturePhase,'approaching','Fairy approaches the cage from outside');
capture.advance(350);check(capture.node.dataset.capturePhase,'entering','Entry occurs at the door after approach');
capture.advance(350);check(capture.node.dataset.capturePhase,'closing','Door closes after fairy enters');
capture.advance(250);check(capture.node.dataset.capturePhase,'closed','Completed capture ends with door shut');
check(capture.timers.size,0,'Capture leaves no latent callbacks');
check(source.includes('enc-transformation'),false,'Coarse solid light-ball markup is removed');
console.log('enchantment-room-story: '+assertions+' checks passed; ten runes, one-capture-per-step, exact letter text, automatic endings, refresh/reduced/hidden/error containment.');

// Run this with an isolated real-browser page that exposes the scene-only
// enchantTest fixture. Samples real CSS animation frames, not end-state posters.
async function verifyReleaseLayer(page){
 const samples=await page.evaluate(`(async()=>{
  const story=window.enchantTest;if(!story)throw Error('Scene-only isolated fixture required');
  story.render('sprites',9,false);story.render('sprites',10,true);
  await new Promise(requestAnimationFrame);
  const scene=story.element,wrapper=scene.querySelector('.enc-release-flock');
  scene.getAnimations({subtree:true}).forEach(animation=>{animation.pause();animation.currentTime=5000;});
  const released=Array.from(scene.querySelectorAll('.enc-released-sprite'));
  released.forEach(sprite=>sprite.getAnimations().forEach(animation=>{animation.currentTime=0;}));
  const sprite=released[0],animation=sprite.getAnimations().find(a=>a.animationName==='enc-release');
  if(!animation)throw Error('Actual release animation is missing');
  const timing=animation.effect.getTiming(),result=[];
  for(const progress of [.12,.20,.24,.26,.28,.30,.309,.311,.312]){
   animation.currentTime=timing.delay+timing.duration*progress;
   await new Promise(requestAnimationFrame);
   const frame=scene.querySelector('.enc-frame').getBoundingClientRect(),box=sprite.getBoundingClientRect();
   const style=getComputedStyle(sprite),parent=getComputedStyle(wrapper),cage=getComputedStyle(scene.querySelector('.enc-cage-journey'));
   result.push({progress,left:(box.left-frame.left)/frame.width,opacity:Number(style.opacity),layer:Number(style.zIndex),cageLayer:Number(cage.zIndex),wrapperLayer:parent.zIndex,wrapperOpacity:parent.opacity,wrapperTransform:parent.transform,wrapperFilter:parent.filter});
  }
  story.resetExit();return result;
 })()`);
 assert.equal(samples.length,9);
 for(const sample of samples){
  assert.equal(sample.wrapperLayer,'auto','Release wrapper must not trap sprites in a foreground stacking context');
  assert.equal(sample.wrapperOpacity,'1');assert.equal(sample.wrapperTransform,'none');assert.equal(sample.wrapperFilter,'none');
  assert(sample.opacity>.95,'Sample is an actually visible release frame');
  if(sample.left<.84)assert(sample.layer<sample.cageLayer,'Every sampled frame inside right door plane must stay behind cage bars');
  if(sample.layer>sample.cageLayer)assert(sample.left>.84,'No foreground frame is allowed before crossing the doorway');
 }
 assert(samples[0].left<.84,'First visible sprite is still inside the door plane');
 assert(samples[0].layer<samples[0].cageLayer,'First visible sprite must be occluded by real cage bars');
 const before=samples.filter(sample=>sample.left<.84).at(-1),after=samples.find(sample=>sample.layer>sample.cageLayer);
 assert(before,'The actual frame sweep samples an inside-door position');
 assert(before.layer<before.cageLayer,'Last sampled inside-door frame stays behind bars');
 assert(after,'The frame sweep includes the handoff beyond the door');
 assert(after.left>.84,'Foreground handoff occurs only beyond the right doorway');
 return {passed:true,samples};
}
async function verifyPotionGravity(page){
 const physics=await page.evaluate(`(async()=>{
  const story=window.enchantTest;if(!story)throw Error('Scene-only isolated fixture required');
  story.render('letter',0,false);story.render('letter',1,true);
  await new Promise(resolve=>setTimeout(resolve,680));
  const scene=story.element,bottle=scene.querySelector('.enc-potion'),mouth=scene.querySelector('.enc-potion-mouth');
  const liquid=document.createElement('i');Object.assign(liquid.style,{position:'absolute',left:'50%',top:'75%',width:'1px',height:'1px',opacity:'0'});bottle.appendChild(liquid);
  const f=scene.querySelector('.enc-frame').getBoundingClientRect(),m=mouth.getBoundingClientRect(),l=liquid.getBoundingClientRect();
  const matrix=new DOMMatrixReadOnly(getComputedStyle(bottle).transform),angle=Math.atan2(matrix.b,matrix.a)*180/Math.PI;
  const x=parseFloat(scene.style.getPropertyValue('--drop-x'))/100*f.width+f.left,y=parseFloat(scene.style.getPropertyValue('--drop-y'))/100*f.height+f.top;
  const result={angle,mouthY:(m.top+m.height/2-f.top)/f.height,liquidY:(l.top+l.height/2-f.top)/f.height,paperY:.56,dropPhase:scene.dataset.dropContact,originDistance:Math.hypot(x-(m.left+m.width/2),y-(m.top+m.height/2))};
  liquid.remove();return result;
 })()`);
 assert(physics.angle>90&&physics.angle<130,'Bottle neck must point down while pouring');
 assert(physics.mouthY>physics.liquidY,'Open mouth must be lower than liquid, so gravity can actually pour');
 assert(physics.mouthY<physics.paperY,'Drop must still fall down from mouth to paper');
 assert.equal(physics.dropPhase,'falling');assert(physics.originDistance<4,'Drop begins at actual downward mouth');
 return {passed:true,...physics};
}
async function verifyCaptureDoor(page){
 const samples=await page.evaluate(`(async()=>{
  const story=window.enchantTest;if(!story)throw Error('Scene-only isolated fixture required');
  story.render('sprites',0,false);story.render('sprites',1,true);await new Promise(requestAnimationFrame);
  const scene=story.element,animations=scene.getAnimations({subtree:true});animations.forEach(a=>a.pause());
  const results=[];
  for(const ms of [0,250,550,1128,1536,1848,1853,2184,2390]){
   animations.forEach(a=>{a.currentTime=ms;});await new Promise(requestAnimationFrame);
   const f=scene.querySelector('.enc-frame').getBoundingClientRect(),flyer=scene.querySelector('.enc-catch-travel .enc-sprite'),b=flyer.getBoundingClientRect();
   const layer=getComputedStyle(flyer),cage=getComputedStyle(scene.querySelector('.enc-cage-journey'));
   results.push({ms,x:(b.left+b.width/2-f.left)/f.width,y:(b.top+b.height/2-f.top)/f.height,flyerOpacity:Number(layer.opacity),layer:Number(layer.zIndex),cageLayer:Number(cage.zIndex),doorOpen:Number(getComputedStyle(scene.querySelector('.enc-cage-art-open')).opacity),doorClosed:Number(getComputedStyle(scene.querySelector('.enc-cage-art-closed')).opacity),captiveOpacity:Number(getComputedStyle(scene.querySelector('.enc-captive-sprites .enc-arriving')).opacity)});
  }
  story.resetExit();return results;
 })()`);
 assert(samples[0].doorClosed>.95,'Capture starts with the actual door closed');
 assert(samples[1].doorOpen>.95,'Door opens before approach');
 const outside=samples.find(s=>s.ms===1536),atDoor=samples.find(s=>s.ms===1848),inside=samples.find(s=>s.ms===1853),closed=samples.at(-1);
 assert(outside.x>.77&&outside.doorOpen>.95,'Fairy approaches from the real door exterior');
 assert(Math.abs(atDoor.x-.70)<.002&&Math.abs(atDoor.y-.53)<.002,'Fairy actually passes the calibrated transparent right-side doorway');
 assert(atDoor.layer>atDoor.cageLayer,'Outside entry remains in front until door crossing');
 assert(inside.layer<inside.cageLayer,'Entered fairy is occluded by real bars');
 assert(closed.flyerOpacity<.05&&closed.captiveOpacity>.95,'Entry reaches captive slot without duplication');
 assert(closed.doorClosed>.95&&closed.doorOpen<.05,'Door shuts after entry');
 return{passed:true,samples};
}
module.exports={verifyReleaseLayer,verifyPotionGravity,verifyCaptureDoor};
