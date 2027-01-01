'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
let fixture=fs.readFileSync(path.join(__dirname,'feedback-module.cjs'),'utf8');
const end=fixture.indexOf('\n(async()=>{');assert.ok(end>0);fixture=fixture.slice(0,end);
fixture=fixture.replace('  createBuffer(){','  createBiquadFilter(){return {type:"",frequency:new Param(),Q:new Param(),connect(){},disconnect(){}};}\n  createBuffer(channels,length=1){');
fixture=fixture.replace('   return {};','   return {duration:length/44100,getChannelData(){return new Float32Array(length)}};');
const {environment}=new Function('require','__dirname',fixture+'\nreturn {environment};')(require,__dirname);
const names=['herbs','stars','giant','bridge','train','tomb','sea','dunes','library','ice','armor','beans','rose','bagua','goose','clockbird','elves','zoo','butterfly','laser','arrows','map','pirate','seed','transfigure','sprites','letter','hearth','store','pegasus','sword','eagle'];
async function run(){
 const cold=environment(),silent=environment({audio:false});
 assert.deepEqual(Object.keys(cold.api.storyAudioCatalog),names);
 for(const key of names){const track=cold.api.createStoryAudio();track.render(key,1,true);track.render(key,10,true);track.exit();track.reset();}
 assert.equal(cold.contexts.length,0,'Scene requests never create or unlock a context on their own');
 silent.api.createStoryAudio().render('sprites',10,true);
 const e=environment();await e.api.unlock();
 const kinds=new Set(Object.values(e.api.storyAudioCatalog).flatMap(x=>x.slice(0,2)));
 for(const kind of kinds){
  if(kind==='mermaid')continue; // Its finite bundled cue has separate async and six-second checks below.
  e.api.reset();const prior=e.oscillators.length,before=e.bufferSources.length,start=e.contexts[0].currentTime;
  assert.equal(e.api.playStoryCue(kind,8),3000,kind);
  const nodes=e.oscillators.slice(prior).concat(e.bufferSources.slice(before));assert.ok(nodes.length>0,kind+' has actual sources');
  assert.ok(nodes.every(n=>n.began>=start+.2&&n.stops[0]<=start+3.1),kind+' is bounded, after grading chime');
  e.api.stopStoryAudio();assert.ok(nodes.every(n=>n.stops.length===2),kind+' is cancellable');
 }
 await require('./mermaid-arrival.cjs')({checkAsset:!process.argv.includes('--logic-only')});
 e.api.reset();e.api.playCorrect();const grading=e.oscillators.slice(-6);const track=e.api.createStoryAudio();
 track.render('herbs',0,false);track.render('herbs',1,true);const n=e.oscillators.length,b=e.bufferSources.length;
 track.render('herbs',1,true);assert.equal(e.oscillators.length,n);assert.equal(e.bufferSources.length,b,'Same progress never duplicates feedback');
 track.reset();assert.ok(grading.every(n=>n.stops.length===1),'Scene cancellation preserves grading audio');
 track.render('letter',10,false);e.advance(10000);assert.equal(e.oscillators.length,n,'Refresh of completed scene stays silent');
 track.render('letter',0,false);track.render('letter',10,true);const during=e.oscillators.length;track.reset();e.advance(10000);
 assert.equal(e.oscillators.length,during,'Departure cancels delayed ending');
 for(const key of ['butterfly','seed']){
  track.reset();track.render(key,0,false);track.render(key,10,true);const before=e.oscillators.length;track.exit();const after=e.oscillators.length;track.exit();assert.equal(e.oscillators.length,after,'Interactive result fires only once');assert.ok(after>before);
 }
 track.reset();e.api.setMuted(true);const before=e.oscillators.length;e.api.playStoryCue('extract');track.render('sword',10,true);e.advance(10000);assert.equal(e.oscillators.length,before);
 e.api.setMuted(false);e.document.hidden=true;assert.equal(e.api.playStoryCue('transform'),0);e.document.hidden=false;
 track.reset();track.render('beans',10,true);e.document.hidden=true;e.document.listeners.visibilitychange[0]();e.advance(15000);assert.equal(e.contexts[0].closeCalls,1);
 const suspended=environment({resumeLater:true}),resume=suspended.api.unlock();assert.equal(suspended.api.playStoryCue('key'),0);suspended.contexts[0].finishResume();await resume;assert.equal(suspended.oscillators.length,0,'Suspended requests do not play unexpectedly later');
 console.log(`32 stages, ${kinds.size} finite event cues: shared context, actual sources, no loop, deduplication, silent restoration, independent cancellation, mute/hidden/gesture safety passed.`);
}
run().catch(e=>{console.error(e);process.exitCode=1;});
