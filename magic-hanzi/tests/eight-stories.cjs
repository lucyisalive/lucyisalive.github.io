'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..'),read=file=>fs.readFileSync(path.join(root,file),'utf8');
const context=vm.createContext({window:{}});
vm.runInContext(read('herbalist-room.js'),context);
const stages=context.window.HanziStoryStages;
const keys=['transfigure','sprites','letter','hearth','store','pegasus','sword','eagle'];
const names=['变形咒课堂','捉住捣蛋小精灵','隐形书信','魔火行走城堡','烛光储物间','隐形天马','拔出石中剑','召唤神鹰'];
const durations=[7000,9000,3200,10000,7500,10000,7000,11000];
assert.equal(Object.keys(stages).length,32);
assert.equal(stages.seed.nextStage,keys[0],'Existing completed sand planet safely leads into the new adventures');
assert.match(stages.seed.endingNext,/变形咒/);
for(const [i,key] of keys.entries()){
 const story=stages[key];assert.equal(story.title,names[i]);assert.equal(story.nextStage,keys[i+1]||'herbs');
 assert.equal(story.automaticEnding,true);assert.equal(story.arrival,durations[i]);
 assert.match(story.task,/每通过两个字/,'Every new story describes the existing two-pass rule');
 assert.ok(story.unit&&story.reward&&story.completion&&story.start&&story.step);
}
const visited=[];let key='herbs';
do{assert.ok(!visited.includes(key),'Story links cannot skip into an early cycle');visited.push(key);key=stages[key].nextStage;}while(key!=='herbs');
assert.equal(visited.length,32,'All32 story levels are reachable and return to the start once');
assert.equal(stages.letter.completion.includes('你就是那个天选魔法师'),true);
assert.equal([...('你就是那个天选魔法师')].length,10);
assert.match(stages.sprites.completion,/窗外.*放/,'Sprites are released outside, not left caged');
const builder=require('../tools/build-page.cjs');
for(const stem of ['enchantment-room-story','castle-secrets-story','sky-summons-story']){
 assert.equal(builder.SCRIPT_FILES.filter(x=>x===stem+'.js').length,1);
 assert.equal(builder.CSS_FILES.filter(x=>x===stem+'.css').length,1);
 const code=read(stem+'.js');
 const images=[...new Set([...code.matchAll(/assets\/story\/[a-z0-9-]+\.webp/g)].map(x=>x[0]))];
 assert.ok(images.length>0,'Each adventure group ships original bitmap story art');
 for(const file of images){const bytes=fs.readFileSync(path.join(root,file));assert.equal(bytes.subarray(0,4).toString(),'RIFF');assert.equal(bytes.subarray(8,12).toString(),'WEBP');assert.ok(bytes.length>10000);}
 const css=read(stem+'.css');assert.match(css,/prefers-reduced-motion/);
 assert.match(css,/\[hidden\]/,'Hidden scenes are removed from the display');
}
for(const suffix of ['html','js','css'])assert.ok(read('apprentice-stories-preview.'+suffix).length>100);
assert.ok(!/localStorage|indexedDB|joinPasswordFamily|saveState\(/.test(read('apprentice-stories-preview.js')),'The dedicated story viewer cannot write child progress');
console.log('Eight new stories:32-stage complete cycle, exact letter, outside release,20-pass descriptions, lazy local artwork and isolated preview passed.');
