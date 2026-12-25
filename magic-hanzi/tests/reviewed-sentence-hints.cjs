'use strict';

// All learning records below are synthetic. No family backup is a test fixture.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const hints = require('../sentence-hints.js');
const OLD = '爷爷把莲藕切成片放进锅里。';
const GOOD = '莲藕长在池塘的泥里，切开后能看到一圈小孔。';
const MANUAL = '奶奶把莲藕横着切开，让我看看里面一圈小孔。';
const OTHER_MANUAL = '我家花盆里种的莲藕，根茎上长出了一片新叶。';
const target = {char:'藕', word:'莲藕', pinyin:'ǒu'};
const row = extra => ({...target, ...extra});
const clone = value => JSON.parse(JSON.stringify(value));
const protectedJson = value => JSON.stringify(value, (key, entry) => key === 'sentence' ? undefined : entry);
let scenarios = 0;
function check(name, test) {
  test();
  scenarios++;
}

check('reviewed old sentence resolves precisely without mutating the supplied item', () => {
  const item = Object.freeze(row({sentence:OLD, requestId:'synthetic-request'}));
  const original = JSON.stringify(item);
  assert.equal(hints.correct(item), GOOD);
  assert.equal(hints.get(item), GOOD);
  assert.equal(JSON.stringify(item), original);
});

check('a reviewed new sentence is stable', () => {
  const item = Object.freeze(row({sentence:GOOD}));
  assert.equal(hints.correct(item), GOOD);
  assert.equal(hints.get(item), GOOD);
  assert.equal(item.sentence, GOOD);
});

check('word and reading mismatches cannot trigger a correction', () => {
  for (const item of [
    row({word:'藕片', sentence:OLD}),
    row({pinyin:'òu', sentence:OLD}),
    row({char:'偶', sentence:OLD}),
  ]) {
    const before = clone(item);
    assert.equal(hints.correct(item), null);
    const progress = {bank:[item], priorityQueue:[]};
    assert.equal(hints.applyReviewed(progress), false);
    assert.deepEqual(item, before);
  }
});

check('unknown parent text wins over the reviewed default and is not mutated', () => {
  const item = Object.freeze(row({sentence:MANUAL, requestId:'new-parent-arrangement'}));
  assert.equal(hints.correct(item), null);
  assert.equal(hints.get(item), MANUAL);
  assert.equal(item.sentence, MANUAL);
  const progress = {bank:[row({sentence:MANUAL})], priorityQueue:[]};
  assert.equal(hints.applyReviewed(progress), false);
  assert.equal(progress.bank[0].sentence, MANUAL);
});

check('bank and queue old text changes only the sentence fields', () => {
  const progress = {
    bankVersion:99,
    bank:[
      row({sentence:OLD, history:[{day:'2026-01-02', outcome:'first-try'}],
        passedDays:['2026-01-02'], masteryReset:101, level:2, wrong:1, fromParent:true}),
      {char:'另', word:'另一个', pinyin:'lìng', sentence:'这是一个不属于此次校订表的手工句。', marker:1},
    ],
    priorityQueue:[row({sentence:OLD, requestId:'synthetic-request-2', requestedAt:12345,
      addedDay:'2026-01-02', completedDay:null, cancelledAt:0, relearnStart:12340})],
    sessionProgress:{passedCount:7, scene:'synthetic-scene'},
    rewardLedger:{coins:19},
  };
  const before = protectedJson(progress);
  const bankArray = progress.bank, queueArray = progress.priorityQueue;
  const firstBankRow = progress.bank[0], firstQueueRow = progress.priorityQueue[0];
  assert.equal(hints.applyReviewed(progress), true);
  assert.equal(progress.bank[0].sentence, GOOD);
  assert.equal(progress.priorityQueue[0].sentence, GOOD);
  assert.equal(protectedJson(progress), before);
  assert.equal(progress.bank, bankArray);
  assert.equal(progress.priorityQueue, queueArray);
  assert.equal(progress.bank[0], firstBankRow);
  assert.equal(progress.priorityQueue[0], firstQueueRow);
});

check('parent text in either bank or queue is propagated to the matching old side', () => {
  for (const customSide of ['bank','priorityQueue']) {
    const progress = {bank:[row({sentence:OLD})], priorityQueue:[row({sentence:OLD, requestId:'synthetic-request'})]};
    progress[customSide][0].sentence = MANUAL;
    const before = protectedJson(progress);
    assert.equal(hints.applyReviewed(progress), true, customSide);
    assert.equal(progress.bank[0].sentence, MANUAL, customSide);
    assert.equal(progress.priorityQueue[0].sentence, MANUAL, customSide);
    assert.equal(protectedJson(progress), before);
    assert.equal(hints.applyReviewed(progress), false, `${customSide} must then be stable`);
  }
});

check('parent text also propagates into a matching blank side', () => {
  for (const customSide of ['bank','priorityQueue']) {
    const progress = {bank:[row({})], priorityQueue:[row({requestId:'synthetic-request'})]};
    progress[customSide][0].sentence = MANUAL;
    assert.equal(hints.applyReviewed(progress), true);
    assert.equal(progress.bank[0].sentence, MANUAL);
    assert.equal(progress.priorityQueue[0].sentence, MANUAL);
  }
});

check('two different explicit parent sentences cannot erase each other', () => {
  const progress = {
    bank:[row({sentence:MANUAL})],
    priorityQueue:[row({sentence:OTHER_MANUAL,requestId:'synthetic-request-a'}), row({sentence:OLD,requestId:'synthetic-request-b'})],
  };
  const before = clone(progress);
  assert.equal(hints.applyReviewed(progress), false);
  assert.deepEqual(progress, before);
});

check('a different reading or word cannot spread a parent sentence to the old target', () => {
  for (const other of [row({pinyin:'òu',sentence:MANUAL}), row({word:'藕片',sentence:MANUAL})]) {
    const progress = {bank:[row({sentence:OLD})], priorityQueue:[other]};
    const otherBefore = clone(other);
    assert.equal(hints.applyReviewed(progress), true);
    assert.equal(progress.bank[0].sentence, GOOD);
    assert.deepEqual(progress.priorityQueue[0], otherBefore);
  }
});

check('missing sentences are filled without changing identities or ordering', () => {
  const progress = {
    bank:[row({marker:'bank-first'}), row({char:'莲', pinyin:'lián', marker:'bank-second'})],
    priorityQueue:[row({char:'莲', pinyin:'lián', requestId:'newer'}), row({requestId:'older',sentence:'   '})],
  };
  const before = protectedJson(progress);
  assert.equal(hints.applyReviewed(progress), true);
  for (const item of [...progress.bank,...progress.priorityQueue]) assert.equal(item.sentence, GOOD);
  assert.equal(protectedJson(progress), before);
  const after = JSON.stringify(progress);
  assert.equal(hints.applyReviewed(progress), false);
  assert.equal(JSON.stringify(progress), after);
});

check('get and correct remain read-only even when returning a reviewed missing hint', () => {
  const item = Object.freeze(row({requestId:'synthetic-empty'}));
  const before = JSON.stringify(item);
  assert.equal(hints.get(item), GOOD);
  assert.equal(hints.correct(item), GOOD);
  assert.equal(JSON.stringify(item), before);
  assert.equal(Object.hasOwn(item,'sentence'), false);
});

check('known voice-input residues change only display cues and sentences', () => {
  const cases = [
    {char:'屏', pinyin:'píng', word:'获得的获。既然的既。屏风', cue:'屏风'},
    {char:'丈', pinyin:'zhàng', word:'踏步的踏。丈夫', cue:'丈夫'},
    {char:'隙', pinyin:'xì', word:'细嫩的嫩。间隙', cue:'间隙'},
    {char:'当', pinyin:'dāng', word:'自然的然。当地', cue:'当地'},
  ];
  for (const entry of cases) {
    const item = {char:entry.char,pinyin:entry.pinyin,word:entry.word,requestId:`synthetic-${entry.char}`};
    const before = protectedJson(item);
    assert.equal(hints.cueWordFor(item), entry.cue);
    const sentence = hints.get(item);
    assert.ok(sentence.includes(entry.cue));
    assert.equal(item.word, entry.word);
    assert.equal(protectedJson(item), before);
    const progress = {bank:[item],priorityQueue:[]};
    assert.equal(hints.applyReviewed(progress), true);
    assert.equal(item.word, entry.word);
    assert.equal(item.pinyin, entry.pinyin);
    assert.equal(item.sentence, sentence);
    assert.equal(protectedJson(item), before);
    assert.equal(hints.applyReviewed(progress), false);
  }
  assert.equal(hints.cueWordFor(row({})), '莲藕');
  const unrelated = {char:'屏',pinyin:'píng',word:'别的残留。屏风'};
  assert.equal(hints.cueWordFor(unrelated), unrelated.word, 'Never guess arbitrary malformed words');
});

check('absent or unrelated collections are harmless', () => {
  for (const progress of [null,undefined,{}, {bank:[]}, {priorityQueue:[]}, {bank:'not-an-array',priorityQueue:null}]) {
    assert.equal(hints.applyReviewed(progress), false);
  }
  assert.equal(hints.correct(null), null);
  assert.equal(hints.cueWordFor(null), '');
});

async function realPageIntegration() {
  // Reuse only the simulated browser shell, but execute the actual source-built
  // page and its real reviewed hints module in the production loading order.
  const startup = fs.readFileSync(path.join(__dirname,'offline-startup.cjs'),'utf8');
  const {environment,flush} = new Function('require','__dirname','process',
    startup.slice(0,startup.indexOf('\n(async()=>{')) + '\nreturn {environment,flush};')(
      require,__dirname,{argv:[...process.argv,'--source']});
  const baseline = environment({mode:'offline'});
  await flush();
  const seed = JSON.parse(baseline.run('JSON.stringify(state)'));
  seed.bank = seed.bank.filter(item=>item.char !== target.char);
  seed.bank.push(row({sentence:OLD,fromParent:true,lastSeen:null,history:[],passedDays:[],box:1,interval:0,wrongToday:0}));
  seed.priorityQueue = [row({sentence:OLD,addedDay:'2026-11-03',requestId:'synthetic-startup',requestedAt:1793700000000})];
  const page = environment({initialSave:seed,mode:'offline'});
  for(let index=0;index<4;index++) await flush();
  assert.equal(page.run("state.bank.find(item=>item.char==='藕').sentence"),GOOD,'Actual startup must migrate the saved bank');
  assert.equal(page.run("state.priorityQueue.find(item=>item.char==='藕').sentence"),GOOD,'Actual startup must migrate the saved queue');
  const saved = JSON.parse(page.storage.get('hanzi-magic-herbalist-state-v1'));
  assert.equal(saved.bank.find(item=>item.char==='藕').sentence,GOOD,'Actual startup must durably save the repair');
  assert.equal(saved.priorityQueue.find(item=>item.char==='藕').sentence,GOOD,'The durable queue must contain the repair');
  assert.equal(saved.priorityQueue[0].requestId,'synthetic-startup');
  assert.equal(saved.priorityQueue[0].requestedAt,1793700000000);
  const reopened = environment({initialStorage:new Map(page.storage),mode:'offline'});
  await flush();
  assert.equal(reopened.run("state.bank.find(item=>item.char==='藕').sentence"),GOOD,'The repair survives a real page reopen');

  const cases = [
    {char:'屏',pinyin:'píng',word:'获得的获。既然的既。屏风',cue:'屏风',hint:'píng风'},
    {char:'丈',pinyin:'zhàng',word:'踏步的踏。丈夫',cue:'丈夫',hint:'zhàng夫'},
    {char:'隙',pinyin:'xì',word:'细嫩的嫩。间隙',cue:'间隙',hint:'间xì'},
    {char:'当',pinyin:'dāng',word:'自然的然。当地',cue:'当地',hint:'dāng地'},
  ];
  for(const item of cases) {
    page.context.syntheticCue = {char:item.char,pinyin:item.pinyin,word:item.word};
    page.run('currentPrompt=null; currentItem=syntheticCue');
    assert.equal(page.run('reviewedCueWord(currentItem)'),item.cue);
    assert.equal(page.run('hintFor(currentItem)'),item.hint,'The tested character stays masked while stale speech residues disappear');
    page.run('speakPrompt()');
    assert.equal(page.spoken.at(-1),item.cue,'The actual prompt speaker must read only the effective word');
    assert.equal(page.run('currentItem.word'),item.word,'Display and speech repair must leave the source cue unchanged');
  }
  // The real glyph loader may attempt its CDN fallback for an unbundled 藕.
  // The browser shell blocks that attempt; this sentence test must never
  // attempt the paid generator, family data or optional pinyin dictionary.
  assert.ok(page.network.every(call=>!/(?:api\.openai|firestore|sentence-service|pinyin-data)/i.test(call.url)),
    'Offline repair must not attempt any generator, family sync or dictionary request');
  scenarios++;
}

realPageIntegration().then(() => {
  console.log(`Reviewed sentence safety: ${scenarios} scenario groups passed; exact old-text repair, parent overrides, pure lookups, sentence-only migration, voice cues, actual startup persistence, and actual page prompt speech verified.`);
}).catch(error => { console.error(error); process.exitCode=1; });
