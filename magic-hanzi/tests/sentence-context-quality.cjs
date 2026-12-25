'use strict';

// Real validator and service paths, fully synthetic provider/storage boundaries.
// No live API request, real credential, family record, or model retry is used.
const assert = require('node:assert/strict');
const { createHash, webcrypto } = require('node:crypto');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const ORIGIN = 'https://lucyisalive.github.io';
const FAMILY = 'context-fixture-family-token-0123456789';
const ENV = {OPENAI_API_KEY:'sk-context-fixture-not-a-live-key',HANZI_SENTENCE_ACCESS_TOKEN:FAMILY};
const HASH = value => createHash('sha256').update(value).digest('hex');
const ITEM = {char:'铲',word:'锅铲柄',pinyin:'chǎn'};
const GOOD = '厨师握紧锅铲柄，把锅底的菜翻了过来。';
const ROW = {...ITEM,sentence:GOOD};
const key = (version,item=ITEM) => `${version}:${HASH(JSON.stringify([item.char,item.word,item.pinyin]))}`;
const request = (item=ITEM) => new Request('https://context-test.invalid/v1/sentences',{
  method:'POST',headers:{Origin:ORIGIN,Authorization:`Bearer ${FAMILY}`,'Content-Type':'application/json'},
  body:JSON.stringify({items:[item]}),
});
const provider = row => new Response(JSON.stringify({
  status:'completed',output:[{type:'message',role:'assistant',content:[{type:'output_text',text:JSON.stringify({sentences:[row]})}]}],
}),{headers:{'Content-Type':'application/json'}});
function durableBindings(initialEntries=[]){
  const disk = new Map(initialEntries), counts = new Map(), reads = [], writes = [], reservations = [];
  return {disk,counts,reads,writes,reservations,
    env:{...ENV,
      HANZI_SENTENCE_CACHE:{
        async get(name,type){assert.equal(type,'text');reads.push(name);return disk.get(name)||null;},
        async put(name,value,options){writes.push({name,value,options});disk.set(name,value);},
      },
      HANZI_SENTENCE_LIMITER:{async consume(value){
        reservations.push(value);
        const spent=counts.get(value.key)||0;
        if(spent+value.units>value.limit)return {allowed:false,retryAfter:60};
        counts.set(value.key,spent+value.units);return {allowed:true};
      }},
    },
  };
}

(async()=>{
  const {createSentenceService,cleanSentence}=await import(pathToFileURL(path.join(__dirname,'../server/sentence-service.mjs')));
  const weak = [
    ['莲藕','妈妈今天买了新鲜的莲藕。'],
    ['莲藕','我在菜市场买了新鲜的莲藕。'],
    ['莲藕','爷爷把莲藕切成片放进锅里。'],
    ['莲藕','妈妈用莲藕煮了一锅香甜的汤。'],
    ['芹菜','爷爷把芹菜洗得很干净。'],
    ['芹菜','姐姐把芹菜切成段放进锅里。'],
    ['红薯','妈妈把红薯放进锅里蒸熟了。'],
    ['芋头','奶奶把芋头蒸熟了。'],
    ['芋头','奶奶用芋头煮了一锅香甜的粥。'],
    ['韭菜','妈妈用韭菜包了饺子。'],
    ['韭菜','妈妈炒了一盘韭菜。'],
    ['辣椒','妈妈买了辣椒，十分新鲜。'],
    ['辣椒','辣椒闻起来很香甜。'],
  ];
  for(const [word,sentence] of weak)assert.equal(cleanSentence(sentence,word),null,`Reject interchangeable food template: ${sentence}`);
  const strong = [
    ['莲藕','莲藕长在池塘的泥里，切开后能看到一圈小孔。'],
    ['莲藕','妈妈买了莲藕，切开后露出一圈小孔。'],
    ['莲藕','农民从池塘里挖出了新鲜的莲藕。'],
    ['芹菜','妈妈把芹菜洗干净，长长的叶柄脆脆的。'],
    ['红薯','妈妈把红薯放进锅里蒸熟，里面露出橙黄的瓤。'],
    ['红薯','红薯藏在泥土里，挖开地面能找到鼓鼓的块根。'],
    ['韭菜','韭菜的叶子细长又扁，割下后还会长出来。'],
    ['芋头','芋头外面裹着褐色的皮，里面常是白白的。'],
    ['辣椒','咬了一口辣椒，我的舌头辣得直吸气。'],
    ['研究','我们反复比较叶片，研究植物为什么朝着阳光长。'],
    ['栽种','我把树苗栽种进土里，扶直后再浇水。'],
    ['猛烈','猛烈的风把树枝吹断了，屋顶也摇晃起来。'],
    ['掩护','雨越下越大，他撑开伞掩护怀里的小猫。'],
    ['洗净','妈妈洗净双手，才开始揉面团。'],
    ['买卖','集市上有人买卖蔬菜，吆喝声一阵接一阵。'],
    ['苦头','早上我吃了苦头，才明白不能逞强。'],
    ['一惊','早上我吃了一惊，原来小猫钻进了书包。'],
  ];
  for(const [word,sentence] of strong)assert.equal(cleanSentence(sentence,word),sentence,`Preserve specific meaning/action context: ${sentence}`);

  // Even a syntactically valid v1 value must not be resurrected after the
  // editorial upgrade. Both cache tiers use v2 and leave v1 data untouched.
  const oldRow={...ITEM,sentence:'妈妈拿起锅铲柄，准备做晚饭。'};
  const storage=durableBindings([[key('hanzi-sentences-v1'),JSON.stringify(oldRow)]]);
  let calls=0,clock=Date.UTC(2026,11,25,12);
  const fetchImpl=async(url,options)=>{
    calls++;
    assert.equal(url,'https://api.openai.com/v1/responses');
    const body=JSON.parse(options.body),prompt=body.input[0].content[0].text;
    assert.match(prompt,/辨别词义/);
    assert.match(prompt,/形态、生长位置、内部结构/);
    assert.match(prompt,/抽象词、动作词和形容词/);
    assert.match(prompt,/输出前自行检查/);
    assert.equal(body.store,false);
    assert.equal(body.max_output_tokens,1200);
    return provider(ROW);
  };
  const service=()=>createSentenceService({cryptoImpl:webcrypto,fetchImpl,now:()=>clock});
  const fresh=await service().fetch(request(),storage.env);
  assert.equal(fresh.status,200);
  assert.deepEqual(await fresh.json(),{sentences:[ROW]});
  assert.equal(calls,1);
  assert.deepEqual(storage.reads,[key('hanzi-sentences-v2')]);
  assert.equal(storage.writes[0].name,key('hanzi-sentences-v2'));
  assert.equal(storage.disk.get(key('hanzi-sentences-v1')),JSON.stringify(oldRow));
  assert(storage.reservations.every(entry=>entry.key.startsWith('hanzi-sentences-v1:')));
  assert.equal((await service().fetch(request(),storage.env)).status,200);
  assert.equal(calls,1,'A new instance can share the corrected v2 cache');
  assert.equal(storage.reservations.filter(entry=>entry.windowSeconds===86400).length,1,'Cache hits do not consume generation units');

  // Seed the exact old-generation quota key as already exhausted. An upgrade
  // must still reject a miss before contacting the provider.
  const exhausted=durableBindings();
  const familyHash=HASH(FAMILY);
  const dailyKey=`hanzi-sentences-v1:generation:${familyHash}:${Math.floor(clock/86400000)}`;
  exhausted.counts.set(dailyKey,120);
  const previousCalls=calls;
  const limited=await service().fetch(request(),exhausted.env);
  assert.equal(limited.status,429);
  assert.deepEqual(await limited.json(),{error:{code:'rate_limited'}});
  assert.equal(calls,previousCalls,'v1 daily usage survives the v2 cache upgrade');
  assert.equal(exhausted.counts.get(dailyKey),120);
  assert(![...exhausted.counts.keys()].some(name=>name.startsWith('hanzi-sentences-v2:')));

  const minute=durableBindings([[key('hanzi-sentences-v2'),JSON.stringify(ROW)]]);
  const minuteKey=`hanzi-sentences-v1:requests:${familyHash}:${Math.floor(clock/60000)}`;
  minute.counts.set(minuteKey,20);
  assert.equal((await service().fetch(request(),minute.env)).status,429,'Prior minute requests also survive the upgrade');
  clock+=60001;
  assert.equal((await service().fetch(request(),minute.env)).status,200);
  assert.equal(calls,previousCalls,'The next-minute cache hit needs no provider call');

  const weakItem={char:'蓝',word:'羽衣甘蓝',pinyin:'lán'};
  const weakRow={...weakItem,sentence:'妈妈把羽衣甘蓝放进锅里煮熟了。'};
  const rejected=durableBindings([[key('hanzi-sentences-v2',weakItem),JSON.stringify(weakRow)]]);
  let weakCalls=0;
  const weakService=createSentenceService({cryptoImpl:webcrypto,fetchImpl:async()=>{
    weakCalls++;return provider(weakRow);
  }});
  const bad=await weakService.fetch(request(weakItem),rejected.env);
  assert.equal(bad.status,502);
  assert.deepEqual(await bad.json(),{error:{code:'upstream_invalid_output'}});
  assert.equal(weakCalls,1,'Weak output does not trigger another paid request');
  assert.deepEqual(rejected.reads,[key('hanzi-sentences-v2',weakItem)],'Even the new cache namespace is revalidated for weak context');
  assert.equal(rejected.writes.length,0,'Weak output never reaches persistent cache');
  assert.equal(rejected.reservations.filter(value=>value.windowSeconds===86400).length,1,'The failed attempt remains charged against its existing allowance');

  console.log(`Sentence context quality: ${weak.length} weak templates rejected, ${strong.length} meaningful contexts retained; cache v2 and stable v1 quotas verified offline.`);
})().catch(error=>{console.error(error);process.exitCode=1;});
