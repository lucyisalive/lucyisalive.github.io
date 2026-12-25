'use strict';

// Run the page's actual parent enqueue, next-question, and result functions.
// DOM/audio boundaries are inert; scheduling and learning code are not copied.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const html = process.argv.includes('--source') ? require('../tools/build-page.cjs').buildPage().html : read('index.html');
const clone = value => JSON.parse(JSON.stringify(value));
function section(start, end) {
  const a = html.indexOf(start), b = html.indexOf(end, a);
  assert.ok(a >= 0 && b > a, 'Missing actual source: ' + start);
  return html.slice(a, b);
}
function seeded(seed) {
  let n = seed >>> 0;
  return () => ((n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296);
}
let clockTime = new Date(2026, 10, 2, 12).getTime();
class FixedDate extends Date {
  constructor(...args) { super(...(args.length ? args : [clockTime])); }
  static now() { return clockTime; }
}
function element(id) {
  const classes = new Set();
  return { id, value: '', innerHTML: '', textContent: '', className: '', style: {},
    classList: { add: name => classes.add(name), remove: name => classes.delete(name),
      contains: name => classes.has(name), clear: () => classes.clear() } };
}
const ui = {};
for (const id of ['progressPath', 'resultBanner', 'continueBtn', 'timerRing', 'pinyinTag', 'statusLine',
  'submitBtn', 'clearBtn', 'sentenceBtn', 'batchInput', 'batchMsg',
  'batchAddBtn', 'closePanelBtn', 'restartBtn', 'panelOverlay', 'finale', 'playzone']) ui[id] = element(id);
const saved = new Map(), handlers = new Map();
const math = Object.create(Math); math.random = seeded(70);
const feedback = { reset() {}, celebrate() {}, playCorrect() {}, playWrong() {} };
const context = vm.createContext({
  ...ui, window: { HanziGameFeedback: feedback, HanziSentenceHints: { get: item => item.sentence || '' } },
  Date: FixedDate, Math: math,
  clearInterval() {},
  localStorage: { getItem: key => saved.get(key) || null, setItem: (key, value) => saved.set(key, value) },
  onTap: (el, handler) => handlers.set(el.id, handler),
});
for (const file of ['hanzi-data.js', 'curriculum-hanzi-data.js', 'curriculum-data.js', 'pinyin-data.js', 'practice-selector.js', 'shared-learning.js']) {
  vm.runInContext(read(file), context, { filename: file });
}
const run = source => vm.runInContext(source, context);
const plain = source => clone(run(source));
run(section('function todayStr(){', '// ---------- default character bank ----------'));
run(section('function newBankItem(', '// ---------- freehand drawing surface'));
run(section('function parentPriorityEntries(){', '// ---------- door state ----------'));
run(section('function reviewedCueWord(item){', 'function speakPrompt(){'));
run(section('function hintFor(item){', '// ---------- main flow ----------'));
run(section('function feedbackCall(', 'let activeSpeech = null;'));
run(`let strokesPoints=[];let isDrawing=false;let finaleCalls=0;let finaleBankEmpty=false;
  function stopPromptSpeech(){} function setDoorClosed(){} function setDoorOpen(){}
  function showGlowChar(){} function showDemoGlyph(){} function setWritingView(){} function renderQueueList(){}
  function renderTodayLearning(){} function renderLearningOverview(){}
  function clearCanvas(){strokesPoints=[];} function getCharData(){return Promise.resolve({});}
  function startTeachingRound(){} function applyScene(){}
  function showFinale(bankEmpty){finaleCalls++;finaleBankEmpty=!!bankEmpty;finale.classList.add('show');}`);
run(section('function loadNextDoor(){', 'function startTeachingRound(){'));
run(section('let pinyinLoading =', 'function renderQueueList(){'));
run(section('const PY_LETTERS =', 'onTap(inkCopyBtn,'));
run(section('onTap(batchAddBtn,', 'onTap(saveProgressBtn,'));
run(section('onTap(restartBtn,', '// ---------- settings panel ----------'));
run(section('onTap(closePanelBtn,', '// ---------- pinyin ----------'));
const initialState = plain('state');
const TODAY = run('todayStr()');
const request = (char, word = char, pinyin = 'zì', sentence) => ({ char, word, pinyin,
  ...(sentence === undefined ? {} : { sentence }) });
function reset(state = initialState) {
  clockTime = new Date(2026, 10, 2, 12).getTime();
  context.testState = clone(state); context.testRandom = seeded(90);
  run(`state=testState;passedCount=0;activeRoundGoal=ROUND_GOAL;currentItem=null;currentMode='free';currentRound=1;
    stepIndex=0;stepAttempts=0;pendingRetests=[];priorityConsumedToday=new Set();
    selectionSession=window.HanziPracticeSelector.createSession(testRandom);
    currentParentRequestId=null;parentQueueChanged=false;strokesPoints=[];isDrawing=false;finaleCalls=0;finaleBankEmpty=false;
    syncRoundId='';syncRoundDay=todayStr();syncRoundCompleted=false;syncSceneAwarded=false;`);
  for (const el of Object.values(ui)) { el.value = ''; el.innerHTML = ''; el.classList.clear(); }
}
function enqueue(items) { context.testItems = items; return run('enqueueParentItems(testItems)'); }
function enqueueChars(text) { enqueue([...text].map(char => request(char))); }
const current = () => plain('currentItem');
const next = () => run('loadNextDoor()');
const answer = ok => { context.testAnswer = ok; run('handleAttemptResult(testAnswer)'); };
const bankItem = char => { context.testChar = char; return plain('state.bank.find(item=>item.char===testChar)'); };
const queue = () => plain('state.priorityQueue');
const priority = () => plain('nextParentPriority() || null');
const close = () => handlers.get('closePanelBtn')();
const restart = () => handlers.get('restartBtn')();

// Enqueue updates context in place, not the accumulated learning record.
const keep = { box: 4, interval: 14, lastSeen: '2026-10-12', history: [{ day: '2026-10-12', outcome: 'first-try' }],
  passedDays: ['2026-09-01', '2026-09-08', TODAY], wrongToday: 2, wrongDay: TODAY,
  stuck: false, stuckDay: '2026-09-01', customMemo: { note: '完整保留' } };
reset();
context.keep = clone(keep);
run("Object.assign(state.bank[0],keep,{retired:true,sentence:'原句'});currentItem=state.bank[0];");
const target = current().char;
context.testItems = [request(target, '新词' + target, 'xīn', '新的提示句')];
run('enqueueParentItems(testItems)');
assert.equal(run('currentItem === state.bank[0]'), true, 'Do not replace the learning object');
const updated = bankItem(target);
for (const key of Object.keys(keep)) assert.deepEqual(updated[key], keep[key], 'Enqueue changed learning field: ' + key);
assert.equal(updated.word, '新词' + target);
assert.equal(updated.pinyin, 'xīn'); assert.equal(updated.sentence, '新的提示句');
assert.equal(updated.fromParent, true); assert.equal(updated.retired, false);
assert.equal(queue()[0].addedDay, TODAY); assert.equal(queue()[0].completedDay, null);
assert.ok(queue()[0].requestId);

// Later entries, including the final occurrence of a duplicate, go first.
reset(); enqueueChars('山石');
enqueue([request('林', '树林'), request('森', '森林'), request('林', '林海')]);
assert.deepEqual(queue().map(item => item.char), [...'林森石山']);
assert.equal(queue()[0].word, '林海');
assert.equal(plain("state.bank.filter(item=>item.char==='林')").length, 1);
enqueue([request('林', '林海')]);
const sameSentence = '树林里有小鸟。';
enqueue([request('林', '林海', 'lín', sameSentence)]);
enqueue([request('林', '林海', 'lín')]);
assert.equal(bankItem('林').sentence, sameSentence, 'Same-word requeue keeps a custom sentence');
enqueue([request('林', '树林', 'lín')]);
assert.equal(bankItem('林').sentence, undefined, 'A new word must not inherit the old word sentence');
assert.equal(enqueue([request('老师'), request(''), { char: '生', pinyin: '' }, request('字')]), 1);

// The unified input accepts one or many prompts and persists them immediately.
reset();
ui.batchInput.value = '飞龙的龙 lóng';
handlers.get('batchAddBtn')();
assert.equal(bankItem('龙').fromParent, true);
assert.equal(bankItem('龙').word, '飞龙');
assert.equal(bankItem('龙').pinyin, 'lóng');
assert.equal(queue()[0].char, '龙'); assert.equal(queue()[0].addedDay, TODAY);
assert.equal(ui.batchInput.value, '');
assert.equal(JSON.parse(saved.get(run('SAVE_KEY'))).priorityQueue[0].word, '飞龙');
ui.batchInput.value = '智慧的慧；警察的警；智慧的慧';
handlers.get('batchAddBtn')();
assert.deepEqual(queue().slice(0, 2).map(item => item.char), [...'慧警']);
assert.equal(queue().filter(item => item.char === '慧').length, 1);
assert.equal(bankItem('警').word, '警察');
assert.ok(saved.has(run('SAVE_KEY')));

// Dictation punctuation separates complete prompts without becoming part of a word.
reset();
ui.batchInput.value = '。，耗费的费。大量的量，智慧的智，';
handlers.get('batchAddBtn')();
assert.deepEqual(queue().map(({ char, word }) => [char, word]), [
  ['智', '智慧'], ['量', '大量'], ['费', '耗费'],
]);
assert.equal(ui.batchInput.value, '');
assert.doesNotMatch(ui.batchMsg.textContent, /没认出/);

// Preserve manual pinyin and the word-space-character form alongside separators.
reset();
ui.batchInput.value = '「单薄的薄：bó」……智慧 智:费用的费:fei4？！量．\n山';
handlers.get('batchAddBtn')();
assert.deepEqual(queue().map(item => item.char), [...'山量费智薄']);
assert.equal(bankItem('薄').pinyin, 'bó');
assert.equal(bankItem('智').word, '智慧');
assert.equal(bankItem('费').pinyin, 'fei4');
assert.equal(ui.batchInput.value, '');

// Every requested item runs before random questions, but a level ends at twenty
// actual passes. The remaining same-day requests keep their order and identity.
const batch = [...'慧警藏器燃澡霎薄燕辩类收历山石林森江河湖海雨雪'];
const arrangedBatch = [...batch].reverse();
reset({ ...initialState, dailyCount:30 }); enqueueChars(batch.join(''));
const originalRequests = queue();
for (let i = 0; i < 20; i++) {
  next();
  assert.equal(run('finaleCalls'), 0);
  assert.equal(current().char, arrangedBatch[i]);
  assert.equal((ui.progressPath.innerHTML.match(/class="progress-dot/g) || []).length, 20);
  answer(true);
}
assert.equal(run('passedCount'), 20);
assert.ok(queue().slice(0, 20).every(item => item.completedDay === TODAY));
next(); assert.equal(run('finaleCalls'), 1);
assert.equal(run('state.dailyCount'), 30, 'Leave a compatible saved legacy goal intact');
assert.deepEqual(queue().slice(20), originalRequests.slice(20), 'Do not consume the next level’s priority requests');
restart(); assert.equal(run('passedCount'), 0); assert.equal(ui.finale.classList.contains('show'), false);
for (const expected of originalRequests.slice(20)) {
  assert.equal(current().char, expected.char);
  assert.equal(run('currentParentRequestId'), expected.requestId);
  answer(true); next();
}
assert.equal(run('passedCount'), 3);
assert.ok(queue().every(item => item.completedDay === TODAY));

// A smaller legacy target does not end a live level early, but an exhausted
// pool with fewer than twenty available characters ends without repeating passes.
reset({ ...initialState, dailyCount:1, bank:initialState.bank.slice(0, 2) });
next(); const firstOfTwo = current().char; answer(true); next();
assert.notEqual(current().char, firstOfTwo); assert.equal(run('finaleCalls'), 0);
answer(true); next();
assert.equal(run('passedCount'), 2); assert.equal(run('finaleCalls'), 1); assert.equal(run('finaleBankEmpty'), true);

// A mastered/repeated character gets a new test, not a reset of its old passes.
reset();
run("Object.assign(state.bank[0],{passedDays:['2026-09-01','2026-09-08','2026-09-15'],history:[{day:'2026-09-15',outcome:'first-try'}],box:5,interval:21,lastSeen:'2026-09-15'});");
const mastered = plain('state.bank[0]'); enqueue([request(mastered.char)]); next();
assert.equal(current().char, mastered.char); answer(true);
assert.deepEqual(bankItem(mastered.char).history[0], mastered.history[0]);
assert.deepEqual(bankItem(mastered.char).passedDays, [...mastered.passedDays, TODAY]);
const firstId = queue()[0].requestId;
enqueue([request(mastered.char)]);
assert.notEqual(queue()[0].requestId, firstId);
next(); assert.equal(current().char, mastered.char); answer(true);
assert.equal(bankItem(mastered.char).passedDays.filter(day => day === TODAY).length, 1);
assert.equal(bankItem(mastered.char).history.length, 3);
assert.equal(priority(), null);

// A pass today is excluded from ordinary practice but explicit requeue overrides it.
reset();
const passedToday = initialState.bank[0].char;
context.testChar = passedToday; run('state.bank.find(item=>item.char===testChar).passedDays=[todayStr()];');
assert.ok(Array.from({ length: 15 }, () => run('pickNextChar().char')).every(char => char !== passedToday));
enqueue([request(passedToday)]); assert.equal(run('pickNextChar().char'), passedToday);

// The first and second stars each earn a next-calendar-day review.
const nextMorning = new Date(2026, 10, 3, 12).getTime();
const thirdMorning = new Date(2026, 10, 4, 12).getTime();
const reviewItem = (char, overrides = {}) => ({ ...plain(`newBankItem(${JSON.stringify(char)}, 'zì')`), ...overrides });
const dragonStars = () => plain("masteryDays(state.bank.find(item => item.char === '龙'))");
for (const mode of ['free', 'retest']) {
  reset({ ...initialState, bank: [reviewItem('龙'), reviewItem('山')] });
  run(`presentDoor(state.bank[0], '${mode}', 1);`);
  answer(true);
  assert.equal(bankItem('龙').interval, 1, `First formal pass in ${mode} mode is due next day`);
  assert.deepEqual(bankItem('龙').passedDays, [TODAY]);
  assert.deepEqual(dragonStars(), [TODAY]);
  const savedFirstPass = plain('state');
  next(); assert.equal(current().char, '山', 'Passed characters do not get an ordinary repeat on the same day');

  reset(savedFirstPass); clockTime = nextMorning;
  next(); assert.equal(current().char, '龙'); answer(true);
  assert.deepEqual(bankItem('龙').passedDays, [TODAY, run('todayStr()')]);
  assert.equal(bankItem('龙').interval, 1, 'The second star is also due next day');
}

// The same open page can carry yesterday's selection history into the new day.
reset({ ...initialState, bank: [reviewItem('龙'), reviewItem('山')] });
enqueueChars('龙');
next(); assert.equal(current().char, '龙'); answer(true);
clockTime = nextMorning;
next(); assert.equal(current().char, '龙', 'Next-day review survives an overnight tab that has already shown the word');

// Older saves become due the next day even with a legacy longer interval.
// Among due work, an older waiting date wins; normal fresh slots still exist.
for (const [interval, outcome, box, dates] of [
  [4, 'first-try', 2, [TODAY]], [2, 'retest-pass', 1, [TODAY]],
  [7, 'first-try', 3, ['2026-10-29', TODAY]],
]) {
  const savedReview = reviewItem('龙', { interval, box, lastSeen: TODAY,
    history: dates.map(day => ({ day, outcome })), passedDays: dates });
  const olderReview = reviewItem('海', { interval: 1, box: 0, lastSeen: '2026-10-28',
    history: [{ day: '2026-10-28', outcome: 'abandoned' }] });
  reset({ ...initialState, bank: [olderReview, reviewItem('山'), savedReview] });
  clockTime = nextMorning;
  enqueueChars('林');
  next(); assert.equal(current().char, '林', 'The parent request is still the first question'); answer(true);
  next(); assert.equal(current().char, '山', 'A fresh slot follows the first parent question');
  answer(true);
  next(); assert.equal(current().char, '海', 'The earliest due date wins regardless of box');
  answer(true);
  next(); assert.equal(current().char, '龙', `A legacy ${interval}-day save is still due after the older review`);
}

// A valid miss retires current stars immediately, while earlier formal passes
// remain in the history. Teaching only prepares for the unaided retest.
const originalDragonDays = ['2026-10-24', '2026-10-25', TODAY];
const fillerProgress = { box:3, interval:7, lastSeen:'2026-10-14', passedDays:['2026-10-13', '2026-10-14'] };
reset({ ...initialState, bank: [reviewItem('龙', { box:4, interval:14, lastSeen:TODAY,
  history:originalDragonDays.map(day => ({day, outcome:'first-try'})), passedDays:originalDragonDays }),
  reviewItem('山', fillerProgress), reviewItem('石', fillerProgress)] });
assert.deepEqual(dragonStars(), originalDragonDays);
enqueueChars('龙'); next(); answer(true);
enqueueChars('龙'); next();
const requestAfterMastery = run('currentParentRequestId');
clockTime += 1000; answer(false);
assert.deepEqual(dragonStars(), []);
assert.equal(run('isMastered(currentItem)'), false);
assert.equal(bankItem('龙').wrongToday, 1, 'Reset happens on the first mistake, before parking');
assert.equal(queue()[0].completedDay, null);
assert.deepEqual(bankItem('龙').passedDays, originalDragonDays);
const savedAfterMistake = JSON.parse(saved.get(run('SAVE_KEY')));

answer(true);
assert.deepEqual(dragonStars(), [], 'Guided writing does not earn a star');
run('stepIndex=TEACHING_STEPS.length-1;'); answer(true);
assert.deepEqual(dragonStars(), [], 'Unaided teaching only queues the retest');
for (let i = 0; i < 2; i++) {
  next(); assert.notEqual(current().char, '龙'); answer(true);
}
next(); assert.equal(current().char, '龙');
assert.equal(run('currentMode'), 'retest');
assert.equal(run('currentParentRequestId'), requestAfterMastery);
clockTime += 1000; answer(true);
assert.deepEqual(dragonStars(), [TODAY], 'A formal pass after the mistake starts a new streak on the same date');
assert.equal(queue()[0].completedDay, TODAY);
enqueueChars('龙'); next(); clockTime += 1000; answer(true);
assert.deepEqual(dragonStars(), [TODAY], 'A second pass on that date cannot give another star');
assert.deepEqual(bankItem('龙').passedDays, originalDragonDays);

const secondDay = '2026-11-03', thirdDay = '2026-11-04';
reset(plain('state')); clockTime = nextMorning;
next(); assert.equal(current().char, '龙'); answer(true);
assert.deepEqual(dragonStars(), [TODAY, secondDay]);
assert.equal(run('isMastered(currentItem)'), false);
reset(plain('state')); clockTime = thirdMorning;
next(); assert.equal(current().char, '龙'); answer(true);
assert.deepEqual(dragonStars(), [TODAY, secondDay, thirdDay]);
assert.equal(run('isMastered(currentItem)'), true);
assert.deepEqual(bankItem('龙').passedDays, [...originalDragonDays, secondDay, thirdDay]);

context.testSaved = savedAfterMistake;
const reopenedAfterMistake = plain('migrateState(testSaved)');
reset({ ...reopenedAfterMistake, bank: reopenedAfterMistake.bank.filter(item => item.char === '龙'), priorityQueue: [] });
assert.deepEqual(dragonStars(), [], 'The written save carries the reset across reopening');
next(); assert.equal(current().char, '龙', 'Historical same-day passes no longer exclude a reset word');
clockTime += 2000; answer(true);
assert.deepEqual(dragonStars(), [TODAY], 'An independent formal pass also restarts the streak');
assert.deepEqual(bankItem('龙').passedDays, originalDragonDays);

// Stuck means blocked until the explicit "我讲过了" action. Readding cannot erase
// the previous failures, and a two-wrong item still parks on its next wrong answer.
reset();
const stuckChar = initialState.bank[0].char;
context.testChar = stuckChar;
run('Object.assign(state.bank[0],{stuck:true,stuckDay:todayStr(),wrongToday:3,wrongDay:todayStr()});');
enqueue([request('龙'), request(stuckChar)]);
assert.equal(bankItem(stuckChar).wrongToday, 3); assert.equal(bankItem(stuckChar).stuck, true);
assert.equal(priority().char, '龙');
reset(); context.testChar = stuckChar;
run('Object.assign(state.bank[0],{wrongToday:2,wrongDay:todayStr()});');
enqueue([request(stuckChar)]); next(); answer(false);
assert.equal(bankItem(stuckChar).wrongToday, 3); assert.equal(bankItem(stuckChar).stuck, true);
assert.equal(bankItem(stuckChar).history.at(-1).outcome, 'abandoned');
assert.equal(queue()[0].completedDay, null); assert.equal(run('passedCount'), 0);
assert.equal(priority(), null, 'Parked practice must wait for the parent');

// A completed flag from an older version must not strand an explicitly
// requeued mastered character after the parent explains the mistake.
const taught = { id: 'parent-taught', dataset: { ch: stuckChar } };
context.stuckList = { innerHTML: '', querySelectorAll(selector) {
  return selector === '.btn-taught' && this.innerHTML.includes('我讲过了') ? [taught] : [];
} };
context.queueList = { innerHTML: '', querySelectorAll() { return []; } };
run(section('function escapeText(value){', 'function renderAiSentenceStatus(){'));
run(`Object.assign(state.bank.find(item=>item.char===testChar),{
  passedDays:['2026-09-01','2026-09-08','2026-09-15']});
  state.priorityQueue[0].completedDay=todayStr(); renderQueueList(); renderStuckList();`);
assert.match(context.queueList.innerHTML, /我讲过了/);
assert.doesNotMatch(context.queueList.innerHTML, /今天已完成/);
const parkedRequest = queue()[0].requestId;
const originalPassDays = bankItem(stuckChar).passedDays;
handlers.get(taught.id)();
assert.notEqual(priority().requestId, parkedRequest, 'Returning a completed request creates a fresh identity safe from stale sync');
assert.equal(queue()[0].completedDay, null);
assert.deepEqual(bankItem(stuckChar).passedDays, originalPassDays);
assert.equal(bankItem(stuckChar).wrongToday, 0);
next(); assert.equal(current().char, stuckChar);
answer(true); assert.equal(queue()[0].completedDay, TODAY);

// Ordinary work already on screen cannot complete a newer request for that char.
reset(); run("presentDoor(state.bank[0],'free',1);");
const ordinaryChar = current().char;
enqueue([request(ordinaryChar)]); const queuedWhileWriting = queue()[0].requestId;
run('strokesPoints=[[{x:10,y:10},{x:20,y:20}]];'); answer(true);
assert.equal(queue()[0].completedDay, null);
next(); assert.equal(run('currentParentRequestId'), queuedWhileWriting); answer(true);
assert.equal(queue()[0].completedDay, TODAY);

// Readding an in-flight priority creates a new identity; the old result must not
// silently consume that replacement request.
reset(); enqueueChars('龙'); next(); const inFlight = run('currentParentRequestId');
enqueue([request('龙', '龙舟')]); const replacement = queue()[0].requestId;
assert.notEqual(replacement, inFlight); answer(true);
assert.equal(queue()[0].completedDay, null);
next(); assert.equal(run('currentParentRequestId'), replacement); answer(true);
assert.equal(queue()[0].completedDay, TODAY);

// An unaided retest runs after its two real fillers even when more urgent
// parent work waits. Its captured request identity survives teaching and delay.
reset(); enqueueChars('林石山龙'); next();
const delayedId = run('currentParentRequestId');
answer(false); run('stepIndex=TEACHING_STEPS.length-1;'); answer(true);
assert.equal(plain('pendingRetests')[0].parentRequestId, delayedId);
assert.equal(run('passedCount'), 0, 'Blind teaching success is not a formal pass');
assert.equal(queue()[0].completedDay, null);
next(); assert.equal(current().char, '山'); answer(true);
next(); assert.equal(current().char, '石'); answer(true);
assert.equal(plain('pendingRetests')[0].fillersSeen, 2);
next(); assert.equal(current().char, '龙'); assert.equal(run('currentMode'), 'retest');
assert.equal(run('currentParentRequestId'), delayedId); answer(true);
assert.equal(queue().find(item => item.char === '龙').completedDay, TODAY);
next(); assert.equal(current().char, '林', 'Remaining urgent tasks resume after the ready retest'); answer(true);

// If no other independent character is available, run the waiting delayed retest.
reset({ ...initialState, bank: [reviewItem('龙')] });
next(); answer(false); run('stepIndex=TEACHING_STEPS.length-1;'); answer(true);
assert.equal(plain('pendingRetests')[0].fillersSeen, 0);
next();
assert.equal(current().char, '龙');
assert.equal(run('currentMode'), 'retest', 'A character cannot serve as its own filler');
assert.equal(run('pendingRetests.length'), 0);
answer(true);
assert.equal(run('passedCount'), 1);

// A delayed retest at the boundary neither counts as a pass nor takes an
// twenty-first slot. Next level can use the same retest and its first real filler.
reset(); enqueueChars('石山龙'); run('passedCount=19;'); next();
const carriedRetestId = run('currentParentRequestId');
answer(false); run('stepIndex=TEACHING_STEPS.length-1;'); answer(true);
assert.equal(run('passedCount'), 19);
next(); assert.equal(current().char, '山'); answer(true); next();
assert.equal(run('finaleCalls'), 1); assert.equal(run('passedCount'), 20);
assert.equal(plain('pendingRetests')[0].fillersSeen, 1);
restart(); assert.equal(current().char, '石'); answer(true); next();
assert.equal(current().char, '龙'); assert.equal(run('currentMode'), 'retest');
assert.equal(run('currentParentRequestId'), carriedRetestId); answer(true);
assert.equal(run('passedCount'), 2);

// Replacing a request while its old blind retest waits cannot consume the new
// request. The existing retest finishes with its captured identity first.
reset(); enqueueChars('龙'); next();
const oldRetestId = run('currentParentRequestId');
answer(false); run('stepIndex=TEACHING_STEPS.length-1;'); answer(true);
enqueue([request('石'), request('山'), request('龙', '龙舟')]);
const newRetestRequest = queue()[0].requestId;
assert.notEqual(newRetestRequest, oldRetestId);
next(); assert.equal(current().char, '山'); answer(true);
next(); assert.equal(current().char, '石'); answer(true);
next(); assert.equal(run('currentMode'), 'retest'); assert.equal(run('currentParentRequestId'), oldRetestId);
answer(true); assert.equal(queue()[0].completedDay, null);
next(); assert.equal(run('currentMode'), 'free'); assert.equal(run('currentParentRequestId'), newRetestRequest);
answer(true); assert.equal(queue()[0].completedDay, TODAY);

// Refresh and a new calendar day both preserve unfinished parent work.
reset(); enqueueChars('山龙'); next(); answer(true);
const refreshed = plain('state'); reset(refreshed);
assert.equal(priority().char, '山');
clockTime = new Date(2026, 10, 3, 12).getTime();
assert.equal(priority().char, '山');
assert.ok(bankItem('龙').history.length > 0);
assert.ok(bankItem('山').fromParent);
reset();
context.legacy = { ...clone(initialState), priorityQueue: [request('龙'), request('龙'), request('山')] };
const adopted = plain('migrateState(legacy)');
assert.equal(adopted.priorityQueue.length, 2);
assert.ok(adopted.priorityQueue.every(item => item.addedDay === TODAY && item.requestId));
context.legacy = clone(adopted);
assert.ok(JSON.stringify(plain('migrateState(legacy)')) === JSON.stringify(adopted));

// Closing settings preempts only an untouched free question. It replaces that
// same filler slot rather than advancing delayed-ret test counters twice.
reset(); run("presentDoor(state.bank[0],'free',1);pendingRetests=[{item:state.bank[1],fillersSeen:1,round:1}];");
enqueueChars('龙'); close();
assert.equal(current().char, '龙'); assert.equal(plain('pendingRetests')[0].fillersSeen, 1);
const firstBatchRequest = run('currentParentRequestId');
enqueueChars('石'); close();
assert.equal(current().char, '石', 'A newer task replaces an untouched older parent question immediately');
assert.notEqual(run('currentParentRequestId'), firstBatchRequest);
assert.equal(plain('pendingRetests')[0].fillersSeen, 1, 'Replacing an untouched parent question also keeps the same filler slot');
assert.equal(run("priorityConsumedToday.has('龙')"), false, 'The displaced blank question is returned to the available parent tasks');
assert.equal(queue().find(item => item.requestId === firstBatchRequest).completedDay, null);
answer(true); next(); assert.equal(current().char, '龙', 'An unfinished displaced task resumes after the newer task');
assert.equal(run('currentParentRequestId'), firstBatchRequest);
answer(true);
assert.equal(queue().find(item => item.requestId === firstBatchRequest).completedDay, TODAY);
reset(); run("presentDoor(state.bank[0],'free',1);strokesPoints=[[{x:1,y:1},{x:2,y:2}]];");
const writingChar = current().char; enqueueChars('龙'); close(); assert.equal(current().char, writingChar);
reset(); run("presentDoor(state.bank[0],'free',1);currentMode='teaching';");
const teachingChar = current().char; enqueueChars('龙'); close(); assert.equal(current().char, teachingChar);
reset(); run("passedCount=5;finale.classList.add('show');playzone.classList.add('hide');");
enqueueChars('龙'); close();
assert.equal(current().char, '龙'); assert.equal(ui.finale.classList.contains('show'), false);
assert.equal(run('finaleCalls'), 0);

// A missing optional feedback/sentence bundle cannot block parent requests,
// their saved custom sentences, normal progression, or the settings queue.
reset();
delete context.window.HanziGameFeedback;
delete context.window.HanziSentenceHints;
context.queueList = { innerHTML: '', querySelectorAll: () => [] };
run(section('function escapeText(value){', 'function renderStuckList(){'));
run("enqueueParentItems([{char:'龙',word:'飞龙',pinyin:'lóng',sentence:'飞龙飞过天空。'}]);");
ui.batchInput.value = '飞龙的龙 lóng';
handlers.get('batchAddBtn')();
assert.doesNotMatch(context.queueList.innerHTML, /加例句|换例句/);
assert.equal(queue()[0].sentence, '飞龙飞过天空。');
assert.equal(bankItem('龙').sentence, '飞龙飞过天空。');
assert.equal(JSON.parse(saved.get(run('SAVE_KEY'))).priorityQueue[0].sentence, '飞龙飞过天空。');
next(); assert.equal(current().char, '龙');
assert.equal(run('sentenceFor(currentItem)'), '飞龙飞过天空。');
answer(true);
assert.equal(bankItem('龙').history.at(-1).outcome, 'first-try');
assert.equal(queue()[0].completedDay, TODAY);
run('renderQueueList()');
assert.ok(context.queueList.innerHTML.includes('已保存例句'));
assert.ok(context.queueList.innerHTML.includes('今天已完成'));
context.window.HanziSentenceHints = {get() { throw Error('Optional sentence module failed'); }};
assert.equal(run('sentenceFor(state.priorityQueue[0])'), '飞龙飞过天空。');
run('renderQueueList()');
assert.ok(context.queueList.innerHTML.includes('已保存例句'));
assert.equal(run('sentenceFor(null)'), '');

console.log('parent-priority: twenty-pass levels, priority, next-day reviews, star reset and recovery, retest carryover, request races, and parking passed');
