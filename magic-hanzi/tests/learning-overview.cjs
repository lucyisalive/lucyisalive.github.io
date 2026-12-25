'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const startup = fs.readFileSync(path.join(__dirname, 'offline-startup.cjs'), 'utf8');
const {environment, flush} = new Function('require', '__dirname', 'process',
  startup.slice(0, startup.indexOf('\n(async()=>{')) + '\nreturn {environment,flush};')(require, __dirname, process);

const firstDay = '2026-10-27';
const secondDay = '2026-10-28';
const thirdDay = '2026-10-29';
const today = '2026-11-03';
const initialSave = {
  bankVersion: 5, dailyCount: 10, scenesUnlocked: 0, priorityQueue: [],
  bank: [
    {char: '荷', pinyin: 'hé', word: '荷花', fromParent: true, passedDays: [],
      history: [{day: today, outcome: 'abandoned'}], stuck: true, stuckDay: today, wrongToday: 3, wrongDay: today},
    {char: '花', pinyin: 'huā', word: '荷花', fromParent: true, passedDays: [firstDay, firstDay]},
    {char: '因', pinyin: 'yīn', word: '原因 <b> & "', fromParent: true, passedDays: [firstDay, secondDay]},
    {char: '理', pinyin: 'lǐ', fromParent: true, passedDays: [firstDay, secondDay, thirdDay]},
    {char: '夕', pinyin: 'xī', retired: true, passedDays: [firstDay, secondDay, thirdDay]},
    {char: '止', pinyin: 'zhǐ', retired: true, passedDays: [firstDay]},
  ],
};

function openDetails(page, name){
  const details = page.ids.get(name);
  details.open = true;
  details.dispatch('toggle');
}

function assertCounts(page, {total, words, chars, pending, active, memory}){
  const content = id => page.ids.get(id).textContent;
  assert.equal(content('learningTotal'), `字库共 ${total} 个练习字`);
  assert.equal(content('learningParentTotal'), `家长录入 ${words} 个词语 · ${chars} 个字`);
  assert.equal(content('learningPendingCount'), `${pending} 字`);
  assert.equal(content('learningActiveCount'), `${active} 字`);
  assert.equal(content('learningMemoryCount'), `${memory} 字`);
}

async function checkOverview(){
  const page = environment({initialSave});
  await flush();
  page.tap('settingsBtn');
  assertCounts(page, {total: 5, words: 2, chars: 4, pending: 1, active: 2, memory: 2});

  openDetails(page, 'learningPendingDetails');
  openDetails(page, 'learningActiveDetails');
  openDetails(page, 'learningMemoryDetails');
  const pendingList = page.ids.get('learningPendingList');
  const activeList = page.ids.get('learningActiveList');
  const memoryList = page.ids.get('masteredList');
  assert.match(pendingList.innerHTML, /荷/u, 'Wrong-only practice belongs in pending');
  assert.doesNotMatch(pendingList.innerHTML, /aria-label="[12] 星/u);
  assert.match(activeList.innerHTML, /花/u);
  assert.match(activeList.innerHTML, /因/u);
  assert.match(activeList.innerHTML, /aria-label="1 星，已通过 1 天"/u, 'Duplicate dates earn one star');
  assert.match(activeList.innerHTML, /aria-label="2 星，已通过 2 天"/u);
  assert.doesNotMatch(activeList.innerHTML, /止/u, 'Retired partial items are outside the overview');
  assert.match(activeList.innerHTML, /原因 &lt;b&gt; &amp; &quot;/u, 'Saved cue text is escaped');
  assert.match(memoryList.innerHTML, /理/u, 'A standalone character has no cue word and still counts');
  assert.match(memoryList.innerHTML, /夕/u, 'A retired mastered character still counts');

  const batchInput = page.ids.get('batchInput');
  batchInput.value = '乙方的乙 yǐ';
  page.tap('batchAddBtn');
  assertCounts(page, {total: 6, words: 3, chars: 5, pending: 2, active: 2, memory: 2});
  assert.match(pendingList.innerHTML, /乙方/u, 'Import refreshes the open list immediately');

  batchInput.value = '花朵的花 huā';
  page.tap('batchAddBtn');
  assertCounts(page, {total: 6, words: 4, chars: 5, pending: 2, active: 2, memory: 2});
  assert.match(activeList.innerHTML, /花朵/u, 'Re-import replaces the cue without duplicating the target');
  assert.match(activeList.innerHTML, /aria-label="1 星，已通过 1 天"/u, 'Re-import preserves learning evidence');
  await flush();
}

async function checkPendingPriority(){
  const bankOrder = [...'页敲荷夕月栽固犬'];
  const page = environment({initialSave:{
    ...initialSave,
    bank:bankOrder.map(char => ({char, pinyin:'zì', passedDays:[],
      ...(char === '荷' ? {stuck:true, stuckDay:today, wrongToday:3, wrongDay:today} : {}) })),
    priorityQueue:[
      {char:'荷', pinyin:'hé', addedDay:today},
      {char:'犬', pinyin:'quǎn', addedDay:today},
      {char:'夕', pinyin:'xī', addedDay:thirdDay, completedDay:today},
      {char:'月', pinyin:'yuè', addedDay:thirdDay},
      {char:'固', pinyin:'gù', addedDay:today},
    ],
  }});
  await flush();
  const deleteRequest = page.context.document.createElement('button');
  deleteRequest.className = 'del';
  // The later input is now first; remove 栽 (the second new request) below.
  deleteRequest.dataset.i = '1';
  const taught = page.context.document.createElement('button');
  taught.className = 'btn-taught';
  taught.dataset.ch = '荷';
  page.ids.get('stuckList').appendChild(taught);

  page.tap('settingsBtn');
  openDetails(page, 'learningPendingDetails');
  const assertOrder = (priorities, regular) => {
    const list = page.ids.get('learningPendingList').innerHTML;
    const rows = [...list.matchAll(/<li class="learning-chip"><b>(.)<\/b>(.*?)<\/li>/gu)];
    assert.deepEqual(rows.map(row => row[1]), [...priorities, ...regular]);
    assert.deepEqual(rows.filter(row => row[2].includes('>今日优先</span>')).map(row => row[1]), [...priorities]);
    assert.deepEqual(JSON.parse(page.run('JSON.stringify(state.bank.map(item => item.char))')), bankOrder);
  };
  assertOrder('犬固月', '页敲荷夕栽');

  page.ids.get('queueList').appendChild(deleteRequest);
  page.ids.get('batchInput').value = '栽树的栽 zāi，敲门的敲 qiāo';
  page.tap('batchAddBtn');
  assertOrder('敲栽犬固月', '页荷夕');
  deleteRequest.remove();
  deleteRequest.dispatch('pointerup');
  assertOrder('敲犬固月', '页荷夕栽');
  taught.remove();
  taught.dispatch('pointerup');
  assertOrder('敲荷犬固月', '页夕栽');

  page.advance(24 * 60 * 60 * 1000);
  page.tap('settingsBtn');
  assertOrder('敲荷犬固月', '页夕栽');
  assert.equal(page.run("parentPriorityEntries().some(request => request.char === '夕')"), false,
    'A task completed on a later calendar day remains complete after another rollover');
}

async function checkAutomaticSentences(){
  const page = environment({mode:'offline', location:{protocol:'file:', href:'file:///preview/index.html'}});
  await flush();
  page.tap('settingsBtn');
  // Keep 悄 as the first playable cue by making it the latest typed entry.
  page.ids.get('batchInput').value = '栏杆牌的栏 lán，嗅觉的嗅 xiù，悄悄的悄 qiāo';
  page.tap('batchAddBtn');

  const queue = page.ids.get('queueList').innerHTML;
  assert.match(queue, /悄悄<small>[^<]+已保存例句/u);
  assert.match(queue, /嗅觉<small>[^<]+已保存例句/u);
  for(const [char,sentence] of [
    ['悄','大家悄悄走进房间，怕吵醒熟睡的宝宝。'],
    ['嗅','小狗的嗅觉很灵敏，能闻到藏在盒子里的饼干。'],
  ]){
    page.context.reviewedOverviewChar = char;
    assert.equal(page.run('state.bank.find(item=>item.char===reviewedOverviewChar).sentence'),sentence);
    assert.equal(page.run('state.priorityQueue.find(item=>item.char===reviewedOverviewChar).sentence'),sentence,
      'A saved label represents the actual reviewed hint in both learning and request records');
  }
  assert.match(queue, /栏杆牌<small>[^<]+听写提示已就绪/u);
  assert.doesNotMatch(queue, /加例句|换例句|暂无例句/u);
  page.tap('closePanelBtn');
  assert.equal(page.run('currentItem.char'), '悄');
  assert.equal(page.ids.get('pinyinTag').textContent, 'qiāoqiāo');
  assert.equal(page.ids.get('sentenceBtn').hidden, false);
  page.tap('sentenceBtn');
  assert.match(page.spoken.at(-1), /悄悄走进房间/u);
  assert.equal(page.context.window.hanziAiSentenceClient, undefined);
  assert.ok(page.network.every(call => !String(call.url).includes('openrouter.ai')));
  await flush();
}

async function checkTodayLearning(){
  const save = {
    ...initialSave, herbalistStage:'herbs',
    sessionProgress:{version:1, day:today, roundId:'today-fixture', passedCount:4},
    priorityQueue:[
      {char:'荷', pinyin:'hé', word:'荷花', addedDay:today},
      {char:'花', pinyin:'huā', word:'荷花', addedDay:today, completedDay:today},
      {char:'理', pinyin:'lǐ', addedDay:firstDay, completedDay:thirdDay},
    ],
    bank:initialSave.bank.map(item => {
      if(item.char === '花') return {...item, passedDays:[firstDay, today, today]};
      if(item.char === '因') return {...item, passedDays:undefined, history:[{day:today, outcome:'retest-pass'}]};
      return item;
    }),
  };
  const page = environment({initialSave:save});
  await flush();
  page.context.dailyFixture = JSON.stringify(save);
  page.run('applyProgressToPage(parseSavedState(dailyFixture), true)');
  const content = id => page.ids.get(id).textContent;
  const bar = page.ids.get('todayLevelBar');
  const expectToday = (practiced, passes, levelPasses, plan) => {
    assert.equal(content('todayPassed'), `今天练了 ${practiced} 个字 · 已通过 ${passes} 个`);
    assert.equal(content('todayLevel'), `本关已通过 ${levelPasses} / 20 次`);
    assert.equal(bar.max, 20);
    assert.equal(bar.value, levelPasses);
    assert.equal(content('todayParentPlan'), plan);
  };

  page.tap('settingsBtn');
  expectToday(3, 2, 4, '家长安排 2 个字 · 已完成 1 个 · 剩余 1 个');

  page.ids.get('batchInput').value = '荷花的花 huā';
  page.tap('batchAddBtn');
  expectToday(3, 2, 4, '家长安排 2 个字 · 已完成 0 个 · 剩余 2 个');
  page.tap('closePanelBtn');
  assert.equal(page.run('currentItem.char'), '花');
  page.run('handleAttemptResult(true)');
  page.tap('settingsBtn');
  expectToday(3, 2, 5, '家长安排 2 个字 · 已完成 1 个 · 剩余 1 个');

  page.advance(24 * 60 * 60 * 1000);
  page.tap('settingsBtn');
  expectToday(0, 0, 5, '家长安排 1 个字 · 已完成 0 个 · 剩余 1 个');
  assert.deepEqual(Array.from(page.run('parentPriorityEntries().map(request => request.char)')), ['荷'],
    'Yesterday’s unfinished task carries forward, while both completed requests stay complete');
}

async function checkRelearnCheckbox(){
  const oldDays = [firstDay, secondDay, thirdDay];
  const oldHistory = oldDays.map(day => ({day, outcome:'first-try'}));
  const page = environment({initialSave:{
    bankVersion:5, dailyCount:10, scenesUnlocked:0, priorityQueue:[],
    bank:[
      {char:'固', pinyin:'gù', word:'牢固', fromParent:true, box:4, interval:14,
        lastSeen:thirdDay, history:oldHistory, passedDays:oldDays, wrongToday:0},
      {char:'犬', pinyin:'quǎn', word:'犬牙', box:1, interval:0, lastSeen:null, history:[], passedDays:[]},
    ],
  }});
  await flush();
  page.tap('settingsBtn');
  openDetails(page, 'learningPendingDetails');
  openDetails(page, 'learningActiveDetails');
  openDetails(page, 'learningMemoryDetails');
  const readItem = () => JSON.parse(page.run("JSON.stringify(state.bank.find(item => item.char === '固'))"));
  assert.equal(page.ids.get('learningMemoryCount').textContent, '1 字');
  assert.equal(page.run("masteryDays(state.bank.find(item => item.char === '固')).length"), 3);

  const checkbox = page.ids.get('batchRelearn');
  assert.equal(checkbox.tagName, 'INPUT', 'Exercise the actual rendered relearn checkbox');
  checkbox.checked = true;
  page.ids.get('batchInput').value = '牢固的固 gù';
  page.tap('batchAddBtn');

  const readded = readItem();
  assert.deepEqual(readded.history, oldHistory, 'An explicit school-error report preserves past practice evidence');
  assert.deepEqual(readded.passedDays, oldDays, 'Old formal pass dates remain historical evidence');
  assert.equal(readded.masteryReset, undefined, 'Relearning does not invent an in-game wrong verdict');
  assert.equal(readded.wrongToday, 0);
  assert.equal(readded.relearnStart.day, today);
  assert.ok(Number.isSafeInteger(readded.relearnStart.at));
  assert.equal(page.run("masteryDays(state.bank.find(item => item.char === '固')).length"), 0);
  assert.equal(page.ids.get('learningMemoryCount').textContent, '0 字');
  assert.match(page.ids.get('learningPendingList').innerHTML, /<b>固<\/b>/u);
  assert.match(page.ids.get('queueList').innerHTML, /待完成，跨日保留 · 重新巩固 0\/3 天/u);
  assert.match(page.ids.get('batchMsg').textContent, /重新巩固三个不同日子/u);
  assert.equal(page.run("state.priorityQueue[0].relearn"), true);
  assert.deepEqual(JSON.parse(page.run('JSON.stringify(state.priorityQueue[0].relearnStart)')), readded.relearnStart);

  page.tap('closePanelBtn');
  assert.equal(page.run('currentItem.char'), '固');
  page.run('handleAttemptResult(true)');
  page.tap('settingsBtn');
  assert.equal(page.run("masteryDays(state.bank.find(item => item.char === '固')).length"), 1);
  assert.equal(page.ids.get('todayParentPlan').textContent, '家长安排 1 个字 · 已完成 1 个 · 剩余 0 个');
  assert.match(page.ids.get('queueList').innerHTML, /今天已完成，明天继续 · 重新巩固 1\/3 天/u);
  assert.equal(page.run('parentPriorityEntries().length'), 0, 'Do not repeat the completed relearn task on the same day');
  assert.deepEqual(readItem().history, [...oldHistory, {day:today, outcome:'first-try'}]);

  for(let stars = 1; stars < 3; stars++){
    page.advance(24 * 60 * 60 * 1000);
    page.tap('settingsBtn');
    assert.equal(page.ids.get('todayParentPlan').textContent, '家长安排 1 个字 · 已完成 0 个 · 剩余 1 个');
    assert.match(page.ids.get('queueList').innerHTML,
      new RegExp('待完成，跨日保留 · 重新巩固 ' + stars + '/3 天', 'u'));
    assert.equal(page.run('nextParentPriority().char'), '固', 'The same relearn request resumes on each new day');
    page.tap('closePanelBtn');
    page.tap('continueBtn');
    assert.equal(page.run('currentItem.char'), '固');
    page.run('handleAttemptResult(true)');
    page.tap('settingsBtn');
    assert.equal(page.run("masteryDays(state.bank.find(item => item.char === '固')).length"), stars + 1);
    assert.equal(page.run('parentPriorityEntries().length'), 0);
  }
  assert.equal(page.ids.get('learningMemoryCount').textContent, '1 字');
  assert.match(page.ids.get('queueList').innerHTML, /今天已完成 · 重新巩固 3\/3 天/u);
  assert.doesNotMatch(page.ids.get('queueList').innerHTML, /明天继续/u);
  page.advance(24 * 60 * 60 * 1000);
  page.tap('settingsBtn');
  assert.equal(page.ids.get('todayParentPlan').textContent, '没有待完成的家长安排');
  assert.equal(page.run('parentPriorityEntries().length'), 0);
  assert.doesNotMatch(page.ids.get('queueList').innerHTML, /重新巩固/u);
  assert.deepEqual(readItem().history.slice(0, oldHistory.length), oldHistory);
  assert.deepEqual(readItem().passedDays.slice(0, oldDays.length), oldDays);
  await flush();
}

Promise.resolve().then(checkOverview).then(checkPendingPriority).then(checkAutomaticSentences).then(checkTodayLearning)
  .then(checkRelearnCheckbox).then(() => {
  console.log('Learning overview: carried parent work, completed-task persistence, relearn checkbox and three-day lifecycle, distinct-day progress, and offline sentences passed.');
}).catch(error => { console.error(error); process.exitCode = 1; });
