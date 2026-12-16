'use strict';

const assert = require('node:assert/strict');
const {webcrypto} = require('node:crypto');
const {create} = require('../progress-sync.js');
const shared = require('../shared-learning.js');
const META = 'hanzi-magic-herbalist-sync-v1';
const BACKUP = 'hanzi-magic-herbalist-sync-backups-v1';
const PASSWORD = 'synthetic automatic merge family only';
const TODAY = '2026-12-16';
const clone = value => structuredClone(value);
const item = (char, changes = {}) => ({char, pinyin:'zì', word:char,
  box:1, interval:1, lastSeen:null, history:[], passedDays:[], wrongToday:0, ...changes});
const state = (...bank) => ({bank, bankVersion:5, priorityQueue:[], dailyCount:20, scenesUnlocked:0});
function storage() {
  const values = new Map();
  return {values, failBackup:false,
    getItem(key) { return values.get(key) ?? null; },
    setItem(key, value) {
      if (key === BACKUP && this.failBackup) throw new DOMException('Synthetic full backup', 'QuotaExceededError');
      if (key === BACKUP && this.beforeBackup) {
        const action = this.beforeBackup; this.beforeBackup = null;
        action();
      }
      values.set(key, value);
    },
    removeItem(key) { values.delete(key); },
  };
}
function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return {promise, resolve};
}
function firestore() {
  const docs = new Map(), calls = [];
  let revision = 0, heldRead = null, beforePatch = null;
  return {
    calls,
    pauseNextRead() {
      const ready = deferred(), release = deferred();
      heldRead = {ready, release};
      return {ready:ready.promise, release:release.resolve};
    },
    beforeNextPatch(action) { beforePatch = action; },
    async fetch(url, options) {
      const address = new URL(url);
      assert.equal(address.hostname, 'firestore.googleapis.com');
      assert.equal(options.cache, 'no-store');
      calls.push(options.method);
      if (options.method === 'GET') {
        const current = clone(docs.get(address.pathname));
        if (heldRead) {
          const pause = heldRead; heldRead = null;
          pause.ready.resolve();
          await pause.release.promise;
        }
        return {ok:Boolean(current), status:current ? 200 : 404, json:async () => current};
      }
      assert.equal(options.method, 'PATCH');
      if (beforePatch) {
        const action = beforePatch; beforePatch = null;
        await action();
      }
      const current = docs.get(address.pathname);
      const matches = current
        ? address.searchParams.get('currentDocument.updateTime') === current.updateTime
        : address.searchParams.get('currentDocument.exists') === 'false';
      if (!matches) return {ok:false, status:412, json:async () => ({error:{status:'FAILED_PRECONDITION'}})};
      const record = {...JSON.parse(options.body),
        updateTime:new Date(Date.UTC(2026, 11, 16, 12) + ++revision).toISOString()};
      docs.set(address.pathname, record);
      return {ok:true, status:200, json:async () => clone(record)};
    },
  };
}
function device(server, initial, overrides = {}, browserStorage = storage()) {
  let current = clone(initial);
  const applied = [], applicationChecks = [], timers = new Set();
  const options = {
    projectId:'synthetic-auto-merge', crypto:webcrypto, storage:browserStorage, fetch:server.fetch,
    mergeOnConflict:true, autoMergeOnConflict:true,
    getState:() => current,
    canApply(reason) { applicationChecks.push(reason); return true; },
    now:() => Date.UTC(2026, 11, 16, 12),
    setTimeout(callback, ms) { const handle = {callback, ms}; timers.add(handle); return handle; },
    clearTimeout(handle) { timers.delete(handle); },
    applyState(next, reason) {
      applied.push(reason);
      assert.ok(browserStorage.values.has(BACKUP), 'Both snapshots are backed up before any application');
      current = options.mergeOnConflict && ['conflict-merge', 'join-family', 'join-password-family'].includes(reason)
        ? shared.mergeLearning(next, current) : clone(next);
    },
    ...overrides,
  };
  const client = create(options);
  return {client, options, applied, applicationChecks, storage:browserStorage,
    value:() => clone(current),
    change(next) { current = clone(next); client.changed(); },
  };
}
async function pair(overrides = {}) {
  const server = firestore();
  const parent = device(server, state(item('嗅')));
  assert.equal((await parent.client.createPasswordFamily(PASSWORD)).kind, 'synced');
  const child = device(server, parent.value(), overrides);
  assert.equal((await child.client.joinPasswordFamily(PASSWORD)).kind, 'synced');
  return {server, parent, child};
}
function addTask(device, char, requestedAt) {
  const value = device.value();
  if (!value.bank.some(entry => entry.char === char)) value.bank.push(item(char, {fromParent:true}));
  value.priorityQueue.unshift({char, word:char, pinyin:'zì',
    requestId:requestedAt.toString(36) + '-task', addedDay:TODAY, requestedAt, completedDay:null});
  device.change(value);
}
function formalPass(device, char, day = TODAY) {
  const value = device.value(), target = value.bank.find(entry => entry.char === char);
  target.history.push({day, outcome:'first-try'});
  if (!target.passedDays.includes(day)) target.passedDays.push(day);
  target.lastSeen = day; target.box++;
  device.change(value);
}
function assertMerged(value, tasks, passCount = 1) {
  const target = value.bank.find(entry => entry.char === '嗅');
  assert.equal(target.history.length, passCount);
  assert.deepEqual(target.passedDays, [TODAY]);
  for (const char of tasks) assert.ok(value.priorityQueue.some(entry => entry.char === char && !entry.completedDay));
}

async function concurrentImportAndPractice() {
  const {server, parent, child} = await pair();
  addTask(parent, '韭', 1797421151383);
  addTask(parent, '尽', 1797421151463);
  assert.equal((await parent.client.sync()).kind, 'synced');
  formalPass(child, '嗅');
  const writes = server.calls.filter(method => method === 'PATCH').length;
  const merged = await child.client.sync();
  assert.equal(merged.kind, 'pending');
  assert.equal(child.applied.at(-1), 'conflict-merge');
  assertMerged(child.value(), ['韭', '尽']);
  assert.deepEqual(child.value().priorityQueue.map(entry => entry.char), ['尽', '韭']);
  assert.equal(server.calls.filter(method => method === 'PATCH').length, writes,
    'The first conflict step adopts a backed-up merge rather than overwriting the remote state');
  const backups = await child.client.listBackups();
  const evidence = backups.find(entry => entry.reason === 'conflict-merge');
  assert.equal(evidence.local.bank[0].history.length, 1);
  assert.equal(evidence.remote.priorityQueue.length, 2);
  assert.ok(child.applicationChecks.includes('conflict-merge'), 'The safe-application gate receives the operation reason');
  assert.equal((await child.client.sync()).kind, 'synced');
  assert.equal((await parent.client.sync()).kind, 'synced');
  assertMerged(parent.value(), ['韭', '尽']);
  await parent.client.disconnect(); await child.client.disconnect();
}

async function pendingAndExistingConflictRetry() {
  let safe = false;
  const {parent, child} = await pair({autoMergeOnConflict:false});
  addTask(parent, '韭', 1797421151383);
  assert.equal((await parent.client.sync()).kind, 'synced');
  formalPass(child, '嗅');
  assert.equal((await child.client.sync()).kind, 'conflict', 'Default/manual callers retain their existing workflow');
  child.options.autoMergeOnConflict = true;
  child.options.canApply = reason => reason === 'conflict-merge' && safe;
  assert.equal((await child.client.sync()).kind, 'pending');
  assert.equal(child.applied.length, 1, 'Unsafe handwriting leaves the old question and local practice intact');
  assert.equal(child.value().priorityQueue.length, 0);
  safe = true;
  assert.equal((await child.client.sync()).kind, 'pending', 'A later safe sync retries without a manual conflict choice');
  assertMerged(child.value(), ['韭']);
  assert.equal((await child.client.sync()).kind, 'synced');
  await parent.client.disconnect(); await child.client.disconnect();
}

async function interruptedAdoptionOnReopen() {
  const {parent, child, server} = await pair();
  addTask(parent, '韭', 1797421151383);
  await parent.client.sync();
  formalPass(child, '嗅');
  const meta = JSON.parse(child.storage.values.get(META));
  child.storage.values.set(META, JSON.stringify({...meta, requireConflict:true}));
  const reopened = device(server, child.value(), {}, child.storage);
  assert.equal(reopened.client.status().kind, 'conflict');
  assert.equal((await reopened.client.start()).kind, 'pending');
  assertMerged(reopened.value(), ['韭']);
  assert.equal(JSON.parse(child.storage.values.get(META)).requireConflict, false);
  assert.equal((await reopened.client.sync()).kind, 'synced');
  await reopened.client.disconnect(); await parent.client.disconnect();
}

async function latestPracticeDuringNetworkRead() {
  const {parent, child, server} = await pair();
  addTask(parent, '韭', 1797421151383);
  await parent.client.sync();
  const gate = server.pauseNextRead();
  const syncing = child.client.sync();
  await gate.ready;
  formalPass(child, '嗅');
  gate.release();
  assert.equal((await syncing).kind, 'pending');
  assertMerged(child.value(), ['韭']);
  assert.equal((await child.client.sync()).kind, 'synced');
  await parent.client.disconnect(); await child.client.disconnect();
}

async function casRaceRetainsBothSides() {
  const {parent, child, server} = await pair();
  addTask(parent, '韭', 1797421151383);
  await parent.client.sync();
  formalPass(child, '嗅');
  assert.equal((await child.client.sync()).kind, 'pending');
  server.beforeNextPatch(async () => {
    addTask(parent, '尽', 1797421151463);
    assert.equal((await parent.client.sync()).kind, 'synced');
  });
  assert.equal((await child.client.sync()).kind, 'conflict', 'A CAS failure never overwrites a newer remote record');
  assertMerged(child.value(), ['韭']);
  assert.equal((await child.client.sync()).kind, 'pending', 'The next automatic sync rereads and merges the winning remote write');
  assertMerged(child.value(), ['韭', '尽']);
  assert.equal((await child.client.sync()).kind, 'synced');
  assert.equal((await parent.client.sync()).kind, 'synced');
  assertMerged(parent.value(), ['韭', '尽']);
  await parent.client.disconnect(); await child.client.disconnect();
}

async function localRevisionDuringBackup() {
  const {parent, child, server} = await pair();
  addTask(parent, '韭', 1797421151383);
  await parent.client.sync(); formalPass(child, '嗅');
  child.storage.beforeBackup = () => formalPass(child, '嗅');
  const writes = server.calls.filter(method => method === 'PATCH').length;
  assert.equal((await child.client.sync()).kind, 'conflict');
  assert.equal(child.value().bank[0].history.length, 2, 'A local revision during backup survives the rejected stale application');
  assert.equal(child.applied.length, 1, 'A changed local revision blocks application before the page can be replaced');
  assert.equal(server.calls.filter(method => method === 'PATCH').length, writes);
  assert.equal((await child.client.sync()).kind, 'pending');
  assertMerged(child.value(), ['韭'], 2);
  assert.equal((await child.client.sync()).kind, 'synced');
  await parent.client.disconnect(); await child.client.disconnect();
}

async function protectedPullAndStrictJoin() {
  const server = firestore();
  const parent = device(server, state(item('嗅'), item('丁')));
  await parent.client.createPasswordFamily(PASSWORD);
  const child = device(server, parent.value());
  await child.client.joinPasswordFamily(PASSWORD);
  child.options.wouldLoseProgress = remote => !remote.bank.some(entry => entry.char === '丁');
  const legacy = parent.value();
  legacy.bank = legacy.bank.filter(entry => entry.char !== '丁');
  parent.change(legacy); addTask(parent, '韭', 1797421151383);
  await parent.client.sync();
  assert.equal((await child.client.sync()).kind, 'pending');
  assert.equal(child.applied.at(-1), 'conflict-merge', 'A protected pull merges even when this device had no unsynced edit');
  assert.ok(child.value().bank.some(entry => entry.char === '丁'));
  assert.ok(child.value().priorityQueue.some(entry => entry.char === '韭'));
  await child.client.sync();

  const strict = device(server, state(item('丙')), {canApply:reason => reason === 'conflict-merge'});
  const reads = server.calls.length;
  assert.equal((await strict.client.joinPasswordFamily(PASSWORD)).kind, 'pending');
  assert.equal(strict.client.status().connected, false, 'An automatic hot-update gate does not authorize a manual family join');
  assert.equal(server.calls.length, reads);
  assert.deepEqual(strict.value(), state(item('丙')));
  await parent.client.disconnect(); await child.client.disconnect();
}

async function backupAndEpochSafety() {
  const {parent, child, server} = await pair();
  addTask(parent, '韭', 1797421151383);
  await parent.client.sync(); formalPass(child, '嗅');
  const original = child.value(), writes = server.calls.filter(method => method === 'PATCH').length;
  child.storage.failBackup = true;
  assert.equal((await child.client.sync()).kind, 'error');
  assert.deepEqual(child.value(), original, 'Failed durable backup blocks adoption');
  assert.equal(server.calls.filter(method => method === 'PATCH').length, writes);
  child.storage.failBackup = false;
  const gate = server.pauseNextRead();
  const syncing = child.client.sync();
  await gate.ready;
  await child.client.disconnect();
  gate.release();
  assert.equal((await syncing).kind, 'off');
  assert.deepEqual(child.value(), original, 'A cancelled epoch cannot apply a late network response');
  assert.equal(server.calls.filter(method => method === 'PATCH').length, writes);
  await parent.client.disconnect();
}

async function optInRequiresMergeCapability() {
  for (const overrides of [{autoMergeOnConflict:false}, {mergeOnConflict:false}, {applyState:undefined}]) {
    const server = firestore(), initial = state(item('嗅'));
    const parent = device(server, initial);
    await parent.client.createPasswordFamily(PASSWORD);
    const browserStorage = storage();
    browserStorage.values.set(META, parent.storage.values.get(META));
    const child = device(server, initial, overrides, browserStorage);
    assert.equal((await child.client.start()).kind, 'synced');
    addTask(parent, '韭', 1797421151383); await parent.client.sync();
    formalPass(child, '嗅');
    assert.equal((await child.client.sync()).kind, 'conflict');
    const reads = server.calls.length;
    assert.equal((await child.client.sync()).kind, 'conflict');
    assert.equal(server.calls.length, reads, 'An unapproved or incapable caller keeps manual conflict handling');
    assert.equal(child.value().bank[0].history.length, 1);
    assert.equal(child.value().priorityQueue.length, 0);
    await parent.client.disconnect(); await child.client.disconnect();
  }
}

(async () => {
  await concurrentImportAndPractice();
  await pendingAndExistingConflictRetry();
  await interruptedAdoptionOnReopen();
  await latestPracticeDuringNetworkRead();
  await casRaceRetainsBothSides();
  await localRevisionDuringBackup();
  await protectedPullAndStrictJoin();
  await backupAndEpochSafety();
  await optInRequiresMergeCapability();
  console.log('Automatic progress merge: parent tasks plus child practice, safe-point retries, interrupted adoption, read/CAS races, backup/epoch protection and explicit opt-in passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
