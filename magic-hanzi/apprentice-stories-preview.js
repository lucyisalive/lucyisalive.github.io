(function(window){
 'use strict';
const storyAudio=window.HanziGameFeedback?.createStoryAudio?.();
 const doc=window.document,get=id=>doc.getElementById(id);
 const keys=['transfigure','sprites','letter','hearth','store','pegasus','sword','eagle'];
 const stories=window.HanziStoryStages;
 const modules=[window.HanziEnchantmentRoomStory,window.HanziCastleSecretsStory,window.HanziSkySummonsStory].map(module=>module.create({document:doc}));
 const selector=get('apprenticeStage');
 selector.innerHTML=keys.map(key=>`<option value="${key}">${stories[key].number} · ${stories[key].title}</option>`).join('');
 let stage='transfigure',passes=0,timer=null,endingTimer=null,playing=false;
 function cancel(){window.clearTimeout(timer);window.clearTimeout(endingTimer);timer=endingTimer=null;playing=false;get('apprenticePlay').textContent='播放整关';}
 function copy(){
  const story=stories[stage];get('apprenticeTitle').textContent=story.title;get('apprenticeDescription').textContent=story.task;
  get('apprenticeCount').textContent=`通过 ${passes} / 20 个字 · ${Math.floor(passes/2)} / 10 ${story.unit}`;
  get('apprenticeStep').disabled=passes>=20||playing;
  get('apprenticeStatus').textContent=passes>=20?story.demoFinished:passes%2?'再通过一个字，就能推进故事。':passes?story.reward:story.intro;
 }
 function render(animate=false){storyAudio?.render(stage,Math.floor(passes/2),animate);modules.forEach(module=>module.render(stage,Math.floor(passes/2),animate));copy();}
 function select(next){storyAudio?.reset();cancel();window.HanziGameFeedback?.reset();modules.forEach(module=>module.resetExit?.());stage=next;passes=0;selector.value=next;doc.body.dataset.herbStage=stage;render(false);}
 function step(){if(passes>=20)return;passes++;render(passes%2===0);}
 get('apprenticeStep').addEventListener('click',step);
 get('apprenticeReset').addEventListener('click',()=>select(stage));
 get('apprenticeEnd').addEventListener('click',()=>{cancel();window.HanziGameFeedback?.reset();storyAudio?.reset();modules.forEach(module=>module.resetExit?.());passes=20;render(false);});
 selector.addEventListener('change',()=>select(selector.value));
 get('apprenticePlay').addEventListener('click',()=>{
  if(playing){cancel();copy();return;}
  if(passes>=20)select(stage);
  playing=true;get('apprenticePlay').textContent='暂停播放';copy();
  function tick(){
   if(!playing)return;
   passes=Math.min(20,passes+(passes%2?1:2));render(true);
   if(passes>=20){playing=false;get('apprenticePlay').textContent='播放整关';copy();return;}
   timer=window.setTimeout(tick,stories[stage].interval);
  }
  timer=window.setTimeout(tick,300);
 });
 doc.addEventListener('visibilitychange',()=>{if(doc.hidden){cancel();if(passes===20)render(false);copy();}});
 window.HanziApprenticePreview={select,show:(key,count,animate=false)=>{select(key);passes=Math.max(0,Math.min(20,Math.floor(count)));render(animate);},state:()=>({stage,passes,playing})};
 select(stage);
})(window);
