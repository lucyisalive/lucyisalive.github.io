'use strict';
// Exercise the real shared + scene styles in a browser. A removed HTML hidden
// attribute alone does not prove that the actual game can display the scene.
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),path=require('node:path'),os=require('node:os'),http=require('node:http'),{spawn}=require('node:child_process');
const ROOT=path.resolve(__dirname,'..'),chrome=[process.env.CHROME_BIN,'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium','/usr/bin/chromium-browser'].find(f=>f&&fs.existsSync(f));
const names=['enchantment-room-story','castle-secrets-story','sky-summons-story'];
const fixture='<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">'+['herbalist-room',...names].map(n=>'<link rel="stylesheet" href="/'+n+'.css">').join('')+'</head><body class="has-herbalist">'+names.map(n=>'<script src="/'+n+'.js"></script>').join('')+'<script>window.modules=[HanziEnchantmentRoomStory,HanziCastleSecretsStory,HanziSkySummonsStory].map(m=>m.create({document}));window.show=k=>{document.body.dataset.herbStage=k;modules.forEach(m=>m.render(k,9,false));};window.fixtureReady=true;</script></body></html>';
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,label){const end=Date.now()+30000;while(Date.now()<end){const x=await fn();if(x)return x;await pause(30);}throw Error('Timeout '+label);}
(async()=>{
 assert.ok(chrome,'Chrome required for actual scene visibility regression');
 const profile=await fsp.mkdtemp(path.join(os.tmpdir(),'hanzi-scene-visible-'));
 const server=http.createServer(async(req,res)=>{const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);if(pathname==='/'){res.setHeader('Content-Type','text/html;charset=utf-8');res.end(fixture);return;}const file=path.resolve(ROOT,'.'+pathname);if(!file.startsWith(ROOT+path.sep)){res.writeHead(403);res.end();return;}try{const data=await fsp.readFile(file);res.setHeader('Content-Type',({'.js':'text/javascript','.css':'text/css','.webp':'image/webp'})[path.extname(file)]||'application/octet-stream');res.end(data);}catch(_){res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const proc=spawn(chrome,['--headless=new','--no-sandbox','--disable-background-networking','--no-first-run','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});let socket;
 try{
  const port=await until(async()=>{try{return (await fsp.readFile(path.join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0];}catch(_){return false;}},'isolated Chrome');
  const tabs=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();socket=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise((r,j)=>{socket.addEventListener('open',r,{once:true});socket.addEventListener('error',j,{once:true});});
  let serial=0;const pending=new Map();socket.addEventListener('message',event=>{const m=JSON.parse(event.data),p=pending.get(m.id);if(p){pending.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);}});
  const send=(method,params={})=>new Promise((resolve,reject)=>{pending.set(++serial,{resolve,reject});socket.send(JSON.stringify({id:serial,method,params}));});
  const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
  await send('Page.enable');await send('Runtime.enable');await send('Page.navigate',{url:'http://127.0.0.1:'+server.address().port});await until(()=>evaluate('Boolean(window.fixtureReady)'),'three real modules');
  let checks=0;
  for(const [width,height] of [[820,1180],[1180,820]]){
   await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
   for(const key of ['transfigure','sprites','letter','hearth','store','pegasus','sword','eagle']){
    const result=await evaluate(`(()=>{show(${JSON.stringify(key)});return modules.map(m=>{const e=m.element,r=e.getBoundingClientRect(),s=getComputedStyle(e);return{hidden:e.hidden,display:s.display,visibility:s.visibility,width:r.width,height:r.height};});})()`);
    const active=result.filter(x=>!x.hidden);assert.equal(active.length,1,key+' has one selected module');assert.notEqual(active[0].display,'none',key+' must override shared hidden scene CSS');assert.equal(active[0].visibility,'visible');assert.ok(active[0].width>100&&active[0].height>100,key+' has real rendered area');assert.ok(result.filter(x=>x.hidden).every(x=>x.display==='none'),key+' does not expose inactive stories');checks+=5;
   }
  }
  console.log('story-scene-visibility: '+checks+' actual-browser checks passed for 8 stages, portrait/landscape and combined production styles.');
 }finally{socket?.close();proc.kill('SIGTERM');await new Promise(r=>{if(proc.exitCode!==null||proc.signalCode!==null)return r();proc.once('exit',r);setTimeout(r,2000).unref();});server.closeAllConnections?.();await new Promise(r=>server.close(r));await fsp.rm(profile,{recursive:true,force:true,maxRetries:8,retryDelay:100});}
})().catch(e=>{console.error(e);process.exitCode=1;});
