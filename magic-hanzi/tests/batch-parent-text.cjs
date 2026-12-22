'use strict';

// Exercise the production parser and real parent-add handler. All records and
// storage are synthetic; no browser profile or family progress is accessed.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const html = process.argv.includes('--source') ? require('../tools/build-page.cjs').buildPage().html
  : fs.readFileSync(path.join(root, 'index.html'), 'utf8');
function section(start,end){
  const a=html.indexOf(start),b=html.indexOf(end,a);
  assert.ok(a>=0 && b>a,'Missing production source: '+start);
  return html.slice(a,b);
}
const context = vm.createContext({window:{}});
vm.runInContext(fs.readFileSync(path.join(root,'pinyin-data.js'),'utf8'),context);
vm.runInContext(section('function pinyinAlts(char){','function escapeText(value){'),context);
vm.runInContext(section('const PY_LETTERS =','onTap(inkCopyBtn,'),context);
function parse(text){
  context.input=text;
  return JSON.parse(vm.runInContext('JSON.stringify(parseBatch(input))',context));
}
const cueRows = result => result.items.map(({char,pinyin,word}) => ({char,pinyin,word}));

// The exact two imported cues that exposed the bug retain their entire word.
assert.deepEqual(cueRows(parse('的确的的 dí；的确的确 què')), [
  {char:'的',pinyin:'dí',word:'的确'},
  {char:'确',pinyin:'què',word:'的确'},
]);
assert.deepEqual(parse('的确的的 dí；的确的确 què').bad,[]);
const dictionary = parse('的确的的。的确的确');
assert.deepEqual(cueRows(dictionary),[
  {char:'的',pinyin:'de',word:'的确'},
  {char:'确',pinyin:'què',word:'的确'},
]);
assert.deepEqual(dictionary.items[0].alts,['de','dì','dí','dī']);
assert.deepEqual(dictionary.bad,[]);

// A target 的 is valid alone, after a one-character cue, and in the existing
// space-separated form. A supplied pronunciation survives even without a map.
assert.deepEqual(cueRows(parse('的，的 dí。的的的 dí；的确 的 dí')), [
  {char:'的',pinyin:'de',word:''},
  {char:'的',pinyin:'dí',word:''},
  {char:'的',pinyin:'dí',word:'的'},
  {char:'的',pinyin:'dí',word:'的确'},
]);
const dictionaryMap=context.window.PINYIN_MAP;
context.window.PINYIN_MAP={};
assert.deepEqual(cueRows(parse('的确的的：dí\n的确的确:què')), [
  {char:'的',pinyin:'dí',word:'的确'},
  {char:'确',pinyin:'què',word:'的确'},
]);
assert.deepEqual(parse('的确的的').items,[]);
assert.deepEqual(parse('的确的的').bad,['的确的的（查不到拼音）']);
context.window.PINYIN_MAP=dictionaryMap;

// Cleanup is a fallback for malformed voice fragments, not a guess about
// already valid words. Ambiguous cues keep the parent's full input.
assert.deepEqual(cueRows(parse('的迹 jì，的救 jiù。的的')), [
  {char:'迹',pinyin:'jì',word:''},
  {char:'救',pinyin:'jiù',word:''},
]);
assert.deepEqual(parse('的迹 jì，的救 jiù。的的').bad,[]);
assert.deepEqual(cueRows(parse('的智慧的慧 huì；的的迹 jì；我的书的书 shū')), [
  {char:'慧',pinyin:'huì',word:'的智慧'},
  {char:'迹',pinyin:'jì',word:'的'},
  {char:'书',pinyin:'shū',word:'我的书'},
]);
assert.deepEqual(parse('not a word，的的 dí').bad,['not a word','的的 dí']);
assert.equal(parse(' \n的确的的 dí，\r\n；的确的确 què。 ').items.length,2);

const startup=fs.readFileSync(path.join(__dirname,'offline-startup.cjs'),'utf8');
const {environment,flush}=new Function('require','__dirname','process',
  startup.slice(0,startup.indexOf('\n(async()=>{'))+'\nreturn {environment,flush};')(require,__dirname,process);

async function parentAddPreservesEvidence(){
  const days=['2026-10-20','2026-10-21','2026-10-22'];
  const history=days.map(day => ({day,outcome:'first-try'}));
  const initialSave={bankVersion:5,dailyCount:20,scenesUnlocked:0,priorityQueue:[],bank:[
    {char:'的',pinyin:'de',word:'我的',fromParent:true,box:4,interval:14,lastSeen:days[2],
      history,passedDays:days,wrongToday:1,wrongDay:'2026-10-19'},
    {char:'确',pinyin:'què',word:'正确',fromParent:true,box:4,interval:14,lastSeen:days[2],
      history,passedDays:days,wrongToday:0},
    {char:'固',pinyin:'gù',word:'牢固',box:1,interval:0,lastSeen:null,history:[],passedDays:[],wrongToday:0},
  ]};
  const page=environment({initialSave});
  await flush();
  page.tap('settingsBtn');
  const before=JSON.parse(page.run("JSON.stringify(state.bank.filter(item => ['的','确'].includes(item.char)))"));
  page.ids.get('batchInput').value='的确的的 dí；的确的确 què';
  page.tap('batchAddBtn');
  await flush();
  const queue=JSON.parse(page.run('JSON.stringify(state.priorityQueue)'));
  assert.deepEqual(queue.map(({char,pinyin,word}) => ({char,pinyin,word})),[
    {char:'确',pinyin:'què',word:'的确'},
    {char:'的',pinyin:'dí',word:'的确'},
  ],'The real add button preserves both cues and the established latest-entry-first order');
  assert.ok(queue[0].requestedAt>queue[1].requestedAt);
  assert.ok(queue.every(request => request.completedDay===null && !request.relearn));
  assert.match(page.ids.get('batchMsg').textContent,/已加入 2 个字/u);
  assert.match(page.ids.get('queueList').innerHTML,/的确/u);
  assert.equal(page.ids.get('batchInput').value,'');
  const after=JSON.parse(page.run("JSON.stringify(state.bank.filter(item => ['的','确'].includes(item.char)))"));
  for(const item of after){
    const previous=before.find(saved => saved.char===item.char);
    assert.equal(item.word,'的确');
    assert.equal(item.pinyin,item.char==='的' ? 'dí' : 'què');
    for(const field of ['box','interval','lastSeen','history','passedDays','wrongToday','wrongDay','masteryReset','relearnStart']){
      assert.deepEqual(item[field],previous[field],'Ordinary import changed learning evidence: '+item.char+'/'+field);
    }
    assert.equal(page.run(`masteryDays(state.bank.find(item => item.char === '${item.char}')).length`),3);
  }
  const stored=JSON.parse(page.storage.get('hanzi-magic-herbalist-state-v1'));
  assert.deepEqual(stored.priorityQueue.map(request => request.word),['的确','的确']);
  assert.equal(stored.bank.find(item => item.char==='的').pinyin,'dí');
}

parentAddPreservesEvidence().then(() => {
  console.log('Parent batch text: complete 的确 cues, standalone 的, dictionary/forced pronunciations, conservative voice cleanup, and real enqueue with learning evidence preserved passed.');
}).catch(error => {console.error(error);process.exitCode=1;});
