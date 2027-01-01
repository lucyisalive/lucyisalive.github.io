'use strict';
// Real CSS/network/decode regression in a disposable browser, without family
// storage or an installed browser automation package.
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),path=require('node:path'),os=require('node:os'),http=require('node:http'),{spawn}=require('node:child_process');
const ROOT=path.resolve(__dirname,'..');
const chrome=[process.env.CHROME_BIN,'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium','/usr/bin/chromium-browser'].find(file=>file&&fs.existsSync(file));
const names=['enchantment-room-story','castle-secrets-story','sky-summons-story'];
const atlas='/assets/story/sky-summon-pegasus-atlas-v1.webp',store='/assets/story/castle-secret-store-v1.webp';
let fault={path:'',mode:'ok'},requests=[],held=[],checks=0;
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(fn,label,timeout=30000){const end=Date.now()+timeout;while(Date.now()<end){const result=await fn();if(result)return result;await pause(40);}throw Error('Timeout: '+label);}
function check(actual,expected,label){assert.deepEqual(actual,expected,label);checks++;}
function fixture(stage){return '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">'+['herbalist-room',...names].map(name=>'<link rel="stylesheet" href="/'+name+'.css">').join('')+'<style>html,body{margin:0;min-height:100dvh}#fixtureControls{z-index:10}#submitBtn{width:180px;height:44px}#relativeArt{position:absolute;left:1%;top:1%;width:8px;height:8px}</style></head><body class="has-herbalist" data-herb-mode="demo"><section id="fixtureControls" class="herb-card"><div class="herb-actions"><button id="submitBtn" type="button">确认写好了</button></div></section>'+names.map(name=>'<script src="/'+name+'.js"></script>').join('')+'<script src="/scene-art-loader.js"></script><script>'+`
  const initialStage=${JSON.stringify(stage)};
  const module=initialStage==='store'?HanziCastleSecretsStory:['letter','transfigure'].includes(initialStage)?HanziEnchantmentRoomStory:HanziSkySummonsStory;
  window.story=module.create({document});
  document.body.dataset.herbStage=initialStage;story.render(initialStage,4,false);
  const root=story.element;
  if(initialStage==='pegasus'){
    const art=document.createElement('div');art.id='relativeArt';
    art.style.cssText='background-image:url("assets/story/sky-summon-pegasus-atlas-v1.webp");background-position:17% 29%;mask-image:url("#fixtureMask")';
    root.insertAdjacentHTML('beforeend','<svg width="0" height="0"><defs><mask id="fixtureMask"><rect width="8" height="8" fill="white"/></mask></defs></svg>');root.appendChild(art);
  }
  window.snapshot=()=>{
    const frame=root.querySelector('.ss-frame,.cs-frame,.enc-frame'),paint=root.querySelector('.ss-mount,.cs-store-art,.enc-background'),relative=document.querySelector('#relativeArt'),s=getComputedStyle(frame),p=getComputedStyle(paint),r=frame.getBoundingClientRect();
    return{shadow:s.boxShadow,position:p.backgroundPosition,mask:p.maskImage||p.webkitMaskImage,width:r.width,height:r.height,relativePosition:relative?getComputedStyle(relative).backgroundPosition:null,relativeMask:relative?(getComputedStyle(relative).maskImage||getComputedStyle(relative).webkitMaskImage):null};
  };
  window.before=snapshot();
  window.recoveries=[];window.loader=HanziSceneArtLoader.create({document,getSources:()=>story.artSources?.(document.body.dataset.herbStage)||[],onRecovered:(a,b)=>{recoveries.push([a,b]);story.artRecovered?.(a,b);}});
  window.showStage=(key,n=4)=>{document.body.dataset.herbStage=key;story.render(key,n,false);const relative=document.querySelector('#relativeArt');if(relative)relative.hidden=key!=='pegasus';loader.show(key);};
  showStage(initialStage);window.fixtureReady=true;
`+'</script></body></html>';}
(async()=>{
  assert.ok(chrome,'Chrome is required for real scene loading regression');
  const profile=await fsp.mkdtemp(path.join(os.tmpdir(),'hanzi-scene-loading-'));
  async function serveFile(res,pathname){
    const file=path.resolve(ROOT,'.'+pathname);
    if(!file.startsWith(ROOT+path.sep)){res.writeHead(403);res.end();return;}
    try{const data=await fsp.readFile(file);if(res.destroyed)return;res.setHeader('Content-Type',({'.js':'text/javascript','.css':'text/css','.webp':'image/webp'})[path.extname(file)]||'application/octet-stream');res.end(data);}catch(_){if(!res.destroyed){res.writeHead(404);res.end();}}
  }
  const server=http.createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost'),pathname=decodeURIComponent(url.pathname);
    requests.push({path:pathname,retry:url.searchParams.get('__hanzi_art_retry'),dest:req.headers['sec-fetch-dest']||''});
    res.setHeader('Cache-Control','no-store');
    if(pathname==='/fixture'){res.setHeader('Content-Type','text/html;charset=utf-8');res.end(fixture(url.searchParams.get('stage')||'pegasus'));return;}
    if(pathname===fault.path){
      if(fault.mode==='hold'){held.push(()=>serveFile(res,pathname));return;}
      if(fault.mode==='404'||(fault.mode==='retry-only'&&!url.searchParams.has('__hanzi_art_retry'))){res.writeHead(fault.mode==='404'?404:503);res.end('deliberate scene-art test failure');return;}
    }
    await serveFile(res,pathname);
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const proc=spawn(chrome,['--headless=new','--no-sandbox','--disable-background-networking','--no-first-run','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
  let socket;
  try{
    const port=await until(async()=>{try{return(await fsp.readFile(path.join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0];}catch(_){return false;}},'isolated Chrome');
    const tabs=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();
    socket=new WebSocket(tabs.find(tab=>tab.type==='page').webSocketDebuggerUrl);
    await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true});});
    let serial=0;const pending=new Map();
    socket.addEventListener('message',event=>{const message=JSON.parse(event.data),entry=pending.get(message.id);if(entry){pending.delete(message.id);clearTimeout(entry.timeout);message.error?entry.reject(Error(message.error.message)):entry.resolve(message.result);}});
    const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++serial,timeout=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout: '+method));},30000);pending.set(id,{resolve,reject,timeout});socket.send(JSON.stringify({id,method,params}));});
    const evaluate=async expression=>{const result=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description||result.exceptionDetails.text);return result.result.value;};
    await send('Page.enable');await send('Runtime.enable');await send('Network.enable');await send('Network.setCacheDisabled',{cacheDisabled:true});
    await send('Emulation.setDeviceMetricsOverride',{width:820,height:1180,deviceScaleFactor:1,mobile:true});
    let caseId=0;
    async function open(stage,nextFault){
      held.splice(0).forEach(release=>release());fault=nextFault;requests=[];
      await send('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/fixture?stage='+stage+'&case='+(++caseId)});
      await until(()=>evaluate('Boolean(window.fixtureReady)&&new URLSearchParams(location.search).get("case")==='+JSON.stringify(String(caseId))),stage+' fixture ready');
    }
    const notice='document.querySelector(".herb-art-status")';
    const ready=()=>evaluate(`!${notice}.hidden?false:${notice}.dataset.state==='ready'`);
    const stable=()=>evaluate(`JSON.stringify(before)===JSON.stringify(snapshot())`);

    // A failed original stays failed. Only the shared loader's cache-busting
    // retry can restore the actual background and unblock its module class.
    await open('pegasus',{path:atlas,mode:'retry-only'});
    await until(()=>evaluate(`!story.element.classList.contains('ss-pegasus-art-unavailable')&&getComputedStyle(story.element.querySelector('.ss-empty')).backgroundImage.includes('__hanzi_art_retry')&&${notice}.hidden`),'automatic atlas recovery');
    check(requests.some(req=>req.path===atlas&&req.retry),true,'Automatic recovery uses a fresh retry URL');
    check(await evaluate('story.element.dataset.count'),'4','Automatic recovery preserves count');
    check(await stable(),true,'Automatic recovery preserves shadows, geometry, sprite position and masks');
    check(await evaluate('document.querySelector("#relativeArt").style.backgroundImage.includes("__hanzi_art_retry")'),true,'Original relative inline URL is rewritten to recovered resource');
    check(requests.some(req=>req.path==='/fixture'&&req.dest==='image'),false,'Local SVG mask fragment is never probed as a network image');

    // A persistent 404 reaches a usable Chinese retry control; changing only
    // the test server back to healthy must restore the same scene.
    await open('pegasus',{path:atlas,mode:'404'});
    await until(()=>requests.filter(req=>req.path===atlas&&req.retry).length>=2,'two bounded automatic retries');
    await until(()=>evaluate(`${notice}.dataset.state==='error'&&!${notice}.hidden`),'persistent failure notice');
    check(await evaluate(`${notice}.querySelector('button').textContent`),'重新加载画面','Persistent failure offers Chinese retry action');
    check(await evaluate(`${notice}.textContent.includes('可以继续写字')`),true,'Failure explains that writing can continue');
    check(await evaluate(`(()=>{const b=document.querySelector('#submitBtn'),r=b.getBoundingClientRect();return document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)===b;})()`),true,'Failure notice does not cover existing writing control');
    check(await stable(),true,'Failure notice leaves scene layout and shadows unchanged');
    fault.mode='ok';await evaluate(`${notice}.querySelector('button').click()`);
    await until(ready,'manual retry succeeds');
    check(await evaluate('story.element.dataset.count'),'4','Manual retry preserves current count');
    check(await evaluate('story.element.classList.contains("ss-pegasus-art-unavailable")'),false,'Manual success removes blocking module class');

    // Delayed responses from an abandoned stage cannot bring back its notice,
    // progress or background after the active stage has changed.
    await open('pegasus',{path:atlas,mode:'hold'});
    await until(()=>held.length>0,'old stage request held');
    await evaluate('showStage("eagle",3)');await until(ready,'new stage healthy');
    const late=held.splice(0);fault.mode='ok';await Promise.all(late.map(release=>release()));await pause(300);
    check(await evaluate('story.element.dataset.stage'),'eagle','Late old image does not change active stage');
    check(await evaluate('story.element.dataset.count'),'3','Late old image does not change active count');
    check(await evaluate(`${notice}.dataset.stage`),'eagle','Notice remains associated with current stage');
    check(await evaluate(`${notice}.hidden`),true,'Late response cannot reopen stale notice');

    // Production <img> error handlers hide the actual DOM image. Recovering a
    // detached probe alone is insufficient; the displayed node must load too.
    await open('store',{path:store,mode:'retry-only'});
    await until(()=>evaluate(`(()=>{const i=story.element.querySelector('.cs-store-art');return i.naturalWidth>0&&!i.hidden&&i.src.includes('__hanzi_art_retry')&&${notice}.hidden;})()`),'actual hidden DOM image recovery');
    check(await evaluate('story.element.querySelector(".cs-store-art").dataset.artErrorHidden'),undefined,'Recovered DOM image clears error-hiding marker');
    check(await evaluate('story.element.dataset.count'),'4','DOM image recovery preserves count');
    check(await stable(),true,'DOM image recovery preserves layout and shadow');

    await open('letter',{path:'/assets/story/enchant-letter-calligraphy-v2.webp',mode:'retry-only'});
    await until(()=>evaluate(`!story.element.classList.contains('enc-ink-unavailable')&&getComputedStyle(story.element).getPropertyValue('--enc-ink-art').includes('__hanzi_art_retry')&&${notice}.hidden`),'actual detached ink probe recovery');
    check(await evaluate('story.element.dataset.count'),'4','Detached calligraphy recovery preserves count');
    check(await stable(),true,'Detached calligraphy recovery preserves layout and shadow');
    await open('transfigure',{path:'/assets/story/enchant-actors-atlas-v1.webp',mode:'retry-only'});
    await until(()=>evaluate(`story.element.classList.contains('enc-has-actors')&&${notice}.hidden`),'actual detached actor probe recovery');
    check(await evaluate('story.element.dataset.count'),'4','Detached actor recovery preserves count');

    console.log('scene-art-loading: '+checks+' real-browser checks passed; automatic/manual retry, stale stages, DOM and CSS restoration, masks and controls.');
  }finally{
    socket?.close();proc.kill('SIGTERM');
    await new Promise(resolve=>{if(proc.exitCode!==null||proc.signalCode!==null)return resolve();proc.once('exit',resolve);setTimeout(resolve,2000).unref();});
    held.splice(0).forEach(release=>release());server.closeAllConnections?.();await new Promise(resolve=>server.close(resolve));
    await fsp.rm(profile,{recursive:true,force:true,maxRetries:8,retryDelay:100});
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
