'use strict';

// Exercise the actual source before a page build. Only clock, persistence,
// speech and presentation boundaries are stubs; task and learning rules come
// from game-source.html and the real shared modules.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const selector = require('../practice-selector.js');
const shared = require('../shared-learning.js');
const source = fs.readFileSync(path.join(__dirname, '../game-source.html'), 'utf8');
const clone = value => JSON.parse(JSON.stringify(value));

function actualFunction(name) {
  // Top-level closing braces in this page are unindented; nested blocks are
  // indented. Keep the whole function, including its real conditional bodies.
  const found = source.match(new RegExp('^function ' + name + '\\([^]*?^}', 'm'));
  assert.ok(found, 'Actual page function missing: ' + name);
  return found[0];
}
function actualConstant(name) {
  const found = source.match(new RegExp('^const ' + name + ' = [^\\n]+', 'm'));
  assert.ok(found, 'Actual page constant missing: ' + name);
  return found[0];
}
const functions = [
  'todayStr', 'isCalendarDay', 'newBankItem', 'masteryPassTime', 'masteryBoundary',
  'masteryDays', 'nextMasteryTime', 'applyReviewedSentenceHints', 'migrateState', 'parentTaskPending',
  'parentPriorityEntries', 'ensureSelectionDay', 'unfinishedParentEntries',
  'nextParentPriority', 'enqueueParentItems', 'parentRequestedItem', 'pickNextChar', 'recordResult',
  'escapeText', 'reviewedCueWord', 'renderStuckList',
].map(actualFunction).join('\n\n');
const constants = ['MASTERED_DAYS', 'BANK_VERSION', 'ROUND_GOAL', 'isMastered', 'isStuck']
  .map(actualConstant).join('\n');
const closeStart = source.indexOf('onTap(closePanelBtn,');
const closeEnd = source.indexOf('// ---------- pinyin ----------', closeStart);
assert.ok(closeStart >= 0 && closeEnd > closeStart);
const closeHandler = source.slice(closeStart, closeEnd);

const item = (char, changes = {}) => ({char, pinyin:'zì', word:char, box:1, interval:0,
  lastSeen:null, history:[], passedDays:[], wrongToday:0, ...changes});
const request = (char, addedDay, changes = {}) => ({char, pinyin:'zì', word:char,
  requestId:'synthetic-' + char, addedDay, completedDay:null, ...changes});
function element() {
  const classes = new Set();
  return {disabled:false, hidden:false, classList:{
    add:name => classes.add(name), remove:name => classes.delete(name), contains:name => classes.has(name),
  }};
}
function sandbox(bank, queue = [], day = '2026-12-07') {
  let time = new Date(day + 'T12:00:00').getTime();
  const handlers = new Map();
  let stuckButtons = [];
  class FixedDate extends Date {
    constructor(...args) { super(...(args.length ? args : [time])); }
    static now() { return time; }
  }
  const context = {
    Date:FixedDate, window:{HanziPracticeSelector:selector, HanziSharedLearning:shared},
    state:{bank:clone(bank), priorityQueue:clone(queue), bankVersion:5, dailyCount:10, scenesUnlocked:0},
    pendingRetests:[], priorityConsumedToday:new Set(), selectionSession:selector.createSession(() => 0.5),
    parentQueueChanged:false, currentParentRequestId:null,
    currentItem:null, currentMode:'free', currentRound:1, passedCount:0,
    strokesPoints:[], isDrawing:false, saved:0, presentations:[],
    panelOverlay:element(), sentenceBtn:element(), finale:element(), playzone:element(),
    submitBtn:element(), continueBtn:element(), closePanelBtn:element(),
    saveState() { context.saved++; }, requestAiSentences() {}, sentenceFor() { return ''; },
    renderQueueList() {}, renderLearningOverview() {},
    stuckList:{innerHTML:'', querySelectorAll(query) {
      assert.equal(query, '.btn-taught');
      stuckButtons = [...this.innerHTML.matchAll(/data-ch="([^"]+)"/g)]
        .map(match => ({dataset:{ch:match[1]}}));
      return stuckButtons;
    }},
    defaultBank() { throw new Error('This fixture must not replace the curriculum bank'); },
    presentDoor(value, mode, round) { context.presentations.push({char:value.char, mode, round}); },
    loadNextDoor() { throw new Error('This fixture has no level-ending action'); },
    onTap(button, handler) { handlers.set(button, handler); },
  };
  vm.createContext(context);
  const roundTarget = source.match(/^let activeRoundGoal = [^\n]+/m);
  assert.ok(roundTarget, 'Actual per-round goal declaration is present');
  vm.runInContext(constants + '\n' + roundTarget[0] + '\n' + functions + '\n' + closeHandler, context);
  return {
    context,
    day(value) { time = new Date(value + 'T12:00:00').getTime(); },
    clock(value) { time = value; },
    enqueue(values, options) { return context.enqueueParentItems(clone(values), options); },
    close() { handlers.get(context.closePanelBtn)(); },
    explain(char) {
      context.renderStuckList();
      const button = stuckButtons.find(entry => entry.dataset.ch === char);
      assert.ok(button, 'The actual paused-character UI exposes an explanation action');
      handlers.get(button)();
    },
    pass(char, outcome = 'first-try') {
      context.recordResult(context.state.bank.find(entry => entry.char === char), outcome);
    },
    value(char) { return context.state.bank.find(entry => entry.char === char); },
    stars(char) { return context.masteryDays(context.state.bank.find(entry => entry.char === char)).length; },
  };
}

// Every effective input has an increasing identity. The last occurrence of a
// duplicate takes its final position, and cloud merging retains that order.
{
  const remembered = item('甲', {lastSeen:'2026-12-01', passedDays:['2026-12-01'],
    history:[{day:'2026-12-01', outcome:'retest-pass'}],
    masteryReset:{day:'2026-11-30', at:50}, masteryPassTimes:[{day:'2026-12-01', at:100}]});
  const s = sandbox([remembered, item('乙'), item('丙'), item('丁'), item('猴')]);
  const cue = char => ({char, pinyin:'zì', word:char + '字'});
  const before = clone(s.value('甲'));
  s.enqueue([cue('甲'), cue('乙')]);
  const oldQueue = clone(s.context.state.priorityQueue);
  assert.deepEqual(oldQueue.map(x => x.char), ['乙', '甲'], 'The last line of a batch is first');
  assert.ok(oldQueue[0].requestedAt > oldQueue[1].requestedAt, 'Each line has a strictly later ordering timestamp');
  oldQueue.find(x => x.char === '甲').completedDay = '2026-12-07';
  s.enqueue([cue('丙'), cue('甲'), cue('丁'), {...cue('丙'), word:'最后的丙'}]);
  const newest = clone(s.context.state.priorityQueue);
  assert.deepEqual(newest.map(x => x.char), ['丙', '丁', '甲', '乙'], 'Final occurrence of a duplicate moves to the actual final-input position');
  assert.equal(newest[0].word, '最后的丙');
  assert.equal(newest.filter(x => x.char === '丙').length, 1);
  assert.equal(newest.find(x => x.char === '甲').completedDay, null);
  assert.ok(newest[2].requestedAt > oldQueue[0].requestedAt, 'A newer same-millisecond batch outranks the previous batch');
  for (const queues of [[oldQueue, newest], [newest, oldQueue]]) {
    const merged = shared.mergeRequests(...queues);
    assert.deepEqual(merged.map(x => x.char), ['丙', '丁', '甲', '乙'], 'Cloud merge preserves newest-first line order in both directions');
    assert.equal(merged.find(x => x.char === '甲').requestId, newest[2].requestId);
    assert.equal(merged.find(x => x.char === '甲').completedDay, null, 'An old completed request cannot complete a newer requeue');
  }
  const lastTimestamp = newest[0].requestedAt;
  s.clock(s.context.Date.now() - 1000);
  s.enqueue([cue('猴')]);
  assert.ok(s.context.state.priorityQueue[0].requestedAt > lastTimestamp, 'A clock rollback cannot reuse or lower a request ordering timestamp');
  assert.equal(s.context.nextParentPriority().char, '猴');
  for (const key of ['lastSeen', 'history', 'passedDays', 'masteryReset', 'masteryPassTimes', 'box', 'interval']) {
    assert.deepEqual(clone(s.value('甲')[key]), before[key], 'Ordinary newest-first requeue preserves ' + key);
  }
}

// Selection skips completed, cancelled, parked and awaiting-retest requests,
// without deleting any saved request or taking a different question's result.
{
  const s = sandbox([
    item('甲', {stuck:true, stuckDay:'2026-12-07', wrongToday:3, wrongDay:'2026-12-07'}),
    item('乙', {lastSeen:'2026-12-07', passedDays:['2026-12-07']}),
    item('丙'), item('丁'), item('猴'),
  ], [
    request('甲', '2026-12-07', {requestedAt:500}),
    request('乙', '2026-12-07', {requestedAt:400, completedDay:'2026-12-07'}),
    request('丙', '2026-12-07', {requestedAt:300}),
    request('丁', '2026-12-07', {requestedAt:200, cancelledDay:'2026-12-07', cancelledAt:250}),
    request('猴', '2026-12-07', {requestedAt:100}),
  ]);
  s.context.pendingRetests = [{item:s.value('丙'), fillersSeen:1}];
  const savedQueue = clone(s.context.state.priorityQueue);
  assert.equal(s.context.nextParentPriority().char, '猴');
  assert.equal(s.context.pickNextChar().char, '猴');
  assert.deepEqual(clone(s.context.state.priorityQueue), savedQueue, 'Reading and picking do not discard requests or mark them completed');
  assert.equal(s.value('甲').wrongToday, 3, 'A newest-first import never clears a parked daily error budget');
}

// Carried tasks remain requests, while a completed task does not reopen just
// because the calendar changes. Ordinary review is deliberately a separate rule.
{
  const s = sandbox([item('猴')], [request('猴', '2026-12-01')]);
  assert.equal(s.context.nextParentPriority().char, '猴');
  assert.equal(s.context.pickNextChar().char, '猴');
  s.context.currentParentRequestId = s.context.state.priorityQueue[0].requestId;
  s.pass('猴');
  assert.equal(s.context.state.priorityQueue[0].completedDay, '2026-12-07');
  s.day('2026-12-09');
  assert.equal(s.context.parentTaskPending(s.context.state.priorityQueue[0]), false);
  assert.equal(s.context.parentPriorityEntries().length, 0);
  assert.equal(s.context.nextParentPriority(), undefined);
}

// Migrate only unambiguously completed legacy work, never manufacture a pass
// or infer that a pass earlier on the import day completed a later request.
{
  const passed = item('庞', {lastSeen:'2026-12-03', passedDays:['2026-11-18', '2026-12-03'],
    history:[{day:'2026-11-18', outcome:'retest-pass'}, {day:'2026-12-03', outcome:'first-try'}]});
  const sameDay = item('舞', {lastSeen:'2026-12-01', passedDays:['2026-12-01'],
    history:[{day:'2026-12-01', outcome:'first-try'}]});
  const s = sandbox([passed, sameDay], [request('庞', '2026-12-01'), request('舞', '2026-12-01')]);
  const before = clone(s.context.state.bank);
  s.context.migrateState(s.context.state);
  assert.equal(s.context.state.priorityQueue[0].completedDay, '2026-12-03');
  assert.equal(s.context.state.priorityQueue[1].completedDay, null);
  assert.deepEqual(clone(s.context.state.bank), before, 'Legacy task closure preserves every recorded learning field');
}

// Urgent parent work stays ahead of ordinary overdue reviews in every slot.
{
  const old = item('舞', {box:5, interval:30, lastSeen:'2026-11-23',
    passedDays:['2026-11-05', '2026-11-23'], history:[{day:'2026-11-23', outcome:'first-try'}]});
  const recent = item('弱', {box:0, interval:1, lastSeen:'2026-12-06', passedDays:['2026-12-06']});
  const s = sandbox([item('甲'), item('乙'), item('丙'), old, recent],
    ['甲', '乙', '丙'].map(char => request(char, '2026-12-07')));
  for (const char of ['甲', '乙']) {
    assert.equal(s.context.pickNextChar().char, char);
    s.context.currentParentRequestId = s.context.state.priorityQueue.find(entry => entry.char === char).requestId;
    s.pass(char);
  }
  assert.equal(s.context.pickNextChar().char, '丙', 'The third independent slot still serves the urgent parent task');
  s.context.currentParentRequestId = s.context.state.priorityQueue.find(entry => entry.char === '丙').requestId;
  s.pass('丙');
  assert.equal(s.context.nextParentPriority(), undefined);
  assert.equal(s.context.pickNextChar().char, '舞', 'The oldest due review resumes once parent tasks finish');
  const ordinary = sandbox([old, recent]);
  assert.equal(ordinary.context.pickNextChar().char, '舞', 'The ordinary review pool also uses the oldest due date');
  ordinary.context.selectionSession = selector.createSession(() => 0);
  assert.equal(ordinary.context.pickNextChar().char, '舞', 'A session refresh does not erase calendar waiting time');
}

// Display replacement uses the actual settings-close handler. The stubs only
// observe its decision to present a new question, leaving handwriting untouched.
for (const mode of ['untouched', 'writing', 'drawing', 'grading', 'graded', 'teaching', 'retest', 'existing-parent']) {
  const s = sandbox([item('甲'), item('乙'), item('丙')]);
  s.context.currentItem = s.value('甲');
  s.context.pendingRetests = [{item:s.value('丙'), fillersSeen:1}];
  if (mode === 'writing') s.context.strokesPoints = [[[10, 10], [30, 30]]];
  if (mode === 'drawing') s.context.isDrawing = true;
  if (mode === 'grading') s.context.submitBtn.disabled = true;
  if (mode === 'graded') s.context.continueBtn.classList.add('show');
  if (mode === 'teaching' || mode === 'retest') s.context.currentMode = mode;
  if (mode === 'existing-parent') s.context.currentParentRequestId = 'older-in-progress';
  s.enqueue([{char:'乙', word:'乙方', pinyin:'yǐ'}]);
  const strokes = clone(s.context.strokesPoints);
  s.close();
  const shouldReplace = mode === 'untouched' || mode === 'existing-parent';
  assert.equal(s.context.presentations.length, shouldReplace ? 1 : 0, mode + ' question protection');
  if (shouldReplace) assert.equal(s.context.presentations[0].char, '乙');
  assert.equal(s.context.pendingRetests[0].fillersSeen, 1, 'Replacing an untouched question does not advance a pending retest twice');
  assert.deepEqual(clone(s.context.strokesPoints), strokes, 'Closing settings does not erase handwriting');
}
{
  const s = sandbox([item('甲'), item('乙')], [request('甲', '2026-12-06')]);
  s.context.pendingRetests = [{item:s.value('甲'), fillersSeen:1}];
  assert.equal(s.context.nextParentPriority(), undefined);
  assert.equal(s.context.pickNextChar().char, '乙', 'A character awaiting its own retest cannot be selected as filler');
}

// Relearning starts a separate three-day cycle, without overwriting a machine
// mistake or deleting historical evidence. A normal import still preserves stars.
{
  const dates = ['2026-11-01', '2026-11-02', '2026-11-03'];
  const learned = item('爽', {box:4, interval:14, lastSeen:dates[2], passedDays:dates,
    history:dates.map(day => ({day, outcome:'first-try'})),
    masteryReset:{day:'2026-10-31', at:100}});
  const s = sandbox([learned]);
  s.enqueue([{char:'爽', pinyin:'shuǎng', word:'神清气爽'}]);
  assert.equal(s.stars('爽'), 3);
  const oldEvidence = clone(s.value('爽'));
  s.enqueue([{char:'爽', pinyin:'shuǎng', word:'神清气爽'}], {relearn:true});
  const task = s.context.state.priorityQueue[0];
  assert.equal(task.relearn, true);
  assert.equal(s.stars('爽'), 0);
  assert.deepEqual(clone(s.value('爽').history), oldEvidence.history);
  assert.deepEqual(clone(s.value('爽').passedDays), oldEvidence.passedDays);
  assert.deepEqual(clone(s.value('爽').masteryReset), oldEvidence.masteryReset,
    'A parent report is not recorded as a game-graded error');
  assert.equal(s.value('爽').wrongToday, 0);
  const restartMark = clone(s.value('爽').relearnStart);
  assert.deepEqual(clone(task.relearnStart), restartMark);

  for (const [index, day] of ['2026-12-07', '2026-12-08', '2026-12-09'].entries()) {
    s.day(day);
    assert.equal(s.context.pickNextChar().char, '爽');
    s.context.currentParentRequestId = task.requestId;
    s.pass('爽', index === 1 ? 'retest-pass' : 'first-try');
    assert.equal(s.stars('爽'), index + 1);
    assert.equal(task.completedDay, day);
    assert.equal(s.context.parentPriorityEntries().length, 0, 'One successful date suspends this task for the rest of today');
    if (index === 0) {
      s.pass('爽', 'retest-pass');
      assert.equal(s.stars('爽'), 1, 'Repeated same-day formal passes do not add stars');
    }
  }
  assert.equal(s.context.parentTaskPending(task), false);
  s.day('2026-12-10');
  assert.equal(s.context.nextParentPriority(), undefined);
  assert.equal(s.context.pickNextChar(), null, 'A completed three-day cycle leaves both the task and ordinary pools');
  assert.deepEqual(clone(s.value('爽').passedDays.slice(0, 3)), dates);
  assert.deepEqual(clone(s.value('爽').history.slice(0, 3)), learned.history);
  assert.deepEqual(clone(s.value('爽').relearnStart), restartMark);
}

// A report after today's earlier formal pass must start at zero too; the date
// already exists in history, so only the real post-report timestamp can count it.
{
  const today = '2026-12-07';
  const earlier = new Date(today + 'T12:00:00').getTime();
  const dates = ['2026-11-01', '2026-11-02', today];
  const s = sandbox([item('庞', {lastSeen:today, passedDays:dates,
    history:dates.map(day => ({day, outcome:'first-try'})),
    masteryPassTimes:[{day:today, at:earlier}]})]);
  const history = clone(s.value('庞').history);
  s.enqueue([{char:'庞', pinyin:'páng', word:'庞大'}], {relearn:true});
  assert.equal(s.stars('庞'), 0, 'An earlier pass on the report date does not count in the new cycle');
  assert.equal(s.context.pickNextChar().char, '庞', 'The same-day report still permits the requested new exercise');
  s.context.currentParentRequestId = s.context.state.priorityQueue[0].requestId;
  s.pass('庞');
  assert.equal(s.stars('庞'), 1);
  assert.deepEqual(clone(s.value('庞').passedDays), dates, 'A same-day restart preserves the distinct historical pass dates');
  assert.deepEqual(clone(s.value('庞').history.slice(0, history.length)), history);
}

// Tombstones survive an older device and only cancel the named task. A later
// intentional import gets a new monotone timestamp even in the same millisecond.
{
  const s = sandbox([item('猴')]);
  const entry = {char:'猴', pinyin:'hóu', word:'猴子'};
  s.enqueue([entry], {relearn:true});
  const stale = clone(s.context.state.priorityQueue[0]);
  const cancelled = s.context.state.priorityQueue[0];
  cancelled.cancelledDay = '2026-12-07'; cancelled.cancelledAt = s.context.Date.now();
  s.context.state.priorityQueue = shared.mergeRequests([cancelled], [stale]);
  assert.equal(s.context.nextParentPriority(), undefined);
  assert.equal(s.context.parentTaskPending(s.context.state.priorityQueue[0]), false);
  s.day('2026-12-08');
  assert.equal(s.context.nextParentPriority(), undefined, 'Cancellation continues across dates');

  s.enqueue([entry]);
  const first = clone(s.context.state.priorityQueue[0]);
  s.enqueue([{...entry, word:'小猴'}]);
  const second = clone(s.context.state.priorityQueue[0]);
  assert.ok(second.requestedAt > first.requestedAt, 'The second same-millisecond batch has a later request time');
  assert.notEqual(second.requestId, first.requestId);
  assert.deepEqual(shared.mergeRequests([second], [first]), [second]);
  assert.deepEqual(shared.mergeRequests([first], [second]), [second]);
  assert.equal(s.context.nextParentPriority().word, '小猴', 'An intentional new task can follow a prior cancellation');
}

// "I explained it" executes the actual paused-character button handler. A
// completed task needs a new identity, or stale completion evidence could close
// the reopened exercise immediately on another device. Pending work keeps its ID.
for (const kind of ['completed', 'unfinished', 'relearn', 'no-request']) {
  const today = '2026-12-07';
  const yesterday = '2026-12-06';
  const start = {day:'2026-12-05', at:50};
  const paused = item('猴', {pinyin:'hóu', word:'猴子', fromParent:true,
    box:1, interval:1, lastSeen:today, stuck:true, stuckDay:today, wrongDay:today, wrongToday:3,
    history:[{day:yesterday, outcome:'first-try'}, {day:today, outcome:'abandoned'}],
    passedDays:[yesterday], masteryReset:{day:today, at:100},
    ...(kind === 'relearn' ? {relearnStart:start} : {})});
  const previous = request('猴', '2026-12-05', {
    word:'猴子', pinyin:'hóu', requestedAt:new Date('2026-12-05T12:00:00').getTime(),
    completedDay:kind === 'unfinished' ? null : yesterday,
    ...(kind === 'relearn' ? {relearn:true, relearnStart:start} : {}),
  });
  const s = sandbox([paused], kind === 'no-request' ? [] : [previous]);
  s.context.priorityConsumedToday.add('猴');
  const before = clone(s.value('猴'));
  s.explain('猴');
  const returned = s.context.state.priorityQueue[0];
  assert.equal(s.value('猴').wrongToday, 0, kind + ': explanation restores the daily attempt budget');
  assert.equal(s.value('猴').stuck, false);
  for (const field of ['history', 'passedDays', 'lastSeen', 'box', 'interval', 'masteryReset']) {
    assert.deepEqual(clone(s.value('猴')[field]), before[field], kind + ': explanation preserves ' + field);
  }
  assert.equal(s.context.nextParentPriority().char, '猴', kind + ': the explained character is available today');
  assert.equal(returned.completedDay, null);
  if (kind === 'unfinished') {
    assert.equal(returned.requestId, previous.requestId, 'Carried unfinished work retains its identity');
    assert.equal(returned.requestedAt, previous.requestedAt);
    assert.equal(returned.addedDay, previous.addedDay);
  } else {
    assert.notEqual(returned.requestId, previous.requestId, kind + ': a new request cannot inherit old completion');
    assert.ok(returned.requestedAt > previous.requestedAt);
    assert.equal(returned.addedDay, today);
    for (const queues of [[[returned], [previous]], [[previous], [returned]]]) {
      const merged = shared.mergeRequests(...queues);
      assert.equal(merged[0].requestId, returned.requestId);
      assert.equal(merged[0].completedDay, null, kind + ': an older completed request cannot close its replacement');
    }
  }
  if (kind === 'relearn') {
    assert.equal(returned.relearn, true);
    assert.deepEqual(clone(returned.relearnStart), start, 'Explanation continues the existing relearning cycle');
    assert.deepEqual(clone(s.value('猴').relearnStart), start, 'Explanation does not create a second relearning boundary');
  }
}

// Carried work is retained, while the newly arranged batch is allowed to lead.
{
  const old = request('猴', '2026-12-01');
  const s = sandbox([item('猴'), item('山'), item('石'), item('林')], [
    request('山', '2026-12-07'), request('石', '2026-12-07'), request('林', '2026-12-07'), old,
  ]);
  assert.equal(s.context.pickNextChar().char, '山');
  assert.equal(s.context.pickNextChar().char, '石');
  assert.equal(s.context.pickNextChar().char, '林', 'Older tasks cannot displace the new batch in the third independent slot');
  assert.equal(s.context.pickNextChar().char, '猴', 'An unfinished carried task remains available after the leading tasks');
}

// Updating a word during relearning preserves the ongoing cycle and earned day.
{
  const s = sandbox([item('猴', {lastSeen:'2026-11-23', passedDays:['2026-11-23']})]);
  s.enqueue([{char:'猴', pinyin:'hóu', word:'猴子'}], {relearn:true});
  s.context.currentParentRequestId = s.context.state.priorityQueue[0].requestId;
  s.pass('猴');
  const start = clone(s.value('猴').relearnStart);
  assert.equal(s.stars('猴'), 1);
  s.enqueue([{char:'猴', pinyin:'hóu', word:'猴王'}]);
  assert.equal(s.context.state.priorityQueue[0].relearn, true);
  assert.deepEqual(clone(s.value('猴').relearnStart), start);
  assert.equal(s.stars('猴'), 1);
  s.context.currentParentRequestId = s.context.state.priorityQueue[0].requestId;
  s.pass('猴');
  assert.equal(s.stars('猴'), 1, 'Same-day requeue does not add a second day');
  s.day('2026-12-08');
  assert.equal(s.context.nextParentPriority().word, '猴王');
  assert.deepEqual(clone(s.context.nextParentPriority().relearnStart), start);
}

console.log('Durable review: newest-first input and cloud order, urgent parent precedence, carried tasks, oldest ordinary review, live-question safety, relearning and cancellation passed.');
