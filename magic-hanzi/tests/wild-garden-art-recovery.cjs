'use strict';
// Real canvas/image recovery in a disposable browser; no family storage.
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),path=require('node:path'),os=require('node:os'),http=require('node:http'),{spawn}=require('node:child_process');
const ROOT=path.resolve(__dirname,'..'),chrome=[process.env.CHROME_BIN,'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium','/usr/bin/chromium-browser'].find(file=>file&&fs.existsSync(file));
const material='/assets/story/butterfly-maze-materials-v2.webp',flower='/assets/story/fairy-disguise-flower-v1.webp';
const texture='<svg xmlns="http://www.w3.org/2000/svg" width="32" height="16"><rect width="16" height="16" fill="#306b32"/><rect x="16" width="16" height="16" fill="#8a6245"/></svg>';
const fixture='<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/wild-garden-story.css"></head><body class="has-herbalist" data-herb-stage="butterfly" data-herb-mode="demo"><script src="/wild-garden-story.js"></script><script>'+`
 window.createdImages=[];const originalCreate=document.createElement.bind(document);
 document.createElement=function(tag,...args){const node=originalCreate(tag,...args);if(tag==='img')createdImages.push(node);return node;};
 window.story=HanziWildGardenStory.create({document});story.render('butterfly',4,false);
 window.garden=document.querySelector('.story-butterfly');window.canvas=garden.querySelector('.wg-maze-canvas');window.flowerImage=garden.querySelector('.wg-flower img');
 window.probe=createdImages.find(image=>image.src.includes('butterfly-maze-materials-v2.webp'));window.originalMaterial=story.artSources('butterfly')[0];
 window.progress=()=>({count:garden.dataset.count,camera:garden.dataset.camera,x:canvas.dataset.x,z:canvas.dataset.z,yaw:canvas.dataset.yaw});
 window.pixels=()=>{const data=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;let opaque=0,colored=0;for(let n=0;n<data.length;n+=4){if(data[n+3])opaque++;if(data[n]||data[n+1]||data[n+2])colored++;}return{opaque,colored};};
 window.initialProgress=progress();window.fixtureReady=true;
`+'</script></body></html>';
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(fn,label){const end=Date.now()+30000;while(Date.now()<end){const result=await fn();if(result)return result;await pause(30);}throw Error('Timeout '+label);}
(async()=>{
 assert.ok(chrome,'Chrome required for actual canvas/image recovery');
 const held=[];let requests=0;
 const server=http.createServer(async(req,res)=>{
  requests++;const pathname=new URL(req.url,'http://localhost').pathname;
  res.setHeader('Cache-Control','no-store');
  if(pathname==='/'){res.setHeader('Content-Type','text/html;charset=utf-8');res.end(fixture);return;}
  if(['/wild-garden-story.js','/wild-garden-story.css'].includes(pathname)){res.setHeader('Content-Type',pathname.endsWith('.js')?'text/javascript':'text/css');res.end(await fsp.readFile(path.join(ROOT,pathname.slice(1))));return;}
  const success=()=>{if(res.destroyed)return;res.setHeader('Content-Type','image/svg+xml');res.end(texture);};
  if(pathname.startsWith('/held-')){held.push(success);return;}
  if(pathname===material||pathname===flower||pathname.startsWith('/failed-')){res.writeHead(503);res.end('deliberate image failure');return;}
  success();
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const profile=await fsp.mkdtemp(path.join(os.tmpdir(),'hanzi-wild-recovery-'));
 const proc=spawn(chrome,['--headless=new','--no-sandbox','--disable-background-networking','--no-first-run','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});let socket;
 try{
  const port=await until(async()=>{try{return(await fsp.readFile(path.join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0];}catch(_){return false;}},'isolated Chrome');
  const tabs=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();socket=new WebSocket(tabs.find(tab=>tab.type==='page').webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true});});
  let serial=0;const pending=new Map();socket.addEventListener('message',event=>{const message=JSON.parse(event.data),entry=pending.get(message.id);if(entry){pending.delete(message.id);clearTimeout(entry.timeout);message.error?entry.reject(Error(message.error.message)):entry.resolve(message.result);}});
  const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++serial,timeout=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout '+method));},30000);pending.set(id,{resolve,reject,timeout});socket.send(JSON.stringify({id,method,params}));});
  const evaluate=async expression=>{const result=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description||result.exceptionDetails.text);return result.result.value;};
  await send('Page.enable');await send('Runtime.enable');await send('Emulation.setDeviceMetricsOverride',{width:820,height:1180,deviceScaleFactor:1,mobile:true});
  await send('Page.navigate',{url:'http://127.0.0.1:'+server.address().port});
  await until(()=>evaluate('Boolean(window.fixtureReady)&&probe.complete&&!probe.naturalWidth&&canvas.style.display==="none"&&flowerImage.complete&&!flowerImage.naturalWidth&&flowerImage.hidden'),'initial private texture and flower failures');
  assert.equal(await evaluate('story.artSources("zoo").length'),0,'Other stage does not request private maze texture');
  assert.equal(await evaluate('story.artSources("butterfly").length'),1,'Butterfly stage exposes its private texture');
  assert.equal(await evaluate('pixels().opaque'),0,'Failed material has no rendered maze pixels');
  const untouched=await evaluate('(()=>{const before=probe.src;return{matched:story.artRecovered(originalMaterial+"?wrong=1","/healthy-maze.svg"),unchanged:probe.src===before};})()');
  assert.deepEqual(untouched,{matched:false,unchanged:true},'A different full URL cannot replace the private source');
  assert.equal(await evaluate('story.artRecovered(originalMaterial,"/failed-maze-retry.webp?__hanzi_art_retry=1")'),true,'Original relative source can be retried');
  await until(()=>evaluate('probe.complete&&!probe.naturalWidth&&probe.src.includes("failed-maze-retry")'),'failed replacement');
  assert.equal(await evaluate('canvas.style.display'), 'none','A failed replacement does not fake canvas readiness');
  assert.equal(await evaluate('story.artRecovered(probe.src,"/held-maze.svg?__hanzi_art_retry=2")'),true,'Current retry URL can be matched');
  await until(()=>held.length===1,'held replacement');
  assert.equal(await evaluate('canvas.style.display'),'none','Canvas remains hidden until genuine image pixels load');
  held.splice(0).forEach(release=>release());
  await until(()=>evaluate('canvas.style.display!=="none"&&pixels().opaque>1000&&pixels().colored>1000'),'actual maze pixels and display recovery');
  assert.equal(await evaluate('JSON.stringify(initialProgress)===JSON.stringify(progress())'),true,'Recovery redraws the same camera without changing progress');
  assert.equal(await evaluate('story.artRecovered(originalMaterial,"/failed-maze-second.webp")'),true,'Original source remains matchable after successful recovery');
  await until(()=>evaluate('probe.complete&&!probe.naturalWidth&&canvas.style.display==="none"'),'repeat material failure');
  assert.equal(await evaluate('story.artRecovered(originalMaterial,"/healthy-maze.svg?__hanzi_art_retry=3")'),true,'A later successful replacement can recover again');
  await until(()=>evaluate('canvas.style.display!=="none"&&pixels().colored>1000'),'second real redraw');
  await evaluate('flowerImage.src="/healthy-flower.svg"');
  await until(()=>evaluate('flowerImage.complete&&flowerImage.naturalWidth>0&&!flowerImage.hidden'),'same flower node recovery');
  assert.equal(await evaluate('JSON.stringify(initialProgress)===JSON.stringify(progress())'),true,'Flower recovery leaves count and camera unchanged');
  await evaluate('flowerImage.hidden=true;flowerImage.src="/failed-hidden-flower.webp"');
  await until(()=>evaluate('flowerImage.complete&&!flowerImage.naturalWidth'),'intentional hidden flower failure');
  await evaluate('flowerImage.src="/healthy-flower.svg?second=1"');
  await until(()=>evaluate('flowerImage.complete&&flowerImage.naturalWidth>0'),'intentional hidden flower reload');
  assert.equal(await evaluate('flowerImage.hidden'),true,'Successful load preserves pre-existing hidden state');
  await evaluate('story.artRecovered(originalMaterial,"/held-final-maze.svg");window.oldLoad=probe.onload;window.oldError=probe.onerror;flowerImage.src="/held-final-flower.svg"');
  await until(()=>held.length===2,'late requests before disposal');
  const beforeDispose=await evaluate('({display:canvas.style.display,draw:canvas.dataset.drawMs,camera:garden.dataset.camera,hidden:flowerImage.hidden})');
  await evaluate('story.destroy()');
  assert.equal(await evaluate('story.artSources("butterfly").length'),0,'Disposed module requests no private assets');
  assert.equal(await evaluate('story.artRecovered(originalMaterial,"/healthy-maze.svg?after-destroy=1")'),false,'Disposed module ignores new recovery callbacks');
  const beforeReleaseRequests=requests;held.splice(0).forEach(release=>release());await pause(100);
  await evaluate('oldLoad();oldError()');
  const afterDispose=await evaluate('({display:canvas.style.display,draw:canvas.dataset.drawMs,camera:garden.dataset.camera,hidden:flowerImage.hidden})');
  assert.deepEqual(afterDispose,beforeDispose,'Late load/error callbacks do not touch disposed canvas or flower');
  assert.equal(requests,beforeReleaseRequests,'Rejected disposed recovery creates no replacement request');
  assert.equal(await evaluate('garden.isConnected'),false,'Destroyed scenery remains removed');
  console.log('wild-garden-art-recovery: passed; real failed/successful canvas pixels, exact private URL recovery, progress preservation, same-node flower recovery and disposal guards.');
 }finally{
  socket?.close();proc.kill('SIGTERM');await new Promise(resolve=>{if(proc.exitCode!==null||proc.signalCode!==null)return resolve();proc.once('exit',resolve);setTimeout(resolve,2000).unref();});
  held.splice(0).forEach(release=>release());server.closeAllConnections?.();await new Promise(resolve=>server.close(resolve));
  await fsp.rm(profile,{recursive:true,force:true,maxRetries:8,retryDelay:100});
 }
})().catch(error=>{console.error(error);process.exitCode=1;});
