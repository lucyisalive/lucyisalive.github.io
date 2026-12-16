'use strict';

// Execute the actual built page and encrypted-family controller. Browser,
// glyph, clock and network boundaries use the existing isolated fixture only.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const integration = fs.readFileSync(path.join(__dirname, 'shared-learning-integration.cjs'), 'utf8');
const end = integration.indexOf('\ntest().then(');
assert.ok(end > 0);
const fixture = new Function('require', '__dirname', 'process', integration.slice(0, end) + `
  return {setup,mockLegacyFirestore,item,read,tapSyncButton,waitFor,indexedDB,
    OLD_SAVE,LOCATION,PASSWORD,TODAY,webcrypto,TextEncoder,TextDecoder};
`)(require, __dirname, process);
const clone = value => JSON.parse(JSON.stringify(value));

async function makePage({request=false, database=false}={}){
  const requestedChar = request === 'solid' ? '固' : '龙';
  const oldRequest = {char:requestedChar,pinyin:requestedChar === '固' ? 'gù' : 'lóng',
    word:requestedChar === '固' ? '牢固' : '恐龙',addedDay:fixture.TODAY,
    completedDay:null,requestedAt:10,requestId:requestedChar === '固' ? 'old-solid' : 'old-dragon'};
  const local = {bankVersion:5,dailyCount:20,scenesUnlocked:0,
    priorityQueue:request ? [oldRequest] : [],bank:[
      {...fixture.item('龙','lóng'),word:'恐龙',...(request ? {fromParent:true} : {})},
      {...fixture.item('固','gù'),word:'牢固',...(request === 'solid' ? {fromParent:true} : {})},
      {...fixture.item('犬','quǎn'),word:'犬牙'},
      {...fixture.item('山','shān'),word:'高山'},
    ]};
  const firestore = fixture.mockLegacyFirestore(local);
  const db = database ? fixture.indexedDB() : undefined;
  const {environment,flush,inkFor} = fixture.setup(require,__dirname,process,
    {crypto:fixture.webcrypto,TextEncoder:fixture.TextEncoder,TextDecoder:fixture.TextDecoder,
      firestore,indexedDB:db,beforeMain:database ? context => {
        const write = context.localStorage.setItem;
        context.localStorage.setItem = (key,value) => {
          if(key === fixture.OLD_SAVE) throw new DOMException('Synthetic primary-storage quota','QuotaExceededError');
          return write(key,value);
        };
      } : undefined});
  const page = environment({initialStorage:[[fixture.OLD_SAVE,JSON.stringify(local)]],location:fixture.LOCATION});
  await flush();
  page.tap('settingsBtn');
  page.ids.get('cloudSyncPassword').value = fixture.PASSWORD;
  await fixture.tapSyncButton(page,'cloudSyncJoinBtn');
  if(page.run('cloudSyncController.status().kind') !== 'synced') await fixture.tapSyncButton(page,'cloudSyncNowBtn');
  page.tap('closePanelBtn');
  await page.run('cloudSyncController.sync()');
  await flush();
  page.run(`presentDoor(state.bank.find(item => item.char === '${request ? requestedChar : '固'}'),'free',1)`);
  await flush();
  assert.equal(page.run('syncCanApplyProgress()'),true);
  return {page,firestore,flush,inkFor,db};
}

function newerBatch(page,{sameChar=false,reset=false}={}){
  const current = JSON.parse(page.run('JSON.stringify(getCloudProgressState())'));
  const at = page.run('Date.now()') + 1000;
  const entries = [{char:'山',word:'高山',pinyin:'shān',addedDay:fixture.TODAY,
    completedDay:null,requestedAt:at,requestId:'new-mountain'}];
  const target = sameChar === '固' ? '固' : '龙';
  if(sameChar) entries.push({char:target,word:target === '固' ? '顽固' : '飞龙',
    pinyin:target === '固' ? 'gù' : 'lóng',addedDay:fixture.TODAY,
    completedDay:null,requestedAt:at+1,requestId:target === '固' ? 'new-solid' : 'new-dragon'});
  return {...current,priorityQueue:[...entries.reverse(),...current.priorityQueue.filter(item => !entries.some(next => next.char === item.char))],
    bank:current.bank.map(item => item.char === target && sameChar
      ? {...item,word:target === '固' ? '顽固' : '飞龙',fromParent:true,
        ...(reset ? {masteryReset:{day:fixture.TODAY,at:at+2}} : {})} : item)};
}

async function pollReceivesLatest(){
  const {page,firestore} = await makePage();
  const before = firestore.calls.length;
  firestore.anotherDeviceSaved(newerBatch(page));
  page.advance(8500);
  await fixture.waitFor(() => page.run('currentItem.char') === '山','Visible idle page polls and selects the new parent task');
  assert.ok(firestore.calls.length > before);
  assert.equal(page.run('currentParentRequestId'),'new-mountain');
  assert.equal(page.run('passedCount'),0);
  assert.equal(page.run("state.bank.find(item => item.char === '固').history.length"),0);
}

async function concurrentAnswerAndNewBatchMerge(){
  const {page,firestore,flush} = await makePage();
  firestore.anotherDeviceSaved(newerBatch(page));
  page.run('handleAttemptResult(true)');
  await flush();
  const banner = page.ids.get('resultBanner').textContent;
  const round = page.run('syncRoundId');
  await page.run('cloudSyncController.sync()');
  assert.notEqual(page.run('cloudSyncController.status().kind'),'conflict');
  assert.equal(page.run('currentItem.char'),'固','Keep the answered question and its feedback');
  assert.equal(page.ids.get('resultBanner').textContent,banner);
  assert.equal(page.ids.get('continueBtn').classList.contains('show'),true);
  assert.equal(page.run('passedCount'),1);
  assert.equal(page.run('syncRoundId'),round);
  assert.deepEqual(Array.from(page.run("state.bank.find(item => item.char === '固').passedDays")),[fixture.TODAY]);
  assert.equal(page.run('state.priorityQueue[0].requestId'),'new-mountain');
  page.tap('continueBtn');
  assert.equal(page.run('currentItem.char'),'山');
}

async function pendingRetestAndTeachingArePreserved(){
  const {page,firestore,flush} = await makePage({request:true});
  page.run("pendingRetests=[{item:state.bank.find(item => item.char === '犬'),fillersSeen:1,round:2,parentRequestId:null}]");
  const pending = page.run('pendingRetests[0]');
  page.run('handleAttemptResult(false)');
  await flush();
  const item = page.run('currentItem');
  const runId = page.run('teachingRunId');
  const banner = page.ids.get('resultBanner').textContent;
  const hint = page.ids.get('pinyinTag').textContent;
  assert.equal(page.run('currentMode'),'teaching');
  assert.equal(page.run('syncCanApplyProgress()'),false);
  assert.equal(page.run("syncCanApplyProgress('remote-update')"),true);
  firestore.anotherDeviceSaved(newerBatch(page,{sameChar:true,reset:true}));
  await page.run('cloudSyncController.sync()');
  assert.equal(page.run('currentItem'),item);
  assert.equal(page.run("currentItem === state.bank.find(item => item.char === '龙')"),true);
  assert.equal(page.run('currentMode'),'teaching');
  assert.equal(page.run('teachingRunId'),runId,'Do not restart a live teaching timer');
  assert.equal(page.ids.get('resultBanner').textContent,banner);
  assert.equal(page.ids.get('pinyinTag').textContent,hint);
  assert.equal(page.run('pendingRetests[0]'),pending);
  assert.equal(page.run('pendingRetests[0].fillersSeen'),1);
  assert.equal(page.run('pendingRetests[0].round'),2);
  assert.equal(page.run('currentParentRequestId'),'old-dragon');
  assert.equal(page.run('promptItem(currentItem).word'),'恐龙');
  assert.equal(page.run("state.bank.find(item => item.char === '龙').word"),'飞龙');
  page.run('currentMode="teaching";stepIndex=3;handleAttemptResult(true)');
  const dragonRetest = page.run("pendingRetests.find(entry => entry.item.char === '龙')");
  assert.equal(dragonRetest.parentRequestId,'old-dragon');
  assert.equal(dragonRetest.prompt.word,'恐龙');
  assert.equal(page.run('pendingRetests.length'),2);
  page.run("pendingRetests.find(entry => entry.item.char === '龙').fillersSeen=2; pendingRetests[0].fillersSeen=0");
  page.tap('continueBtn');
  assert.equal(page.run('currentMode'),'retest');
  assert.equal(page.run('currentItem.char'),'龙');
  assert.equal(page.run('promptItem(currentItem).word'),'恐龙');
  assert.equal(page.run('currentParentRequestId'),'old-dragon');
  page.run('handleAttemptResult(true)');
  const dragon = page.run("state.bank.find(item => item.char === '龙')");
  assert.ok(dragon.masteryPassTimes.find(pass => pass.day === fixture.TODAY).at > dragon.masteryReset.at);
  assert.equal(page.run("masteryDays(state.bank.find(item => item.char === '龙')).length"),1);
  assert.equal(page.run("state.priorityQueue.find(request => request.requestId === 'new-dragon').completedDay"),null,
    'Finishing the captured old retest must not finish the later request for the same character');
  page.tap('continueBtn');
  assert.equal(page.run('currentItem.char'),'龙');
  assert.equal(page.run('currentParentRequestId'),'new-dragon');
  assert.equal(page.run('promptItem(currentItem).word'),'飞龙');
}

async function asynchronousGradingKeepsCanonicalItem(){
  const {page,firestore,inkFor,flush} = await makePage({request:'solid'});
  inkFor(page,'固');
  const points = page.run('JSON.stringify(strokesPoints)');
  const item = page.run('currentItem');
  const remote = newerBatch(page,{sameChar:'固'});
  page.run(`var originalGradingLoader=getCharData; var releaseGrading;
    var gradingGate=new Promise(resolve => {releaseGrading=resolve;});
    getCharData=async char => {await gradingGate;return originalGradingLoader(char);};`);
  page.tap('submitBtn');
  assert.equal(page.ids.get('submitBtn').disabled,true);
  firestore.anotherDeviceSaved(remote);
  await page.run('cloudSyncController.sync()');
  assert.equal(page.run('currentItem'),item);
  assert.equal(page.run("currentItem === state.bank.find(item => item.char === '固')"),true);
  assert.equal(page.run('JSON.stringify(strokesPoints)'),points);
  assert.equal(page.run('currentParentRequestId'),'old-solid');
  assert.equal(page.run('promptItem(currentItem).word'),'牢固');
  assert.equal(page.ids.get('submitBtn').disabled,true);
  page.run('releaseGrading()');
  await flush();
  await fixture.waitFor(() => page.run('passedCount') === 1,'Complete the original asynchronous grading on its canonical learning object');
  assert.deepEqual(Array.from(page.run("state.bank.find(item => item.char === '固').passedDays")),[fixture.TODAY]);
  assert.equal(page.run("state.priorityQueue.find(request => request.requestId === 'new-solid').completedDay"),null);
  const stored = fixture.read(page.storage,fixture.OLD_SAVE);
  assert.deepEqual(stored.bank.find(entry => entry.char === '固').passedDays,[fixture.TODAY]);
}

async function speechEndingRechecksAlreadyMergedTasks(){
  const {page,firestore} = await makePage();
  page.run('activeSpeech={};speechStartTimer=123;');
  firestore.anotherDeviceSaved(newerBatch(page));
  await page.run('cloudSyncController.sync()');
  assert.equal(page.run('state.priorityQueue[0].requestId'),'new-mountain');
  assert.equal(page.run('currentItem.char'),'固','Keep the currently spoken blank question until speech is idle');
  page.run('activeSpeech=null;speechStartTimer=null;syncTick();');
  await fixture.waitFor(() => page.run('currentItem.char') === '山','A later sync boundary preempts after speech ends even when the cloud hash is already equal');
  assert.equal(page.run('passedCount'),0);
}

async function answerDuringAsyncPersistenceKeepsBoth(){
  const {page,firestore,db} = await makePage({database:true});
  const remote = newerBatch(page);
  page.run(`var originalProgressWriter=writeProgress; var releaseIncomingWrite; var pauseIncomingWrite=true;
    writeProgress=function(text,operation,legacy){
      if(operation==='sync' && pauseIncomingWrite){
        pauseIncomingWrite=false;
        return new Promise(resolve => {releaseIncomingWrite=() => resolve(originalProgressWriter(text,operation,legacy));});
      }
      return originalProgressWriter(text,operation,legacy);
    };`);
  firestore.anotherDeviceSaved(remote);
  const incoming = page.run('cloudSyncController.sync()');
  await fixture.waitFor(() => page.run('typeof releaseIncomingWrite') === 'function','Pause the real incoming progress transaction');
  page.run('handleAttemptResult(true)');
  assert.equal(page.run('progressWrites'),1,'The answer queues behind the incoming IndexedDB transaction');
  page.run('releaseIncomingWrite()');
  await incoming;
  await fixture.waitFor(() => page.run('progressWrites') === 0,'Finish the answer queued during incoming persistence');
  assert.equal(page.run('passedCount'),1);
  assert.deepEqual(Array.from(page.run("state.bank.find(item => item.char === '固').passedDays")),[fixture.TODAY]);
  assert.equal(page.run('state.priorityQueue[0].requestId'),'new-mountain');
  const stored = JSON.parse(db.progress.get('active').learning);
  assert.deepEqual(stored.bank.find(item => item.char === '固').passedDays,[fixture.TODAY]);
  assert.equal(stored.priorityQueue[0].requestId,'new-mountain','A stale queued save must not remove the remote task');
}

async function manualReplacementAndHiddenPollingStayProtected(){
  const {page,firestore,inkFor} = await makePage();
  inkFor(page,'固');
  assert.equal(page.run('syncCanApplyProgress()'),false);
  assert.equal(page.run("syncCanApplyProgress('join-password-family')"),false);
  assert.equal(page.run("syncCanApplyProgress('conflict-remote')"),false);
  assert.equal(page.run("syncCanApplyProgress('remote-update')"),true);
  const calls = firestore.calls.length;
  page.tap('settingsBtn');
  page.ids.get('cloudSyncPassword').value = fixture.PASSWORD;
  await fixture.tapSyncButton(page,'cloudSyncJoinBtn');
  assert.equal(firestore.calls.length,calls,'Manual family replacement must not run while ink is protected');
  assert.match(page.ids.get('cloudSyncStatus').textContent,/请先完成正在进行的练习/u);
  page.context.document.hidden=true;
  page.advance(8500);
  assert.equal(firestore.calls.length,calls,'Hidden pages do not poll the family service');
}

async function parentValidationUsesItsOwnCue(){
  const {page} = await makePage();
  assert.equal(page.run('currentPrompt.word'),'牢固');
  page.run("parentValidation={synthetic:true};currentMode='parent-test';currentItem={char:'固',pinyin:'gù',word:'巩固'};");
  assert.equal(page.run('promptItem(currentItem).word'),'巩固','An isolated parent-validation step must not inherit the previous child exercise cue');
  assert.equal(page.run('hintFor(currentItem)'),'巩gù');
  page.run('speakPrompt()');
  assert.equal(page.spoken.at(-1),'巩固');
}

Promise.resolve().then(pollReceivesLatest).then(concurrentAnswerAndNewBatchMerge).then(speechEndingRechecksAlreadyMergedTasks)
  .then(pendingRetestAndTeachingArePreserved).then(asynchronousGradingKeepsCanonicalItem)
  .then(answerDuringAsyncPersistenceKeepsBoth).then(manualReplacementAndHiddenPollingStayProtected).then(parentValidationUsesItsOwnCue)
  .then(() => console.log('Live parent sync: visible polling, automatic merge, active grading/teaching/retests, stable cues and request identities, durable concurrent answers, and manual replacement protection passed.'))
  .catch(error => {console.error(error);process.exitCode=1;});
