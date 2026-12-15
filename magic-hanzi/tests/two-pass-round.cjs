'use strict';

// Run the production round functions against synthetic saves only. The saved
// count always means actual formal passes; migration never invents practice.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../game-source.html'), 'utf8');
const clone = value => JSON.parse(JSON.stringify(value));
const today = '2026-12-15';
function actualFunction(name) {
  const match = source.match(new RegExp('^function ' + name + '\\([^]*?^}', 'm'));
  assert.ok(match, 'Missing production function: ' + name);
  return match[0];
}
function element() {
  const classes = new Set();
  return {textContent:'', innerHTML:'', style:{}, classList:{
    add:name => classes.add(name), remove:name => classes.delete(name),
    contains:name => classes.has(name),
  }};
}
function fixture(saved) {
  const roomCalls = [], resultCalls = [], handlers = new Map();
  let options;
  const context = {
    Date, Math, state:{bank:[], priorityQueue:[], scenesUnlocked:0, herbalistStage:'herbs',
      ...(saved ? {sessionProgress:clone(saved)} : {})},
    todayStr:() => today, isMastered:() => false,
    resultBanner:element(), submitBtn:element(), clearBtn:element(), timerRing:element(),
    statusLine:element(), continueBtn:element(), panelOverlay:element(), progressPath:element(),
    finale:element(), playzone:element(), restartBtn:element(),
    document:{body:{classList:{add(){}}}},
    window:{HanziPracticeSelector:{createSession:() => ({})}, HanziHerbalist:{create(value) {
      options = value;
      return {};
    }}},
    onTap:(button, callback) => handlers.set(button, callback),
    herbalistCall:(...args) => {roomCalls.push(args); return false;},
    setWritingView(){}, setDoorOpen(){}, feedbackCall(){}, showGlowChar(){},
    recordResult:(item, outcome) => resultCalls.push({item, outcome}),
    renderLearningOverview(){}, applyScene(){}, loadNextDoor(){}, saveState(){},
  };
  vm.createContext(context);
  vm.runInContext(source.match(/^const ROUND_GOAL = [^\n]+/m)[0] + `
    let activeRoundGoal=ROUND_GOAL,passedCount=0,syncRoundId='',syncRoundDay=todayStr();
    let syncRoundCompleted=false,syncSceneAwarded=false,herbalistRoom={};
    let pendingRetests=[],priorityConsumedToday=new Set(),selectionSession={};
    const HERBALIST_STAGES={herbs:{reward:'加入一种草药。',nextStage:'stars'}};
    const cloudSyncController=null;
  `, context);
  for (const name of ['syncSessionSnapshot','restoreSyncedRound','renderProgressPath',
    'initHerbalistRoom','markPassed']) vm.runInContext(actualFunction(name), context);
  const start = source.indexOf('onTap(restartBtn,');
  const end = source.indexOf('// ---------- settings panel ----------', start);
  vm.runInContext(source.slice(start, end), context);
  return {context, roomCalls, resultCalls, handlers,
    run:code => vm.runInContext(code, context),
    snapshot:() => clone(vm.runInContext('syncSessionSnapshot()', context)),
    options:() => options,
  };
}
const savedRound = (count, extra = {}) => ({version:1, day:today, roundId:'synthetic-round',
  passedCount:count, completed:false, sceneAwarded:false, ...extra});

// Restore at odd counts without rounding them up to a story step or a pass.
for (const count of [0, 1, 9, 10, 19, 20]) {
  const page = fixture(savedRound(count, {roundGoal:20}));
  page.run('restoreSyncedRound()');
  assert.equal(page.run('activeRoundGoal'), 20);
  assert.equal(page.run('passedCount'), count);
  assert.equal(page.snapshot().passedCount, count);
  assert.equal(page.snapshot().roundGoal, 20);
  assert.equal(page.snapshot().roundId, 'synthetic-round');
  page.run('renderProgressPath()');
  assert.equal((page.context.progressPath.innerHTML.match(/class="progress-dot/g) || []).length, 20);
  assert.equal((page.context.progressPath.innerHTML.match(/progress-dot done/g) || []).length, count);
}
for (const count of [0, 1, 5, 9]) {
  for (const completed of [false, true]) {
    const page = fixture(savedRound(count, {completed}));
    page.run('restoreSyncedRound()');
    assert.equal(page.run('activeRoundGoal'), 20, 'Early bank-empty finale is not a full legacy ending');
    assert.equal(page.run('passedCount'), count, 'Do not double historical passes during migration');
    assert.equal(page.snapshot().completed, completed);
  }
}
for (const extra of [{}, {completed:true}, {completed:true, sceneAwarded:true}, {roundGoal:10}]) {
  const page = fixture(savedRound(10, extra));
  page.run('restoreSyncedRound()');
  assert.equal(page.run('activeRoundGoal'), 10, 'Preserve an earned ten-pass ending');
  assert.equal(page.snapshot().roundGoal, 10);
  assert.equal(page.snapshot().roundId, 'synthetic-round', 'Migration preserves reward identity');
  assert.equal(page.snapshot().sceneAwarded, extra.sceneAwarded === true);
}
{
  const page = fixture(savedRound(7, {day:'2026-12-14', roundGoal:10, completed:true}));
  page.run('restoreSyncedRound()');
  assert.equal(page.run('activeRoundGoal'), 20);
  assert.equal(page.run('passedCount'), 0, 'Keep the existing daily round reset');
}

// Actual per-pass handling retains its one real result and raw count. Only an
// even pass promises the scene reward; an odd pass names the remaining one.
{
  const page = fixture();
  page.run('initHerbalistRoom()');
  assert.equal(page.options().getPassesPerStep(), 2);
  const firstReward = page.options().rewardEvent('pass', 1);
  assert.equal(page.options().rewardEvent('pass', 1), firstReward);
  assert.notEqual(page.options().rewardEvent('pass', 2), firstReward);
  page.context.item = {char:'甲'};
  for (let n = 1; n <= 20; n++) {
    page.run("markPassed(item,'first-try','unused')");
    assert.equal(page.run('passedCount'), n);
    assert.deepEqual(page.roomCalls.at(-1), ['pass', n, 0]);
    assert.equal(page.resultCalls.length, n, 'Each formal pass records exactly one learning result');
    assert.equal(page.resultCalls.at(-1).outcome, 'first-try');
    assert.match(page.context.resultBanner.textContent, n % 2 ? /再写对一个字/ : /加入一种草药/);
  }
  assert.equal(page.run('activeRoundGoal'), 20);
  page.run('activeRoundGoal=10');
  assert.equal(page.options().getPassesPerStep(), 1, 'The story callback follows the restored round');
}

// Leaving a legacy completed round starts a twenty-pass round and a new reward
// identity; no old count or old completion marker can bleed into that level.
{
  const page = fixture(savedRound(10, {completed:true, sceneAwarded:true}));
  page.run('restoreSyncedRound();finale.classList.add("show");');
  page.handlers.get(page.context.restartBtn)();
  assert.equal(page.run('activeRoundGoal'), 20);
  assert.equal(page.run('passedCount'), 0);
  assert.equal(page.context.state.herbalistStage, 'stars');
  const next = page.snapshot();
  assert.equal(next.roundGoal, 20);
  assert.notEqual(next.roundId, 'synthetic-round');
  assert.equal(next.completed, false);
  assert.equal(next.sceneAwarded, false);
}

console.log('Two-pass round checks passed: real counts, twenty-pass goal, odd/even feedback, legacy ending and stable reward identities.');
