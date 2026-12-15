'use strict';

// Use the real encrypted synchronization controller with the existing synthetic
// server/storage fixtures; no family account or external request is contacted.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { learningRecord, storyRecord, assemble } = require('../shared-learning.js');
const fixtureText = fs.readFileSync(path.join(__dirname, 'progress-sync-backups.cjs'), 'utf8');
const boundary = fixtureText.indexOf('\nif (require.main === module)');
assert.ok(boundary > 0);
const { firestore, device, storage, lesson, password } = new Function('require',
  fixtureText.slice(0, boundary) + '\nreturn {firestore,device,storage,lesson,password:PASSWORD};')(require);

async function run() {
  for (const [roundGoal, passedCount, completed] of [[20, 1, false], [20, 19, false], [20, 20, true], [10, 10, true], [undefined, 10, true]]) {
    const session = { version: 1, day: '2026-12-15', roundId: 'synthetic-' + passedCount + '-' + roundGoal,
      passedCount, completed, sceneAwarded: completed };
    if (roundGoal !== undefined) session.roundGoal = roundGoal;
    const original = { ...lesson('字'), herbalistStage: 'armor', sessionProgress: session };
    assert.deepEqual(storyRecord(original).sessionProgress, session);
    assert.deepEqual(assemble(learningRecord(original), storyRecord(original)).sessionProgress, session,
      'Local story persistence retains true count and its earned round threshold');
    assert.deepEqual(learningRecord(original, original).sessionProgress, session,
      'The separate legacy-learning projection keeps its own optional threshold');
    assert.ok(!Object.hasOwn(learningRecord(original), 'sessionProgress'),
      'New story progress must not leak into the old game learning session');

    const server = firestore();
    const author = device(server, original, storage());
    const reader = device(server, lesson('甲'), storage());
    try {
      assert.equal((await author.client.createPasswordFamily(password)).kind, 'synced');
      assert.equal((await reader.client.joinPasswordFamily(password)).kind, 'synced');
      assert.deepEqual(reader.value().sessionProgress, session,
        'Encrypted synchronization retains odd real counts, new20 and earned legacy10');
      assert.deepEqual(server.calls, ['GET', 'PATCH', 'GET']);
    } finally {
      await author.client.disconnect();
      await reader.client.disconnect();
    }
  }
  for (const roundGoal of [0, 15, 21, '20', null]) {
    const server = firestore();
    const malformed = { ...lesson('字'), sessionProgress: {version:1, day:'2026-12-15', roundId:'invalid',
      passedCount:1, completed:false, sceneAwarded:false, roundGoal} };
    const rejected = device(server, malformed, storage());
    assert.equal((await rejected.client.createPasswordFamily(password)).kind, 'error');
    assert.deepEqual(server.calls, [], 'Invalid round thresholds are rejected before any network operation');
    await rejected.client.disconnect();
  }
  console.log('Round targets: local story separation, odd-count and legacy encrypted round-trips, invalid-target barrier passed.');
}
run().catch(error => {console.error(error); process.exitCode = 1;});
