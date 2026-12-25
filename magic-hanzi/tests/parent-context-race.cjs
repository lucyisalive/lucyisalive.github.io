'use strict';

// Exercise the real page functions with inert DOM/audio/storage boundaries.
// No browser profile, family connection, or child records are opened.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const html = read('game-source.html');
const clone = value => JSON.parse(JSON.stringify(value));
function section(start, end) {
  const a = html.indexOf(start), b = html.indexOf(end, a);
  assert.ok(a >= 0 && b > a, 'Missing production section: ' + start);
  return html.slice(a, b);
}
const clockTime = new Date(2026, 11, 7, 12).getTime();
class FixedDate extends Date {
  constructor(...args) { super(...(args.length ? args : [clockTime])); }
  static now() { return clockTime; }
}
function element(id) {
  const classes = new Set();
  return { id, value: '', innerHTML: '', textContent: '', className: '', style: {},
    classList: { add: value => classes.add(value), remove: value => classes.delete(value),
      contains: value => classes.has(value) } };
}
const ui = Object.fromEntries(['progressPath', 'resultBanner', 'continueBtn', 'timerRing', 'pinyinTag',
  'statusLine', 'submitBtn', 'clearBtn', 'sentenceBtn', 'panelOverlay', 'finale', 'playzone']
  .map(id => [id, element(id)]));
const saved = new Map();
const context = vm.createContext({ ...ui, Date: FixedDate,
  window: { HanziSentenceHints: { get: item => item.sentence || '' } },
  clearInterval() {},
  localStorage: { getItem: key => saved.get(key) || null, setItem: (key, value) => saved.set(key, value) },
});
for (const file of ['hanzi-data.js', 'curriculum-hanzi-data.js', 'curriculum-data.js',
  'practice-selector.js', 'shared-learning.js']) {
  vm.runInContext(read(file), context, { filename: file });
}
const run = source => vm.runInContext(source, context);
const plain = source => clone(run(source));
run(section('function todayStr(){', '// ---------- default character bank ----------'));
run(section('function newBankItem(', '// ---------- freehand drawing surface'));
run(section('function parentPriorityEntries(){', '// ---------- door state ----------'));
run(section('function reviewedCueWord(item){', 'function speakPrompt(){'));
run(section('function hintFor(item){', '// ---------- main flow ----------'));
run(`let strokesPoints=[];let isDrawing=false;
  function stopPromptSpeech(){} function setDoorClosed(){} function setDoorOpen(){}
  function showGlowChar(){} function showDemoGlyph(){} function setWritingView(){}
  function renderQueueList(){} function renderTodayLearning(){} function renderLearningOverview(){}
  function clearCanvas(){strokesPoints=[];} function getCharData(){return Promise.resolve({});}
  function startTeachingRound(){} function applyScene(){} function feedbackCall(){}
  function showFinale(){throw new Error('Fixture unexpectedly ran out of practice');}`);
run(section('function loadNextDoor(){', 'function startTeachingRound(){'));
const TODAY = run('todayStr()');
const OLD_DAY = '2026-11-20';
const initialState = plain('state');
const bankItem = (char, pinyin, word, extra = {}) => ({ char, pinyin, word, fromParent: true,
  box: 2, interval: 1, lastSeen: OLD_DAY, passedDays: [], history: [], wrongToday: 0, ...extra });
const request = (char, pinyin, word, at, extra = {}) => ({ char, pinyin, word, addedDay: TODAY,
  requestedAt: at, requestId: at.toString(36) + '-' + char, completedDay: null, ...extra });
const oldThin = request('薄', 'báo', '薄饼', clockTime - 100,
  { sentence: '这张薄饼很好吃。', completedDay: TODAY, cancelledDay: TODAY, cancelledAt: clockTime - 90 });
const newThin = request('薄', 'bó', '单薄', clockTime - 30, { sentence: '这件衣服太单薄。' });
const mountain = request('山', 'shān', '高山', clockTime - 10);
const forest = request('林', 'lín', '树林', clockTime - 20);

function fixture(localRequests) {
  // remote-update can preserve the newer local requests while accepting the
  // remote bank's old word/reading. Use the actual request merge to retain the
  // newer ID and reject the old completion/cancellation evidence.
  context.localRequests = clone(localRequests);
  context.remoteRequests = clone([oldThin]);
  const priorityQueue = plain('window.HanziSharedLearning.mergeRequests(localRequests, remoteRequests)');
  return { ...clone(initialState), bank: [
    bankItem('薄', 'báo', '薄饼', { sentence: oldThin.sentence }),
    bankItem('山', 'shān', '高山', { lastSeen: null }),
    bankItem('林', 'lín', '树林', { lastSeen: null }),
  ], priorityQueue };
}
function reset(value) {
  context.fixtureState = clone(value);
  run(`state=fixtureState;passedCount=0;currentItem=null;currentMode='free';currentRound=1;
    stepIndex=0;stepAttempts=0;pendingRetests=[];priorityConsumedToday=new Set();
    selectionSession=window.HanziPracticeSelector.createSession(()=>0);
    currentParentRequestId=null;parentQueueChanged=false;strokesPoints=[];isDrawing=false;
    syncRoundId='';syncRoundDay=todayStr();syncRoundCompleted=false;syncSceneAwarded=false;`);
}
const next = () => run('loadNextDoor()');
const pass = () => run("recordResult(currentItem, 'first-try')");
function assertNewThinIsPresented() {
  const current = plain('currentItem');
  assert.equal(current.char, '薄');
  assert.equal(current.word, '单薄', 'The selected question must use the latest parent word');
  assert.equal(current.pinyin, 'bó', 'The selected question must use the latest parent reading');
  assert.equal(current.sentence, newThin.sentence, 'An older word must not supply the new prompt sentence');
  assert.equal(run('currentParentRequestId'), newThin.requestId);
  assert.match(ui.pinyinTag.textContent, /bó/, 'The actual visible pronunciation must match the request');
}

// The protected third independent question must apply the same parent context
// as an ordinary parent slot, even though its bank data came from an old pull.
reset(fixture([mountain, forest, newThin]));
next(); assert.equal(run('currentItem.char'), '山'); pass();
next(); assert.equal(run('currentItem.char'), '林'); pass();
next(); assertNewThinIsPresented();
assert.equal(plain("state.priorityQueue.find(p=>p.char==='薄')").completedDay, null);
pass();
const completedThin = plain("state.priorityQueue.find(p=>p.char==='薄')");
assert.equal(completedThin.requestId, newThin.requestId);
assert.equal(completedThin.completedDay, TODAY);
assert.equal(completedThin.cancelledDay, undefined, 'Old cancellation must not leak into the new request');

// The first/second parent path must continue to honor the identical context.
reset(fixture([newThin]));
next(); assertNewThinIsPresented(); pass();
assert.equal(plain('state.priorityQueue[0]').completedDay, TODAY);

// A question already in flight belongs to its original request. Re-adding the
// same character must not let that old result complete the newer request.
reset({ ...fixture([]), priorityQueue: [{ ...clone(oldThin), completedDay: null,
  cancelledDay: null, cancelledAt: 0 }] });
next();
assert.equal(run('currentParentRequestId'), oldThin.requestId);
context.replacement = [{ char: '薄', pinyin: 'bó', word: '单薄', sentence: newThin.sentence }];
run('enqueueParentItems(replacement)');
const replacementId = run('state.priorityQueue[0].requestId');
assert.notEqual(replacementId, oldThin.requestId);
pass();
assert.equal(run('state.priorityQueue[0].completedDay'), null,
  'A pass from the old in-flight request must leave the newer request pending');
next();
assert.equal(run('currentParentRequestId'), replacementId);
assert.equal(run('currentItem.pinyin'), 'bó');
pass();
assert.equal(run('state.priorityQueue[0].completedDay'), TODAY);

console.log('Parent context race: protected review, normal parent slots, and old in-flight request isolation passed.');
