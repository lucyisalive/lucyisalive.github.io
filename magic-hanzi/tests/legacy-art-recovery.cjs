'use strict';
// Use real image events in an isolated browser; no family browser or saved data.
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),path=require('node:path'),os=require('node:os'),http=require('node:http'),{spawn}=require('node:child_process');
const ROOT=path.resolve(__dirname,'..');
const chrome=[process.env.CHROME_BIN,'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium','/usr/bin/chromium-browser'].find(f=>f&&fs.existsSync(f));
const scripts=['goose-story','elves-story','rose-bagua-story','seed-planet-story','tomb-pirate-story'];
const fixture='<!doctype html><html><body>'+scripts.map(n=>'<script src="/'+n+'.js"></script>').join('')+`<script>
window.createdImages=[];
const originalCreate=document.createElement.bind(document);
document.createElement=function(tag,...rest){const node=originalCreate(tag,...rest);if(tag==='img')createdImages.push(node);return node;};
window.modules=[HanziGooseStory,HanziElvesStory,HanziRoseBaguaStory,HanziSeedPlanetStory,HanziTombPirateStory].map(m=>m.create({document}));
window.artImages=[...new Set([...document.images,...createdImages])];
window.originalSources=new Map(artImages.map(image=>[image,image.src]));
window.detachedProbes=artImages.filter(image=>!image.isConnected);
window.recoverAcrossModules=(source,replacement)=>modules.reduce((total,module)=>total+(module.artRecovered?.(source,replacement)?1:0),0);
window.sceneNodes=[...document.querySelectorAll('.story-goose,.story-elves,.story-rose,.story-bagua,.story-seed,.story-tomb-pirate')];
window.readyClasses=[['.story-elves','has-base-art'],['.story-elves','has-clothing-art'],['.story-elves','has-awake-art'],['.story-elves','has-sneak-art'],['.story-rose','has-awake-art'],['.story-rose','has-bloom-art'],['.story-rose','has-leaf-art'],['.story-seed','has-doll-art'],['.story-seed','has-planet-art'],['.story-seed','has-ground-art'],['.story-seed','has-halves-art']];
window.readyStates=()=>readyClasses.map(([selector,name])=>document.querySelector(selector).classList.contains(name));
window.successSource=index=>'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="rgb('+(index%255)+',90,80)"/></svg>');
window.imageSuccess=(image,index)=>new Promise((resolve,reject)=>{image.addEventListener('load',resolve,{once:true});image.addEventListener('error',reject,{once:true});image.src=successSource(index);});
window.imageFailure=(image,index)=>new Promise(resolve=>{image.addEventListener('error',resolve,{once:true});image.src='/failure-'+index+'.webp';});
window.fixtureReady=true;
</script></body></html>`;
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,label){const end=Date.now()+30000;while(Date.now()<end){const result=await fn();if(result)return result;await pause(30);}throw Error('Timeout '+label);}
(async()=>{
 assert.ok(chrome,'Chrome required for real legacy image event regression');
 const profile=await fsp.mkdtemp(path.join(os.tmpdir(),'hanzi-legacy-art-'));
 const server=http.createServer(async(req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname;
  if(pathname==='/'){res.setHeader('Content-Type','text/html;charset=utf-8');res.end(fixture);return;}
  const script=scripts.find(name=>pathname==='/'+name+'.js');
  if(script){res.setHeader('Content-Type','text/javascript');res.end(await fsp.readFile(path.join(ROOT,script+'.js')));return;}
  res.writeHead(503,{'Cache-Control':'no-store'});res.end('deliberate artwork failure');
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const proc=spawn(chrome,['--headless=new','--no-sandbox','--disable-background-networking','--no-first-run','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});let socket;
 try{
  const port=await until(async()=>{try{return(await fsp.readFile(path.join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0];}catch(_){return false;}},'isolated Chrome');
  const tabs=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();
  socket=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
  await new Promise((r,j)=>{socket.addEventListener('open',r,{once:true});socket.addEventListener('error',j,{once:true});});
  let serial=0;const pending=new Map();socket.addEventListener('message',event=>{const m=JSON.parse(event.data),p=pending.get(m.id);if(p){pending.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);}});
  const send=(method,params={})=>new Promise((resolve,reject)=>{pending.set(++serial,{resolve,reject});socket.send(JSON.stringify({id:serial,method,params}));});
  const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
  await send('Page.enable');await send('Runtime.enable');
  await send('Page.navigate',{url:'http://127.0.0.1:'+server.address().port});
  await until(()=>evaluate('Boolean(window.fixtureReady)&&artImages.length>10&&artImages.every(image=>image.complete&&!image.naturalWidth&&image.hidden)'),'all initial image failures');
  const initial=await evaluate('({count:artImages.length,detached:artImages.filter(image=>!image.isConnected).length,classes:readyStates()})');
  assert.ok(initial.detached>=5,'Detached atlas probes are exercised');
  assert.ok(initial.classes.every(value=>!value),'Existing readiness classes clear on failure');
  const invalidLoad=await evaluate('artImages.forEach(image=>image.dispatchEvent(new Event("load")));artImages.every(image=>image.hidden)');
  assert.equal(invalidLoad,true,'A load signal without real pixels cannot unhide broken artwork');
  const noMatch=await evaluate('detachedProbes.map(image=>recoverAcrossModules(originalSources.get(image)+"?not-the-same-resource=1",successSource(77)))');
  assert.ok(noMatch.every(value=>value===0),'Recovery matches complete normalized URLs, including query strings');
  let callbackState=await evaluate('({matches:detachedProbes.map((image,index)=>recoverAcrossModules(new URL(originalSources.get(image)).pathname.slice(1),"/probe-retry-failed-"+index+".webp?retry=1")),classes:readyStates()})');
  assert.ok(callbackState.matches.every(value=>value===1),'Relative original URLs match exactly one owning module');
  await until(()=>evaluate('detachedProbes.every(image=>image.complete&&!image.naturalWidth&&image.hidden)'),'failed public probe replacement');
  assert.equal(await evaluate('readyStates().every(value=>!value)'),true,'Failed public replacements do not claim artwork is ready');
  callbackState=await evaluate('({matches:detachedProbes.map((image,index)=>recoverAcrossModules(image.src,successSource(index+30))),classes:readyStates()})');
  assert.ok(callbackState.matches.every(value=>value===1),'Current retried URLs also match registered probes');
  assert.ok(callbackState.classes.every(value=>!value),'Public callback itself does not force readiness before a real load');
  await until(()=>evaluate('detachedProbes.every(image=>image.complete&&image.naturalWidth>0&&!image.hidden)'),'successful public probe replacement');
  assert.equal(await evaluate('[3,5,6,7,10].every(index=>readyStates()[index])'),true,'All five detached readiness classes recover through the public callback');
  callbackState=await evaluate('detachedProbes.map((image,index)=>recoverAcrossModules(originalSources.get(image),"/probe-retry-again-"+index+".webp"))');
  assert.ok(callbackState.every(value=>value===1),'Registered original URLs remain matchable after successful replacements');
  await until(()=>evaluate('detachedProbes.every(image=>image.complete&&!image.naturalWidth&&image.hidden)'),'second public probe failure');
  await evaluate('detachedProbes.forEach((image,index)=>recoverAcrossModules(originalSources.get(image),successSource(index+60)))');
  await until(()=>evaluate('detachedProbes.every(image=>image.complete&&image.naturalWidth>0&&!image.hidden)'),'second public probe recovery');
  await evaluate('Promise.all(artImages.map(imageSuccess)).then(()=>true)');
  let state=await evaluate('({restored:artImages.every(image=>!image.hidden&&image.naturalWidth>0),classes:readyStates(),scenes:sceneNodes.every(scene=>scene.hidden)})');
  assert.equal(state.restored,true,'The same failed image nodes become visible after genuine load');
  assert.ok(state.classes.every(Boolean),'All 11 original watch/readiness classes recover');
  assert.equal(state.scenes,true,'Artwork recovery does not select or unhide a story scene');
  await evaluate('artImages.forEach(image=>image.hidden=true);Promise.all(artImages.map(imageFailure)).then(()=>true)');
  assert.equal(await evaluate('artImages.every(image=>image.hidden)&&readyStates().every(value=>!value)'),true,'Pre-existing hidden state and failed readiness retained');
  await evaluate('Promise.all(artImages.map((image,index)=>imageSuccess(image,index+50))).then(()=>true)');
  state=await evaluate('({hidden:artImages.every(image=>image.hidden),classes:readyStates()})');
  assert.equal(state.hidden,true,'Loads do not undo a hidden state that preceded the error');
  assert.ok(state.classes.every(Boolean),'Detached and watched images update readiness even while intentionally hidden');
  await evaluate('artImages.forEach(image=>image.hidden=false);Promise.all(artImages.map((image,index)=>imageFailure(image,index+100))).then(()=>true)');
  await evaluate('Promise.all(artImages.map((image,index)=>imageSuccess(image,index+100))).then(()=>true)');
  assert.equal(await evaluate('artImages.every(image=>!image.hidden)&&readyStates().every(Boolean)'),true,'A second failure and same-node retry recovers again');
  const stale=await evaluate('sceneNodes.forEach(scene=>scene.remove());detachedProbes.map(image=>{const before=image.src;return{matches:recoverAcrossModules(originalSources.get(image),successSource(200)),unchanged:image.src===before};})');
  assert.ok(stale.every(value=>value.matches===0&&value.unchanged),'Removed story instances ignore stale recovery callbacks');
  console.log('legacy-art-recovery: passed for '+initial.count+' real image nodes, '+initial.detached+' detached probes, 11 readiness classes, exact public recovery callbacks and removed-instance protection across five legacy modules.');
 }finally{
  socket?.close();proc.kill('SIGTERM');
  await new Promise(r=>{if(proc.exitCode!==null||proc.signalCode!==null)return r();proc.once('exit',r);setTimeout(r,2000).unref();});
  server.closeAllConnections?.();await new Promise(r=>server.close(r));
  await fsp.rm(profile,{recursive:true,force:true,maxRetries:8,retryDelay:100});
 }
})().catch(error=>{console.error(error);process.exitCode=1;});
