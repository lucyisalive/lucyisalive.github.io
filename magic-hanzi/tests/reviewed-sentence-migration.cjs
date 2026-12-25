'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// The page and its modules are assembled only in memory. Synthetic records and
// a deliberately tiny reviewed-table stub keep this independent of family data
// and of the full editorial catalogue being reviewed separately.
const startup = fs.readFileSync(path.join(__dirname, 'offline-startup.cjs'), 'utf8');
const boundary = startup.indexOf('\n(async()=>{');
const loop = "for(let i=0;i<scripts.length;i++)vm.runInContext(scripts[i].source,context,{timeout:10000,filename:'built-inline-'+i+'.js'});";
assert.ok(boundary > 0 && startup.includes(loop));
const prelude = startup.slice(0, boundary).replace(loop, `for(let i=0;i<scripts.length;i++){
  if(i===mainIndex) beforeMain(context);
  vm.runInContext(scripts[i].source,context,{timeout:10000,filename:'built-inline-'+i+'.js'});
}`);
const setup = new Function('require', '__dirname', 'process', 'beforeMain', prelude + '\nreturn {environment,flush};');
const OLD = '爷爷把莲藕切成片放进锅里。';
const NEW = '莲藕长在池塘的泥里，切开后能看到一圈小孔。';
const MANUAL = '我和爸爸采下莲藕，观察它断开时细细的丝。';
const TARGET = {char:'藕',word:'莲藕',pinyin:'ǒu'};
const SAVE = 'hanzi-magic-herbalist-state-v1';
const SHARED_SAVE = 'hanzi-magic-door-state-v1';
const LOCATION = new URL('https://lucyisalive.github.io/magic-hanzi/');
const clone = value => JSON.parse(JSON.stringify(value));
const plain = (page, source) => JSON.parse(page.run(`JSON.stringify(${source})`));
const withoutSentences = record => ({
  bank:record.bank.map(({sentence,...rest}) => rest),
  priorityQueue:record.priorityQueue.map(({sentence,...rest}) => rest),
});

function installReviewedStub(context){
  const original = context.window.HanziSentenceHints;
  const correct = item => {
    if(!item || item.char !== TARGET.char || item.word !== TARGET.word || item.pinyin !== TARGET.pinyin) return null;
    const saved = typeof item.sentence === 'string' ? item.sentence.trim() : '';
    return !saved || saved === OLD ? NEW : null;
  };
  context.window.HanziSentenceHints = {
    ...original, correct,
    get:item => correct(item) || original.get(item),
    applyReviewed(progress){
      let changed = false;
      for(const row of [...(progress?.bank || []),...(progress?.priorityQueue || [])]){
        const sentence = correct(row);
        if(sentence && row.sentence !== sentence){ row.sentence = sentence; changed = true; }
      }
      return changed;
    },
  };
  // No real network or credentials. The events prove that startup persists its
  // reviewed text before the existing controller begins automatic syncing.
  const events = [];
  context.window.reviewedSyncEvents = events;
  context.window.HanziProgressSync = {create:() => ({
    status:() => ({kind:'synced',connected:true,credentialMode:'password'}),
    code:() => '',
    changed(){events.push('changed');},
    start(){events.push('start'); return Promise.resolve();},
    sync(){events.push('sync'); return Promise.resolve();},
    sentenceAccessToken:async () => null,
  })};
}
const {environment,flush} = setup(require,__dirname,{argv:[...process.argv,'--source']},installReviewedStub);

async function seedRecord(){
  const page = environment();
  await flush();
  const record = plain(page, 'state');
  record.bank.push({...TARGET,sentence:OLD,fromParent:true,retired:false,
    box:2,interval:1,lastSeen:'2026-11-02',wrongDay:'2026-11-01',wrongToday:1,
    history:[{day:'2026-11-02',outcome:'first-try'}],passedDays:['2026-11-02'],
    masteryPassTimes:[{day:'2026-11-02',at:1793664000000}]});
  record.priorityQueue = [{...TARGET,sentence:OLD,requestId:'review-fixture-request',
    requestedAt:123456,addedDay:'2026-11-03',completedDay:null},
    {char:'固',word:'牢固',pinyin:'gù',requestId:'unrelated-request',
      requestedAt:123455,addedDay:'2026-11-03',completedDay:null}];
  return record;
}

async function startupSavesAndNotifies(){
  const before = await seedRecord();
  const page = environment({initialSave:before,mode:'offline'});
  await flush();
  const after = plain(page,'state');
  assert.equal(after.bank.find(item=>item.char===TARGET.char).sentence,NEW);
  assert.equal(after.priorityQueue[0].sentence,NEW);
  assert.deepEqual(withoutSentences(after),withoutSentences(before));
  const saved = JSON.parse(page.storage.get(SAVE));
  assert.equal(saved.bank.find(item=>item.char===TARGET.char).sentence,NEW);
  assert.equal(saved.priorityQueue[0].sentence,NEW);
  const reopened = environment({initialStorage:new Map(page.storage),mode:'offline'});
  await flush();
  assert.equal(plain(reopened,'state').priorityQueue[0].sentence,NEW);

  const shared = environment({initialStorage:[[SHARED_SAVE,JSON.stringify(before)]],location:LOCATION});
  await flush();
  assert.equal(JSON.parse(shared.storage.get(SHARED_SAVE)).priorityQueue[0].sentence,NEW);
  assert.deepEqual([...shared.context.window.reviewedSyncEvents],['changed','start']);
}

async function preciseIdentityAndManualProtection(){
  const page = environment();
  await flush();
  for(const replacement of [
    {...TARGET,sentence:MANUAL},
    {...TARGET,sentence:OLD,pinyin:'óu'},
    {...TARGET,sentence:OLD,word:'藕片'},
    {...TARGET,sentence:OLD,char:'莲'},
  ]){
    page.context.reviewCase = {bank:[clone(replacement)],priorityQueue:[clone(replacement)]};
    const before = clone(page.context.reviewCase);
    assert.equal(page.run('applyReviewedSentenceHints(reviewCase)'),false);
    assert.deepEqual(clone(page.context.reviewCase),before);
  }
  page.context.reviewCase = {bank:[{...TARGET}],priorityQueue:[{...TARGET,sentence:''}]};
  assert.equal(page.run('applyReviewedSentenceHints(reviewCase)'),true);
  assert.equal(page.context.reviewCase.bank[0].sentence,NEW);
  assert.equal(page.context.reviewCase.priorityQueue[0].sentence,NEW);
  assert.equal(page.run('applyReviewedSentenceHints(reviewCase)'),false,'Repair is idempotent');
}

async function currentPromptAndSaveBarriers(){
  const record = await seedRecord();
  const page = environment({initialSave:record});
  await flush();
  page.context.oldSentence = OLD;
  page.context.manualSentence = MANUAL;
  page.run("currentItem=state.bank.find(item=>item.char==='藕'); currentPrompt={char:'藕',word:'莲藕',pinyin:'ǒu',sentence:oldSentence}; currentMode='teaching'; strokesPoints=[[[1,2],[3,4]]];");
  const before = plain(page,'({char:currentItem.char,prompt:currentPrompt,mode:currentMode,ink:strokesPoints,passes:passedCount})');
  assert.equal(page.run('sentenceFor(currentItem)'),NEW,'An in-flight old prompt reads the reviewed sentence');
  assert.deepEqual(plain(page,'({char:currentItem.char,prompt:currentPrompt,mode:currentMode,ink:strokesPoints,passes:passedCount})'),before);
  page.run('currentPrompt.sentence=manualSentence');
  assert.equal(page.run('sentenceFor(currentItem)'),MANUAL);
  for(const barrier of ['syncApplying','parentValidation']){
    page.run(`state.bank.find(item=>item.char==='藕').sentence=oldSentence; ${barrier}=true;`);
    const raw = page.storage.get(SAVE);
    assert.equal(page.run('saveState()'),false);
    assert.equal(page.run("state.bank.find(item=>item.char==='藕').sentence"),OLD,'Blocked save does not mutate live learning');
    assert.equal(page.storage.get(SAVE),raw);
    page.run(`${barrier}=${barrier==='parentValidation'?'null':'false'}`);
    await page.run('saveState()');
    assert.equal(page.run("state.bank.find(item=>item.char==='藕').sentence"),NEW);
  }
}

async function oldCloudCopyCannotResurrect(){
  const before = await seedRecord();
  const page = environment({initialStorage:[[SHARED_SAVE,JSON.stringify(before)]],location:LOCATION});
  await flush();
  // Use a known local glyph for the active question, while the unrelated reviewed
  // word remains in its original queue position with its existing learning dates.
  page.run("presentDoor(state.bank.find(item=>item.char==='固'),'free',1)");
  await flush();
  const stable = plain(page,'state');
  for(const reason of ['remote-update','conflict-merge']){
    page.context.oldCloud = clone(before);
    await page.run(`applySyncedProgress(oldCloud,${JSON.stringify(reason)})`);
    await flush();
    const after = plain(page,'state');
    assert.equal(after.bank.find(item=>item.char==='藕').sentence,NEW);
    assert.equal(after.priorityQueue[0].sentence,NEW);
    assert.deepEqual(withoutSentences(after),withoutSentences(stable));
    assert.equal(JSON.parse(page.storage.get(SHARED_SAVE)).priorityQueue[0].sentence,NEW);
  }
  // Simulate a write racing with old text arriving in the live object. Both the
  // pre-write merge and the post-write latest merge must retain the correction.
  page.run(`var reviewedOriginalWrite=writeProgress; var reviewedReleaseWrite;
    writeProgress=(...args)=>new Promise(resolve=>{reviewedReleaseWrite=()=>resolve(reviewedOriginalWrite(...args));});`);
  const pending = page.run("persistLiveLearning(oldCloud,'remote-update')");
  page.context.oldSentence = OLD;
  page.run("state.bank.find(item=>item.char==='藕').sentence=oldSentence; state.priorityQueue[0].sentence=oldSentence;");
  page.run('reviewedReleaseWrite()');
  await pending;
  await flush();
  page.run('writeProgress=reviewedOriginalWrite');
  const final = plain(page,'state');
  assert.equal(final.bank.find(item=>item.char==='藕').sentence,NEW);
  assert.equal(final.priorityQueue[0].sentence,NEW);
  assert.deepEqual(withoutSentences(final),withoutSentences(stable));
}

async function failedOrStaleSaveDoesNotClaimSuccess(){
  const before = await seedRecord();
  const originalRaw = JSON.stringify(before);
  const failing = setup(require,__dirname,{argv:[...process.argv,'--source']},context=>{
    installReviewedStub(context);
    const write = context.localStorage.setItem;
    context.localStorage.setItem = (key,value)=>{
      if(key===SHARED_SAVE) throw new Error('Synthetic storage refusal');
      return write(key,value);
    };
  }).environment;
  const failed = failing({initialStorage:[[SHARED_SAVE,originalRaw]],location:LOCATION});
  await flush();
  assert.equal(failed.storage.get(SHARED_SAVE),originalRaw,'Failed persistence keeps the original durable record');
  assert.equal(failed.run("state.bank.find(item=>item.char==='藕').sentence"),NEW,'Current page retains the reviewed hint');
  assert.ok(failed.run('progressSaveNotice'));
  assert.deepEqual([...failed.context.window.reviewedSyncEvents],[],'No cloud notification/start claims a failed save succeeded');

  const stale = environment({initialStorage:[[SHARED_SAVE,originalRaw]],location:LOCATION});
  await flush();
  stale.context.oldSentence = OLD;
  stale.run("state.bank.find(item=>item.char==='藕').sentence=oldSentence;");
  const newer = plain(stale,'state');
  newer.priorityQueue[0] = {...newer.priorityQueue[0],requestId:'newer-other-tab',requestedAt:123460,sentence:MANUAL};
  const newerRaw = JSON.stringify(newer);
  stale.storage.set(SHARED_SAVE,newerRaw);
  const notifications = stale.context.window.reviewedSyncEvents.length;
  assert.equal(await stale.run('saveState()'),false);
  assert.equal(stale.storage.get(SHARED_SAVE),newerRaw,'A reviewed hint cannot overwrite another tab\'s newer request');
  assert.equal(stale.context.window.reviewedSyncEvents.length,notifications);
}

Promise.resolve().then(startupSavesAndNotifies).then(preciseIdentityAndManualProtection)
  .then(currentPromptAndSaveBarriers).then(oldCloudCopyCannotResurrect)
  .then(failedOrStaleSaveDoesNotClaimSuccess).then(()=>{
    console.log('Reviewed sentence migration: automatic durable repair, cloud notification, exact cue/manual protection, stale merge and prompt guards passed.');
  }).catch(error=>{console.error(error);process.exitCode=1;});
