'use strict';

// Run production startup, real glyph grading, result persistence and buttons.
// Only the decorative controller is replaced, to observe its live rule and IDs.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const startup = fs.readFileSync(path.join(__dirname, 'offline-startup.cjs'), 'utf8');
const boundary = startup.indexOf('\n(async()=>{');
const loop = "for(let i=0;i<scripts.length;i++)vm.runInContext(scripts[i].source,context,{timeout:10000,filename:'built-inline-'+i+'.js'});";
assert.ok(boundary > 0 && startup.includes(loop));
const prelude = startup.slice(0, boundary).replace(loop, `for(let i=0;i<scripts.length;i++){
  if(i===mainIndex){
    window.HanziHerbalist = fixtureRoom;
    window.location = {hostname:'127.0.0.1', protocol:'http:'};
  }
  vm.runInContext(scripts[i].source,context,{timeout:10000,filename:'built-inline-'+i+'.js'});
}`);
const controllers = [];
const fixtureRoom = {create(options) {
  const calls = [];
  const controller = {options, calls};
  controllers.push(controller);
  return Object.fromEntries(['restoreStage','arrive','pass','finale','nextLevel','showWriting']
    .map(name => [name, (...args) => calls.push([name, ...args])]).concat([
      ['finishEnding', () => false],
    ]));
}};
const {environment, flush, inkFor} = new Function('require', '__dirname', 'process', 'fixtureRoom',
  prelude + '\nreturn {environment,flush,inkFor};')(require, __dirname, process, fixtureRoom);
const SAVE = 'hanzi-magic-herbalist-state-v1';
const TODAY = '2026-11-03';
const plain = value => JSON.parse(JSON.stringify(value));
let assertions = 0;
function check(value, expected, message) { assert.deepEqual(value, expected, message); assertions++; }

async function boot(saved) {
  const page = environment(saved ? {initialSave: saved} : {});
  const observer = controllers.at(-1);
  await flush();
  return {page, observer};
}
async function submit(page) {
  await flush();
  const char = page.run('currentItem.char');
  inkFor(page, char);
  page.tap('submitBtn');
  await flush();
  check(page.run('continueBtn.classList.contains("show")'), true, 'Actual glyph reference was accepted: ' + char);
  return char;
}
function snapshot(page) { return plain(page.run('state')); }
function round(base, count, {goal, completed = false, awarded = false} = {}) {
  const result = plain(base);
  result.herbalistStage = 'armor';
  result.sessionProgress = {version: 1, day: TODAY, roundId: 'synthetic-restoration-' + count,
    passedCount: count, completed, sceneAwarded: awarded};
  if (goal !== undefined) result.sessionProgress.roundGoal = goal;
  return result;
}

async function run() {
  const initial = await boot();
  const base = snapshot(initial.page);
  check(initial.page.run('ROUND_GOAL'), 20, 'Fresh production rounds use twenty real passes');
  check(initial.observer.options.getPassesPerStep(), 2, 'Controller reads the current round rule');

  // All twenty accepted submissions exercise actual scheduling and saved
  // evidence, rather than manufacturing a count to make the finale pass.
  for (let count = 1; count <= 20; count++) {
    const char = await submit(initial.page);
    check(initial.page.run('passedCount'), count, 'Each real independent pass counts once');
    const saved = JSON.parse(initial.page.storage.get(SAVE));
    check(saved.sessionProgress.passedCount, count, 'Formal count persists before the child continues');
    check(saved.sessionProgress.roundGoal, 20, 'New rule survives a saved round');
    check(saved.bank.find(item => item.char === char).passedDays.includes(TODAY), true,
      'A formal success still records its original daily learning evidence');
    const pass = initial.observer.calls.filter(([kind]) => kind === 'pass').at(-1);
    check(pass[1], count, 'Controller receives formal counts, including odd counts');
    const id = initial.observer.options.rewardEvent('pass', count);
    check(id.endsWith(':pass:' + count), true, 'Reward identity uses the real pass, not a rounded scene count');
    if (count < 20) {
      initial.page.tap('continueBtn');
      check(initial.page.run('finale.classList.contains("show")'), false, 'No premature completion before pass twenty');
    }
  }
  const scenes = initial.page.run('state.scenesUnlocked');
  initial.page.tap('continueBtn');
  check(initial.page.run('state.scenesUnlocked'), scenes + 1, 'Twenty passes earn one exploration');
  initial.page.run('showFinale(false)');
  check(initial.page.run('state.scenesUnlocked'), scenes + 1, 'Repeated settlement cannot add an exploration');
  check(initial.observer.calls.filter(([kind, empty, count, mastered, awarded]) =>
    kind === 'finale' && empty === false && count === 20 && awarded === true).length, 1,
  'Only one completion reward is requested');

  const completeSave = snapshot(initial.page);
  const restoredComplete = await boot(completeSave);
  check(restoredComplete.page.run('passedCount'), 20, 'Completed twenty-pass round restores its real count');
  check(restoredComplete.observer.options.getPassesPerStep(), 2, 'Restored twenty-pass round keeps two-per-step');
  check(restoredComplete.observer.calls.some(([kind]) => kind === 'pass'), false, 'Reload never replays a pass');
  check(restoredComplete.observer.calls.some(([kind, empty, count, mastered, awarded]) =>
    kind === 'finale' && awarded === true), false, 'Reload never requests the completion bonus again');

  for (const count of [0, 1, 9, 10, 19]) {
    const saved = round(base, count, {goal: 20});
    const {page, observer} = await boot(saved);
    check(page.run('passedCount'), count, 'New round restores exact odd/even count ' + count);
    check(observer.options.getPassesPerStep(), 2, 'New round mapping does not infer legacy from count ' + count);
    check(page.run('finale.classList.contains("show")'), false, 'New round below twenty remains playable');
    check(observer.calls.some(([kind]) => kind === 'pass'), false, 'Restoration does not manufacture formal passes');
  }

  // Legacy unfinished rounds gain no invented passes when they adopt the new
  // requirement. A previous early end at nine remains resumable at nine.
  for (const count of [0, 1, 9]) {
    const {page, observer} = await boot(round(base, count));
    check(page.run('passedCount'), count, 'Unfinished legacy count is preserved');
    check(observer.options.getPassesPerStep(), 2, 'Unfinished legacy round adopts two-per-step');
    const bankBefore = plain(page.run('state.bank'));
    check(bankBefore, base.bank, 'Restoring a new difficulty leaves all learning evidence untouched');
    await submit(page);
    check(page.run('passedCount'), count + 1, 'Next real answer follows the preserved legacy count');
    check(JSON.parse(page.storage.get(SAVE)).sessionProgress.roundGoal, 20, 'Migrated rule persists');
  }
  const early = await boot(round(base, 9, {completed: true}));
  check(early.page.run('passedCount'), 9, 'Early-ended legacy round retains nine real passes');
  early.page.tap('restartBtn');
  check(early.page.run('passedCount'), 9, 'Resume early end without clearing or doubling passes');
  check(early.observer.options.getPassesPerStep(), 2, 'Early-ended round resumes under the new rule');

  for (const goal of [undefined, 10]) for (const completed of [false, true]) {
    const saved = round(base, 10, {goal, completed, awarded: completed});
    const {page, observer} = await boot(saved);
    check(page.run('passedCount'), 10, 'An earned legacy ending is not turned into fake new passes');
    check(observer.options.getPassesPerStep(), 1, 'The already-earned legacy ending keeps its former ten-step mapping');
    const idBefore = observer.options.rewardEvent('complete', 10);
    check(idBefore, 'round:' + saved.sessionProgress.roundId + ':complete:10', 'Legacy reward identity remains stable');
    if (!completed) page.tap('continueBtn');
    const checkpoint = snapshot(page);
    const again = await boot(checkpoint);
    check(again.observer.options.rewardEvent('complete', 10), idBefore, 'Legacy identity remains stable after saving and reloading');
    check(again.observer.calls.some(([kind, empty, count, mastered, awarded]) =>
      kind === 'finale' && awarded === true), false, 'Reloading a settled legacy ending does not re-award it');
    page.tap('restartBtn');
    check(page.run('passedCount'), 0, 'Leaving an earned legacy ending starts at zero');
    check(observer.options.getPassesPerStep(), 2, 'The next level always uses twenty passes');
    check(JSON.parse(page.storage.get(SAVE)).sessionProgress.roundGoal, 20, 'Next-level new rule is saved');
  }

  // The new story retains its own round. Sharing learning history must neither
  // strip its goal nor replace the old game's independent session.
  const shared = initial.page.context.window.HanziSharedLearning;
  const independent = round(base, 19, {goal: 20});
  const legacy = round(base, 7, {goal: 10});
  const projected = shared.storyRecord(independent);
  check(projected.sessionProgress.roundGoal, 20, 'Story projection preserves new metadata');
  check(shared.assemble(shared.learningRecord(independent, legacy), projected).sessionProgress.roundGoal, 20,
    'Reassembly preserves the new story goal');
  check(shared.learningRecord(independent, legacy).sessionProgress.roundGoal, 10,
    'Shared learning retains the legacy game session separately');
  check(initial.page.network.every(call => call.kind !== 'unexpected'), true, 'Only local frozen glyph fixtures were accessed');
  console.log('two-pass-round-integration: ' + assertions + ' checks passed; 20 real glyph submissions, odd/even saves, legacy earned endings, next-round reset, stable reward identities and story isolation.');
}

run().catch(error => {console.error(error); process.exitCode = 1;});
