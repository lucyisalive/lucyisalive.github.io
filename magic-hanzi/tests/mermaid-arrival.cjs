'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
let fixture=fs.readFileSync(path.join(__dirname,'feedback-module.cjs'),'utf8');
const end=fixture.indexOf('\n(async()=>{');assert.ok(end>0);fixture=fixture.slice(0,end);
assert.ok(fixture.includes('assetReject=false}={})'));
fixture=fixture.replace('assetReject=false}={})','assetReject=false,decodeWait=false,decodeReject=false}={})');
fixture=fixture.replace('assetReplies=[],decodes=[];','assetReplies=[],decodes=[],decodeReplies=[];');
const decode="decodeAudioData(bytes){decodes.push(bytes);return Promise.resolve({duration:1.834422,kind:'fairy'});}";
assert.ok(fixture.includes(decode));
fixture=fixture.replace(decode,"decodeAudioData(bytes){decodes.push(bytes);if(decodeReject)return Promise.reject(Error('decode unavailable'));const buffer={duration:6,kind:'mermaid'};return decodeWait?new Promise(resolve=>decodeReplies.push(()=>resolve(buffer))):Promise.resolve(buffer);}");
fixture=fixture.replace('deliverAssets(){','deliverDecodes(){decodeReplies.splice(0).forEach(resolve=>resolve());},deliverAssets(){');
const {environment}=new Function('require','__dirname',fixture+'\nreturn {environment};')(require,__dirname);
const flush=async()=>{for(let i=0;i<30;i++)await Promise.resolve();};
const sources=e=>e.bufferSources.filter(x=>x.buffer?.kind==='mermaid');
async function ready(options){
 const e=environment(options);await e.api.unlock();
 e.track=e.api.createStoryAudio();e.track.render('sea',0,false);await flush();return e;
}
function complete(e){e.track.render('sea',10,true);e.advance(400);}
function wavSeconds(wav){
 assert.equal(wav.subarray(0,4).toString(),'RIFF');assert.equal(wav.subarray(8,12).toString(),'WAVE');
 let rate=null,bytes=null;
 for(let i=12;i+8<=wav.length;){const size=wav.readUInt32LE(i+4),kind=wav.subarray(i,i+4).toString();
  if(kind==='fmt '){assert.ok(size>=16);rate=wav.readUInt32LE(i+16);}
  if(kind==='data')bytes=size;
  i+=8+size+(size%2);
 }
 assert.ok(rate>0&&bytes>0,'Bundled arrival is a nonempty decodable WAV');return bytes/rate;
}
async function run({checkAsset=true}={}){
 const cold=environment(),coldTrack=cold.api.createStoryAudio();coldTrack.render('sea',0,false);await flush();
 assert.equal(cold.contexts.length,0,'Visiting sea only fetches bytes, never creates an audio context');
 assert.equal(cold.assetFetches.length,1);assert.match(cold.assetFetches[0],/mermaid-arrival-v2\.wav$/);
 await cold.api.unlock();coldTrack.render('sea',0,false);await flush();coldTrack.render('sea',1,false);await flush();
 assert.equal(cold.contexts.length,1);assert.equal(cold.assetFetches.length,1);assert.equal(cold.decodes.length,1,'Reuse decoded audio in the shared grading context');
 const e=await ready();e.api.playCorrect();const grading=e.oscillators.slice();
 complete(e);await flush();assert.equal(sources(e).length,1,'The tenth note starts one bundled original cue');
 const clip=sources(e)[0];assert.equal(clip.loop,undefined,'The arrival is a one-shot, never a music loop');
 assert.ok(clip.began>=.62&&clip.stops[0]<6.7,'The six-second cue follows the correct chime and ends naturally');
 const arrivalGain=e.gains.find(g=>g.gain.ramps.some(r=>r.value===.9));assert.ok(arrivalGain);
 assert.ok(arrivalGain.gain.ramps.some(r=>r.value===.0001&&r.at>=6.6),'A bounded fade retains the natural tail');
 assert.ok(grading.every(n=>n.stops.length===1),'Arrival preserves ordinary correct chimes');
 e.track.render('sea',10,true);e.track.render('sea',10,false);e.advance(1000);await flush();
 assert.equal(sources(e).length,1,'Repeated renders never duplicate the finale');
 e.track.reset();assert.equal(clip.stops.length,2);assert.ok(clip.stops[1]-e.contexts[0].currentTime<=.086,'Scene reset fades promptly');
 assert.ok(grading.every(n=>n.stops.length===1),'Scene-only reset preserves grading chimes');
 const restored=await ready();restored.track.render('sea',10,false);restored.advance(10000);await flush();
 assert.equal(sources(restored).length,0,'Restoring an already completed scene never plays the cue');
 const early=await ready();early.track.render('sea',10,true);early.track.exit();early.advance(2000);await flush();
 assert.equal(sources(early).length,0,'Leaving before the 400ms callback cancels the pending finale');
 const exit=await ready();complete(exit);await flush();const exiting=sources(exit)[0];exit.track.exit();
 assert.equal(exiting.stops.length,2,'Floating out of the sea fades the active cue');
 const changed=await ready();complete(changed);await flush();changed.track.render('tomb',0,false);
 assert.equal(sources(changed)[0].stops.length,2,'Switching stages cancels the cue');
 for(const mode of ['reset','muted','hidden','exit']){
  const late=await ready({assetWait:true});complete(late);await flush();
  if(mode==='reset')late.track.reset();
  if(mode==='muted'){late.api.setMuted(true);late.api.setMuted(false);}
  if(mode==='hidden'){late.document.hidden=true;late.document.listeners.visibilitychange[0]();}
  if(mode==='exit')late.track.exit();
  late.deliverAssets();await flush();assert.equal(sources(late).length,0,mode+' cancels a pending download/decode');
 }
 const slow=await ready({assetWait:true});complete(slow);await flush();slow.advance(600);slow.deliverAssets();await flush();
 assert.equal(sources(slow).length,0,'A late download is not replayed after its arrival moment');
 const slowDecode=await ready({decodeWait:true});complete(slowDecode);await flush();slowDecode.advance(600);slowDecode.deliverDecodes();await flush();
 assert.equal(sources(slowDecode).length,0,'A late decode is not replayed after its arrival moment');
 const resume=environment({resumeLater:true});const unlocking=resume.api.unlock();resume.track=resume.api.createStoryAudio();
 resume.track.render('sea',0,false);await flush();complete(resume);await flush();assert.equal(sources(resume).length,0);
 resume.advance(120);resume.contexts[0].finishResume();await unlocking;await flush();
 assert.equal(sources(resume).length,1,'One bounded request survives a short iPad resume');
 for(const mode of ['muted','hidden','reset']){
  const active=await ready();complete(active);await flush();
  if(mode==='muted')active.api.setMuted(true);
  if(mode==='reset')active.api.reset();
  if(mode==='hidden'){active.document.hidden=true;active.document.listeners.visibilitychange[0]();}
  assert.equal(sources(active)[0].stops.length,2,mode+' stops an active clip');
 }
 for(const mode of ['assetReject','decodeReject']){
  const missing=await ready({[mode]:true});complete(missing);await flush();assert.equal(sources(missing).length,0);
  const before=missing.oscillators.length;missing.api.playCorrect();assert.equal(missing.oscillators.length-before,6,'Missing optional cue leaves grading sounds available');
 }
 const locked=environment();assert.equal(locked.api.playStoryCue('mermaid',10),0);assert.equal(locked.contexts.length,0);
 const silent=await ready({audio:false});complete(silent);await flush();assert.equal(sources(silent).length,0);
 if(checkAsset){
  const asset=fs.readFileSync(path.join(__dirname,'../assets/story/mermaid-arrival-v2.wav'));
  const duration=wavSeconds(asset);assert.ok(duration>=4&&duration<=6.2,'Bundled arrival remains a short four-to-six-second cue');
  const offline=fs.readFileSync(path.join(__dirname,'../tools/build-offline-preview.cjs'),'utf8');assert.match(offline,/'assets\/story\/mermaid-arrival-v2\.wav'/);
 }
 console.log('Mermaid arrival: bundled finite cue, shared context, preload/decode, one-shot finale, silent restore, bounded late load, exit/reset/mute/hidden cancellation and optional-failure safety passed.');
}
module.exports=run;
if(require.main===module)run({checkAsset:!process.argv.includes('--logic-only')}).catch(e=>{console.error(e);process.exitCode=1;});
