'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
// Reuse the established isolated DOM fixtures without running their test bodies.
// These tests exercise network event ordering and recovery, not real family data.
function fixtureFrom(name,end){
  const file=fs.readFileSync(path.join(__dirname,name+'.cjs'),'utf8'),offset=file.indexOf(end);
  assert.ok(offset>0,'Existing isolated fixture is available: '+name);
  return new Function('require','__dirname',file.slice(0,offset)+'\nreturn fixture;')(require,__dirname);
}
const sky=fixtureFrom('sky-summons-story',"for(const stage of ['pegasus','eagle']){");
const castle=fixtureFrom('castle-secrets-story','const stageSpecs=');
const enchant=fixtureFrom('enchantment-room-story','const durations=');
let checks=0;
function check(actual,expected,label){assert.deepEqual(actual,expected,label);checks++;}
function event(img,type,width){if(width!==undefined){img.naturalWidth=width;img.complete=true;}img.events.get(type)?.();}

{
  const e=sky(),create=e.document.createElement;
  check(e.probes.length,0,'Creating sky module does not request both future stories');
  // An immediate cached response must still find handlers bound before src.
  e.document.createElement=function(tag){
    const img=create(tag);
    if(tag==='img'){
      let source;
      Object.defineProperty(img,'src',{get:()=>source,set(value){
        source=value;check(img.events.has('load'),true,'Load handler precedes src');
        check(img.events.has('error'),true,'Error handler precedes src');
      }});
    }
    return img;
  };
  e.story.render('pegasus',4,false);
  check(e.probes.length,2,'Pegasus requests only its atlas and stable props');
  check(e.probes.every(p=>!p.src.includes('eagle')&&!p.src.includes('hands-feather')),true,'Unused eagle resources stay deferred');
  const atlas=e.probes[0];event(atlas,'error');
  check(e.node.classList.contains('ss-pegasus-art-unavailable'),true,'Failure records unavailable artwork');
  event(atlas,'load',0);
  check(e.node.classList.contains('ss-pegasus-art-unavailable'),true,'Zero-width load is not recovery');
  event(atlas,'load',2172);
  check(e.node.classList.contains('ss-pegasus-art-unavailable'),false,'Successful late load restores artwork');
  check(e.node.dataset.count,'4','Artwork recovery preserves visual count');
  event(atlas,'error');e.story.render('eagle',2,false);
  check(e.probes.length,5,'Eagle adds only its three necessary resources');
  e.story.render('pegasus',4,false);
  check(e.probes.length,7,'Reentering a failed stage retries its two assets');
  const retry=e.probes[5];check(retry.src.includes('summon_retry='),true,'Stage retry bypasses failed cache');
  event(retry,'load',2172);
  event(atlas,'error');
  check(e.node.classList.contains('ss-pegasus-art-unavailable'),false,'Older failed request cannot undo recovered retry');
  e.story.render('pegasus',5,true);
  check(e.probes.length,7,'Normal progress does not request each image again');
  e.document.defaultView.URL=URL;e.document.baseURI='https://game.example/magic-hanzi/';
  const source=new URL('assets/story/sky-summon-pegasus-atlas-v1.webp',e.document.baseURI).href;
  event(retry,'error');
  check(e.story.artRecovered(source,source+'?global_retry=9'),true,'Shared loader can recover an absolute source URL');
  check(e.node.style['--ss-art'],`url("${source}?global_retry=9")`,'Only recovered atlas URL is repainted');
  check(e.node.classList.contains('ss-pegasus-art-unavailable'),false,'Shared recovery removes the blocking failure class');
  event(retry,'error');
  check(e.node.classList.contains('ss-pegasus-art-unavailable'),false,'Late local probe cannot undo shared recovery');
  check(e.node.dataset.count,'5','Shared recovery leaves current count unchanged');
  check(e.story.artRecovered('https://elsewhere.example/unrelated.webp','x'),false,'Unrelated images are ignored');
  e.story.dispose();event(retry,'error');
  check(e.node.classList.contains('ss-pegasus-art-unavailable'),false,'Disposed request cannot alter the removed scene');
}

{
  const e=castle();e.story.render('store',3,false);
  const img=e.node.querySelector('.cs-store-art'),phase=e.node.querySelector('[data-castle-scene="store"]').className;
  event(img,'error');
  check(img.hidden,true,'Failed castle background is hidden');
  check(img.dataset.artErrorHidden,'true','Failure hiding is marked explicitly');
  event(img,'load',0);check(img.hidden,true,'Zero-width castle image cannot recover');
  event(img,'load',1086);check(img.hidden,false,'Recovered castle background is restored');
  check(img.dataset.artErrorHidden,undefined,'Successful recovery removes the failure marker');
  check(e.node.dataset.count,'3','Castle recovery preserves count');
  check(e.node.querySelector('[data-castle-scene="store"]').className,phase,'Castle recovery does not restart animation');
  img.hidden=true;event(img,'error');event(img,'load',1086);
  check(img.hidden,true,'Recovery preserves hiding that existed before the error');
  event(img,'load',1086);check(img.hidden,true,'Healthy load cannot reveal intentionally hidden art');
  e.story.dispose();
}

{
  const e=castle({imageMode:'pending'}),road='assets/story/castle-secret-road-v1.webp';
  e.document.defaultView.URL=URL;e.document.baseURI='https://game.example/magic-hanzi/';
  e.story.render('hearth',10,false);
  const panel=e.node.querySelector('[data-castle-scene="hearth"]'),old=e.images.slice();
  old[0].onerror();
  check(e.story.artRecovered(road,road),false,'Ordinary public success does not restart private exterior loading');
  check(e.story.artRecovered(road+'?castle_retry=7',road+'?__hanzi_art_retry=2'),true,'Public query recovery recognizes its private retry source and restarts decode gate');
  check(e.images.length,4,'Private recovery requests both exterior resources');
  check(e.images[2].url.includes('__hanzi_art_retry=2'),true,'Recovered query reaches the private road probe');
  check(e.story.artRecovered(road,road+'?__hanzi_art_retry=2'),false,'Repeated recovery callback cannot restart the same attempt');
  check(panel.classList.contains('cs-outside'),false,'Public recovery alone never hides the furnace');
  old.forEach(img=>{img.naturalWidth=100;img.onload();});
  check(panel.classList.contains('cs-outside'),false,'Obsolete private success cannot bypass the new decode gate');
  e.images.slice(2).forEach(img=>{img.naturalWidth=100;img.onload();});
  check(panel.classList.contains('cs-outside'),true,'Both current private successes release the guarded exterior');
  check(e.node.dataset.count,'10','Private probe recovery preserves completion count');
  check(e.story.artRecovered(road,road+'?__hanzi_art_retry=3'),false,'Ready exterior is not needlessly restarted');
  e.story.dispose();
}

{
  const e=enchant();e.story.render('letter',6,false);
  const images=e.node.querySelectorAll('img'),a=images[0],b=images[1],ink=e.probes[1];
  check(Array.from(e.story.artSources('letter')),[ink.src],'Current letter source includes its actual detached ink probe');
  check(Array.from(e.story.artSources('herbs')),[],'Unrelated scenes do not preload enchantment probe sources');
  check(Array.from(e.story.artSources('sprites')),[e.probes[0].src],'Sprites expose only their actor probe');
  check(Array.from(e.story.artSources('transfigure')),[e.probes[0].src],'Transfiguration exposes only its actor probe');
  event(a,'error');event(b,'error');event(a,'load',1086);
  check(a.hidden,false,'Recovered enchantment image is restored');
  check(b.hidden,true,'Other failed image remains contained');
  check(e.node.classList.contains('enc-background-unavailable'),true,'Failure state remains while another image still failed');
  event(b,'load',1086);
  check(e.node.classList.contains('enc-background-unavailable'),false,'Last successful image clears background failure state');
  check(b.dataset.artErrorHidden,undefined,'Enchantment error marker is removed after recovery');
  event(ink,'error');check(e.node.classList.contains('enc-ink-unavailable'),true,'Ink failure retains fallback text');
  const inkRetry='assets/story/enchant-letter-calligraphy-v2.webp?__hanzi_art_retry=2';
  check(e.story.artRecovered('assets/story/enchant-letter-calligraphy-v2.webp',inkRetry),true,'Shared ink recovery rebinds the actual detached probe');
  check(ink.src,inkRetry,'Detached ink probe gets the recovered URL');
  check(Array.from(e.story.artSources('letter')),[inkRetry],'Probe source list preserves the full current retry URL');
  check(e.node.classList.contains('enc-ink-unavailable'),true,'Shared recovery waits for actual ink load before clearing fallback');
  event(ink,'load',0);check(e.node.classList.contains('enc-ink-unavailable'),true,'Empty ink image does not remove fallback');
  event(ink,'load',1774);check(e.node.classList.contains('enc-ink-unavailable'),false,'Recovered calligraphy removes fallback');
  const actors=e.probes[0],actorRetry='assets/story/enchant-actors-atlas-v1.webp?__hanzi_art_retry=2';
  event(actors,'error');
  check(e.story.artRecovered('assets/story/enchant-actors-atlas-v1.webp',actorRetry),true,'Shared actor recovery rebinds its detached probe');
  check(e.node.classList.contains('enc-has-actors'),false,'Actor readiness is not fabricated by the public callback');
  event(actors,'load',2172);check(e.node.classList.contains('enc-has-actors'),true,'Actual actor load restores painted actors');
  check(e.node.dataset.count,'6','Ink recovery preserves count');
  check(e.node.dataset.phase,'progress','Ink recovery does not restart ending');
  a.hidden=true;event(a,'error');event(a,'load',1086);
  check(a.hidden,true,'Enchantment recovery preserves prior intentional hiding');
  e.story.dispose();
}
console.log('story-art-recovery: '+checks+' checks passed; per-stage requests, failure-to-success, stale callbacks, shared loader and protected progress.');
