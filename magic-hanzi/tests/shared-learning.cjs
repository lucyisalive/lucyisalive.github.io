'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { mergeLearning, mergeMastery, mergeRequests, learningRecord, storyRecord, assemble } = require('../shared-learning.js');

const d1 = '2026-11-13', d2 = '2026-11-14', d3 = '2026-11-15', d4 = '2026-11-16';
const event = (day, outcome = 'first-try') => ({ day, outcome });
const item = (char, fields = {}) => ({
  char, box: 1, interval: 0, lastSeen: null, history: [], passedDays: [], wrongToday: 0, ...fields,
});
const request = (char, requestId, addedDay, fields = {}) => ({
  char, requestId, addedDay, completedDay: null, ...fields,
});
const round = roundId => ({ version: 1, day: d4, roundId, passedCount: 5, completed: false, sceneAwarded: false });
const oldSave = {
  bank: [
    item('林', { lastSeen: d3, box: 3, interval: 7, wrongDay: d3, stuck: false,
      history: [event(d1), event(d1), event(d3, 'retest-pass')], passedDays: [d1, d3] }),
    item('山', { lastSeen: d4, box: 3, interval: 7, word: '山川', pinyin: 'shān', fromParent: true }),
    item('月', { lastSeen: d4, wrongDay: d4, wrongToday: 0, stuck: false, word: '月光', fromParent: true }),
    item('水', { lastSeen: d2, word: '流水', fromParent: true }),
    item('舟'),
  ],
  priorityQueue: [request('月', 'old-moon', d4), request('林', 'common', d3), request('水', 'old-water', d2)],
  bankVersion: 5, dailyCount: 9, scenesUnlocked: 8, sessionProgress: round('old-round'),
};
const newSave = {
  bank: [
    item('林', { lastSeen: d4, box: 4, interval: 14, wrongDay: d4, wrongToday: 2,
      history: [event(d1), event(d1), event(d1), event(d2, 'abandoned'), event(d2, 'first-try'), event(d3, 'retest-pass'), event(d4)],
      passedDays: [d3, d2, d4, d1], word: '森林', pinyin: 'lín', sentence: '森林里有高大的树。', fromParent: true }),
    item('山', { lastSeen: d4, box: 6, interval: 30, word: '爬山', history: [event(d4)], passedDays: [d4] }),
    item('月', { lastSeen: d4, wrongDay: d4, wrongToday: 3, stuck: true, stuckDay: d4, word: '月亮', fromParent: true }),
    item('水', { lastSeen: d3, word: '雨水', fromParent: true }),
    item('星', { history: [event(d4)], passedDays: [d4] }),
    item('雨'),
  ],
  priorityQueue: [request('星', 'new-star', d4), request('水', 'new-water', d3),
    request('月', 'new-moon', d4, { completedDay: d4 }), request('林', 'common', d3, { completedDay: d3, alts: ['lín'] })],
  bankVersion: 5, dailyCount: 10, scenesUnlocked: 2, sessionProgress: round('story-round'),
  herbalistStage: 'sea', coins: 15, inkLog: [{ rawS: 'synthetic private input' }],
};

const before = JSON.stringify([oldSave, newSave]);
const merged = mergeLearning(oldSave, newSave);
const byChar = new Map(merged.bank.map(entry => [entry.char, entry]));
assert.deepEqual([...byChar.keys()], ['林', '山', '月', '水', '舟', '星', '雨']);
assert.deepEqual(byChar.get('林').history, [event(d1), event(d1), event(d1), event(d2, 'abandoned'),
  event(d2, 'first-try'), event(d3, 'retest-pass'), event(d4)]);
assert.deepEqual(byChar.get('林').passedDays, [d1, d2, d3, d4]);
assert.equal(byChar.get('林').box, 4);
assert.equal(byChar.get('林').interval, 14);
assert.equal(byChar.get('林').wrongToday, 2);
assert.ok(!Object.hasOwn(byChar.get('林'), 'stuck'), 'A newer retry record clears the old stuck field');
assert.equal(byChar.get('林').word, '森林');
assert.equal(byChar.get('林').sentence, '森林里有高大的树。');
assert.equal(byChar.get('山').word, '山川');
assert.equal(byChar.get('山').box, 3, 'An ambiguous same-day schedule keeps the legacy state');
assert.equal(byChar.get('月').word, '月光');
assert.equal(byChar.get('月').wrongToday, 0, 'Keep the legacy same-day parent reset');
assert.equal(byChar.get('月').stuck, false);
assert.equal(byChar.get('水').word, '雨水', 'A newer parent request keeps the new word');
assert.deepEqual(merged.priorityQueue, [request('月', 'old-moon', d4), request('星', 'new-star', d4),
  request('林', 'common', d3, { completedDay: d3 }), request('水', 'new-water', d3)]);
assert.equal(merged.dailyCount, 9);
assert.equal(merged.scenesUnlocked, 8);
assert.deepEqual(merged.sessionProgress, round('old-round'));
assert.deepEqual(mergeLearning(merged, newSave), merged, 'Importing the same archive twice is idempotent');
assert.equal(JSON.stringify([oldSave, newSave]), before, 'Merging must leave both source saves intact');

const mark = (day, at) => ({ day, at });
const masteryA = {
  masteryReset: mark(d3, 900),
  masteryPassTimes: [mark(d3, 850), mark(d1, 25), mark(d4, 130)],
};
const masteryB = {
  masteryReset: mark(d4, 100),
  masteryPassTimes: [mark(d4, 115), mark(d1, 20), mark(d2, 50), mark('2026-02-30', 500)],
};
const mastery = mergeMastery(masteryA, masteryB);
assert.deepEqual(mastery, {
  masteryReset: mark(d4, 100),
  masteryPassTimes: [mark(d1, 25), mark(d2, 50), mark(d3, 850), mark(d4, 130)],
});
assert.deepEqual(mergeMastery(masteryA, masteryB), mergeMastery(masteryB, masteryA));
assert.deepEqual(mergeMastery(mastery, {masteryReset: mark(d4, 140)}).masteryReset, mark(d4, 140));
assert.deepEqual(mergeMastery({}, mastery), mastery, 'A legacy snapshot supplies no reset to supersede existing evidence');
assert.deepEqual(mergeMastery({masteryReset: mark(d4, -1), masteryPassTimes: []}), {masteryPassTimes: []});
assert.deepEqual(mergeMastery({}), {});
assert.notEqual(mastery.masteryReset, masteryB.masteryReset);
assert.notEqual(mastery.masteryPassTimes[0], masteryA.masteryPassTimes[1]);
const withMastery = mergeLearning({ ...oldSave, bank: [{ ...oldSave.bank[0], ...masteryA }] },
  { ...newSave, bank: [{ ...newSave.bank[0], ...masteryB }] });
assert.deepEqual(mergeMastery(withMastery.bank[0]), mastery);
assert.deepEqual(withMastery.bank[0].passedDays, [d1, d2, d3, d4], 'Mastery evidence does not replace historical passes');

const relearnA = {relearnStart: mark(d3, 110), ...masteryA};
const relearnB = {relearnStart: mark(d4, 125), ...masteryB};
const bothStarts = {...mastery, relearnStart: mark(d4, 125)};
assert.deepEqual(mergeMastery(relearnA, relearnB), bothStarts,
  'A parent report and a game-graded mistake retain separate latest starting points');
assert.deepEqual(mergeMastery(relearnB, relearnA), bothStarts);
assert.deepEqual(mergeMastery(bothStarts, {}), bothStarts, 'Legacy clients cannot erase a parent report');
assert.deepEqual(mergeMastery(bothStarts, {relearnStart:mark(d4, 150)}), {...bothStarts, relearnStart:mark(d4, 150)});
assert.deepEqual(mergeMastery({relearnStart:mark('2026-02-30', 150)}), {});
const relearnSave = {...oldSave, bank:[item('舞', {...relearnA, history:[event(d1)], passedDays:[d1]})]};
const relearnMerged = mergeLearning(relearnSave,
  {...newSave, bank:[item('舞', {...relearnB, history:[event(d2)], passedDays:[d2]})]});
assert.deepEqual(mergeMastery(relearnMerged.bank[0]), bothStarts);
assert.deepEqual(relearnMerged.bank[0].history, [event(d1), event(d2)]);
assert.deepEqual(relearnMerged.bank[0].passedDays, [d1, d2], 'Restarting a cycle does not delete old pass evidence');

const oldLegacyItem = item('分', { wrongDay: d2, word: '分别', pinyin: 'fēn', retired: false,
  structure: '上下', strokeCount: 4, curriculumId: 'synthetic', unit: 2, lesson: '第二课',
  history: [event(d1), { day: d2 }, event(d3, 'legacy-unknown'), event(d3, 'legacy-unknown')] });
const newLegacyItem = item('分', { wrongDay: d2, stuckDay: d3, stuck: true, wrongToday: 3,
  history: [event(d1), event(d2, null), event(d3, 'legacy-unknown'), event(d3, 'other-unknown')] });
const compatibility = mergeLearning({ ...oldSave, bank: [oldLegacyItem] }, { ...newSave, bank: [newLegacyItem] });
assert.deepEqual(compatibility.bank[0], { ...oldLegacyItem, stuckDay: d3, stuck: true, wrongToday: 3,
  history: [event(d1), { day: d2 }, event(d2, null), event(d3, 'legacy-unknown'),
    event(d3, 'legacy-unknown'), event(d3, 'other-unknown')] });

function queueOrder(oldQueue, newQueue) {
  return mergeLearning({ ...oldSave, priorityQueue: oldQueue }, { ...newSave, priorityQueue: newQueue })
    .priorityQueue.map(entry => entry.requestId);
}
assert.deepEqual(queueOrder([request('山', 'old-1', d4), request('舟', 'old-2', d4), request('林', 'old-3', d3)],
  [request('月', 'new-1', d4), request('星', 'new-2', d4), request('林', 'new-3', d4)]),
['old-1', 'old-2', 'new-1', 'new-2', 'new-3']);

const requestedAt = Date.UTC(2026, 10, 16, 10);
const firstRequest = request('舞', requestedAt.toString(36) + '-first', d4, {
  requestedAt, word:'鼓舞', pinyin:'wǔ', completedDay:d4, cancelledDay:d4, cancelledAt:requestedAt + 1,
});
const secondRequest = request('舞', (requestedAt + 2).toString(36) + '-second', d4, {
  requestedAt:requestedAt + 2, word:'舞台', pinyin:'wǔ', relearn:true, relearnStart:mark(d4, requestedAt + 2),
});
for (const queues of [[[firstRequest], [secondRequest]], [[secondRequest], [firstRequest]]]) {
  assert.deepEqual(mergeRequests(...queues), [secondRequest],
    'The latest same-day request wins, without inheriting an older completion or cancellation');
}
const olderRequestSave = {...oldSave,
  bank:[item('舞', {fromParent:true, word:'鼓舞', pinyin:'wǔ'})], priorityQueue:[firstRequest]};
const newerRequestSave = {...newSave,
  bank:[item('舞', {fromParent:true, word:'舞台', pinyin:'wǔ', relearnStart:secondRequest.relearnStart})],
  priorityQueue:[secondRequest]};
for (const saves of [[olderRequestSave, newerRequestSave], [newerRequestSave, olderRequestSave]]) {
  const value = mergeLearning(...saves);
  assert.equal(value.bank[0].word, '舞台', 'The bank context follows the selected newer same-day parent request');
  assert.deepEqual(value.priorityQueue, [secondRequest]);
  assert.deepEqual(value.bank[0].relearnStart, secondRequest.relearnStart);
}
const legacyFirst = {...firstRequest}; delete legacyFirst.requestedAt;
const legacySecond = {...secondRequest}; delete legacySecond.requestedAt;
assert.deepEqual(mergeRequests([legacySecond], [legacyFirst]), [legacySecond],
  'A real pre-upgrade base36 request timestamp keeps an old same-day request from returning');
assert.deepEqual(mergeRequests([legacyFirst], [legacySecond]), [legacySecond]);
const sameMillisecondA = {...secondRequest, requestId:'same-a'};
const sameMillisecondB = {...secondRequest, requestId:'same-b'};
assert.deepEqual(mergeRequests([sameMillisecondA], [sameMillisecondB]), [sameMillisecondB]);
assert.deepEqual(mergeRequests([sameMillisecondB], [sameMillisecondA]), [sameMillisecondB],
  'An exact timestamp collision converges without source-order dependence');

const currentRequest = {...secondRequest, completedDay:d4,
  cancelledDay:d4, cancelledAt:requestedAt + 8};
const staleRequest = {char:'舞', requestId:secondRequest.requestId, addedDay:d4, completedDay:null,
  word:'舞台', pinyin:'wǔ'};
for (const queues of [[[currentRequest], [staleRequest]], [[staleRequest], [currentRequest]]]) {
  const mergedRequest = mergeRequests(...queues)[0];
  assert.equal(mergedRequest.completedDay, d4, 'A missing completion from a stale device cannot reopen the same request');
  assert.equal(mergedRequest.cancelledDay, d4);
  assert.equal(mergedRequest.cancelledAt, requestedAt + 8, 'A missing cancellation cannot revive the same request');
  assert.equal(mergedRequest.requestedAt, secondRequest.requestedAt);
  assert.equal(mergedRequest.relearn, true);
  assert.deepEqual(mergedRequest.relearnStart, secondRequest.relearnStart);
  assert.deepEqual(mergeRequests([mergedRequest], [staleRequest]), [mergedRequest]);
}
const cancellationUpdate = {...currentRequest, cancelledAt:requestedAt + 10};
assert.deepEqual(mergeRequests([currentRequest], [cancellationUpdate]), [cancellationUpdate]);
assert.deepEqual(mergeRequests([cancellationUpdate], [currentRequest]), [cancellationUpdate]);

const projectedRelearn = learningRecord({...oldSave,
  bank:[{...relearnSave.bank[0], relearnStart:{...relearnA.relearnStart, rawInk:'synthetic'}}],
  priorityQueue:[{...currentRequest, relearnStart:{...currentRequest.relearnStart, rawInk:'synthetic'}}],
});
assert.deepEqual(projectedRelearn.bank[0].relearnStart, relearnA.relearnStart);
assert.deepEqual(projectedRelearn.priorityQueue, [currentRequest]);
projectedRelearn.priorityQueue[0].relearnStart.at++;
assert.equal(currentRequest.relearnStart.at, requestedAt + 2, 'Projected marks are independent copies');

const sentenceTarget = {char: '珊', word: '珊瑚', pinyin: 'shān'};
const sentenceText = '小鱼躲进鲜红的珊瑚，避开了大鱼。';
const sentenceBase = {
  ...oldSave,
  bank: [item('珊', {...sentenceTarget, fromParent: true})],
  priorityQueue: [request('珊', 'sentence-request', d4, sentenceTarget)],
};
const sentenceUpdate = {
  ...sentenceBase,
  bank: [{...sentenceBase.bank[0], sentence: sentenceText}],
  priorityQueue: [{...sentenceBase.priorityQueue[0], sentence: sentenceText, completedDay: d4}],
};
const sentenceMerged = mergeLearning(sentenceBase, sentenceUpdate);
assert.equal(sentenceMerged.bank[0].sentence, sentenceText, 'A delayed sentence fills the same bank target');
assert.equal(sentenceMerged.priorityQueue[0].sentence, sentenceText, 'The matching parent request gains the same sentence');
assert.equal(sentenceMerged.priorityQueue[0].completedDay, d4, 'Sentence enrichment preserves completion merging');
assert.deepEqual(mergeLearning(sentenceMerged, sentenceUpdate), sentenceMerged);
assert.equal(Object.hasOwn(sentenceBase.bank[0], 'sentence'), false, 'Enrichment leaves the source untouched');
for (const change of [{word: '珊瑚海'}, {pinyin: 'shàn'}, {requestId: 'replacement-request'}]) {
  const incompatible = {...sentenceUpdate,
    bank: [{...sentenceUpdate.bank[0], ...(change.requestId ? {} : change)}],
    priorityQueue: [{...sentenceUpdate.priorityQueue[0], ...change}]};
  const kept = mergeLearning(sentenceBase, incompatible);
  assert.equal(kept.bank[0].sentence, undefined, 'A changed word, reading, or request cannot supply an old hint');
  assert.equal(kept.priorityQueue[0].sentence, undefined);
}
const manualSentence = '家长写下的珊瑚例句应当完整保留。';
const manualBase = {...sentenceBase,
  bank: [{...sentenceBase.bank[0], sentence: manualSentence}],
  priorityQueue: [{...sentenceBase.priorityQueue[0], sentence: manualSentence}]};
const manualMerged = mergeLearning(manualBase, sentenceUpdate);
assert.equal(manualMerged.bank[0].sentence, manualSentence);
assert.equal(manualMerged.priorityQueue[0].sentence, manualSentence);
const manualBankOnly = mergeLearning({...manualBase, priorityQueue: sentenceBase.priorityQueue}, sentenceUpdate);
assert.equal(manualBankOnly.bank[0].sentence, manualSentence);
assert.equal(manualBankOnly.priorityQueue[0].sentence, manualSentence,
  'An empty old queue keeps its own bank sentence before a generated hint can be merged');
const manualQueueOnly = mergeLearning({...sentenceBase, priorityQueue: manualBase.priorityQueue}, sentenceUpdate);
assert.equal(manualQueueOnly.bank[0].sentence, manualSentence);
assert.equal(manualQueueOnly.priorityQueue[0].sentence, manualSentence);
const queueOnlyUpdate = mergeLearning(sentenceBase, {...sentenceUpdate, bank: sentenceBase.bank});
assert.equal(queueOnlyUpdate.bank[0].sentence, sentenceText,
  'A matching queue sentence is also usable when both bank entries are still empty');
const unqueuedSentences = mergeLearning({...sentenceBase, priorityQueue: []}, {...sentenceUpdate, priorityQueue: []});
assert.equal(unqueuedSentences.bank[0].sentence, sentenceText,
  'A matching ordinary bank target without a parent request can receive a sentence');
assert.equal(mergeLearning(sentenceBase, {...sentenceUpdate, priorityQueue: []}).bank[0].sentence, undefined,
  'A missing request on only the donor side cannot authorize filling the selected bank sentence');
assert.equal(mergeLearning({...sentenceBase, priorityQueue: []}, sentenceUpdate).bank[0].sentence, sentenceText,
  'An already saved sentence remains attached when the existing rules select a newer parent request');

const dirtyNewSave = {
  ...newSave,
  bank: [{ ...newSave.bank[0], rawS: 'synthetic', history: [{ ...event(d4), rawS: 'synthetic' }] }],
  priorityQueue: [{ ...newSave.priorityQueue[0], alts: ['xīng'], ink: 'synthetic' }],
};
const shared = learningRecord(dirtyNewSave, { ...oldSave, sessionProgress: { ...oldSave.sessionProgress, rawS: 'synthetic' } });
assert.deepEqual(Object.keys(shared), ['bank', 'bankVersion', 'priorityQueue', 'dailyCount', 'scenesUnlocked', 'sessionProgress']);
assert.equal(shared.scenesUnlocked, oldSave.scenesUnlocked);
assert.deepEqual(shared.sessionProgress, oldSave.sessionProgress);
assert.deepEqual(shared.bank[0].history, [event(d4)]);
assert.deepEqual(shared.priorityQueue[0].alts, ['xīng']);
assert.doesNotMatch(JSON.stringify(shared), /rawS|"ink"|"coins"|herbalistStage/);
shared.priorityQueue[0].alts.push('xìng');
assert.deepEqual(dirtyNewSave.priorityQueue[0].alts, ['xīng']);
assert.equal(learningRecord(newSave).scenesUnlocked, 0);
assert.ok(!Object.hasOwn(learningRecord(newSave), 'sessionProgress'));

const story = storyRecord(newSave);
assert.deepEqual(story, { herbalistStage: 'sea', scenesUnlocked: 2, sessionProgress: round('story-round') });
const runtime = assemble(merged, story);
assert.deepEqual(runtime.bank, merged.bank);
assert.deepEqual(runtime.priorityQueue, merged.priorityQueue);
assert.equal(runtime.herbalistStage, 'sea');
assert.equal(runtime.scenesUnlocked, 2);
assert.deepEqual(runtime.sessionProgress, round('story-round'));
const firstLaunch = assemble(oldSave);
assert.equal(firstLaunch.scenesUnlocked, 0);
assert.ok(!Object.hasOwn(firstLaunch, 'sessionProgress'), 'A legacy round must not appear in the new story');

const browser = vm.createContext({ window: {} });
vm.runInContext(fs.readFileSync(require.resolve('../shared-learning.js'), 'utf8'), browser);
assert.equal(typeof browser.window.HanziSharedLearning.mergeLearning, 'function');
assert.equal(typeof browser.window.HanziSharedLearning.mergeMastery, 'function');
assert.equal(typeof browser.window.HanziSharedLearning.mergeRequests, 'function');
assert.equal(typeof browser.window.HanziSharedLearning.assemble, 'function');

console.log('Shared learning: dates, history multiplicity, parent priority, retry state, and story separation passed.');
