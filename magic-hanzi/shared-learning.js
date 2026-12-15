(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.HanziSharedLearning = factory();
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  const SCHEDULE_FIELDS = ['lastSeen', 'box', 'interval'];
  const RETRY_FIELDS = ['wrongDay', 'wrongToday', 'stuck', 'stuckDay'];
  const PARENT_FIELDS = ['fromParent', 'pinyin', 'word', 'sentence', 'retired'];
  const BANK_FIELDS = ['char', ...SCHEDULE_FIELDS, ...RETRY_FIELDS, ...PARENT_FIELDS,
    'structure', 'strokeCount', 'curriculumId', 'unit', 'lesson'];
  const REQUEST_FIELDS = ['char', 'pinyin', 'word', 'sentence', 'requestId', 'addedDay', 'completedDay',
    'requestedAt', 'relearn', 'cancelledDay', 'cancelledAt'];
  const SESSION_FIELDS = ['version', 'day', 'roundId', 'passedCount', 'completed', 'sceneAwarded', 'roundGoal'];

  function pick(record, fields) {
    return Object.fromEntries(fields.filter(field => Object.hasOwn(record, field))
      .map(field => [field, record[field]]));
  }

  function masteryMark(value) {
    if (!value || typeof value.day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value.day) ||
        !Number.isSafeInteger(value.at) || value.at < 0) return null;
    const date = new Date(value.day + 'T00:00:00.000Z');
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value.day) return null;
    return { day: value.day, at: value.at };
  }

  function mergeMastery(oldItem, newItem) {
    const result = {};
    // A parent's report starts another learning cycle without manufacturing a
    // game-graded mistake. Each kind of evidence advances independently.
    for (const field of ['masteryReset', 'relearnStart']) {
      const oldMark = masteryMark(oldItem?.[field]);
      const newMark = masteryMark(newItem?.[field]);
      const mark = !oldMark || (newMark &&
        (newMark.day > oldMark.day || (newMark.day === oldMark.day && newMark.at > oldMark.at)))
        ? newMark : oldMark;
      if (mark) result[field] = mark;
    }

    const oldPasses = oldItem?.masteryPassTimes;
    const newPasses = newItem?.masteryPassTimes;
    if (Array.isArray(oldPasses) || Array.isArray(newPasses)) {
      const byDay = new Map();
      for (const value of [...(Array.isArray(oldPasses) ? oldPasses : []), ...(Array.isArray(newPasses) ? newPasses : [])]) {
        const mark = masteryMark(value);
        if (mark && (!byDay.has(mark.day) || mark.at > byDay.get(mark.day).at)) byDay.set(mark.day, mark);
      }
      result.masteryPassTimes = [...byDay.values()].sort((left, right) => left.day.localeCompare(right.day));
    }
    return result;
  }

  function projectBankItem(item) {
    return {
      ...pick(item, BANK_FIELDS),
      history: (item.history || []).map(entry => pick(entry, ['day', 'outcome'])),
      passedDays: [...(item.passedDays || [])],
      ...mergeMastery(item),
    };
  }

  function projectRequest(request) {
    const projected = pick(request, REQUEST_FIELDS);
    const start = masteryMark(request.relearnStart);
    if (start) projected.relearnStart = start;
    if (Array.isArray(request.alts)) projected.alts = [...request.alts];
    return projected;
  }

  function requestTime(request) {
    if (Number.isSafeInteger(request?.requestedAt) && request.requestedAt >= 0) return request.requestedAt;
    // Pre-upgrade IDs use Date.now().toString(36) + '-' + randomness.
    // Require a plausible millisecond epoch, so old human-readable IDs such
    // as 'legacy-...' or 'old-moon' do not become invented request times.
    const encoded = /^([0-9a-z]+)-/i.exec(request?.requestId || '');
    const at = encoded ? Number.parseInt(encoded[1], 36) : 0;
    return Number.isSafeInteger(at) && at >= 946684800000 ? at : 0;
  }

  function compareRequests(left, right) {
    const dateOrder = (left?.addedDay || '').localeCompare(right?.addedDay || '');
    if (dateOrder) return dateOrder;
    const timeOrder = requestTime(left) - requestTime(right);
    if (timeOrder) return timeOrder;
    // Resolve a real same-millisecond collision consistently across devices.
    // Undated legacy requests retain their existing stable queue order.
    return requestTime(left) ? (left?.requestId || '').localeCompare(right?.requestId || '') : 0;
  }

  function learningRecord(state, legacy) {
    const record = {
      bank: state.bank.map(projectBankItem),
      bankVersion: state.bankVersion,
      priorityQueue: (state.priorityQueue || []).map(projectRequest),
      dailyCount: state.dailyCount,
      scenesUnlocked: legacy?.scenesUnlocked ?? 0,
    };
    if (legacy?.sessionProgress) record.sessionProgress = pick(legacy.sessionProgress, SESSION_FIELDS);
    return record;
  }

  function storyRecord(state) {
    const record = { herbalistStage: state.herbalistStage, scenesUnlocked: state.scenesUnlocked ?? 0 };
    if (state.sessionProgress) record.sessionProgress = pick(state.sessionProgress, SESSION_FIELDS);
    return record;
  }

  function assemble(learning, story) {
    return { ...learningRecord(learning), ...storyRecord(story || {}) };
  }

  function mergeHistory(oldHistory, newHistory) {
    // Identical day/outcome pairs have no event ID. Keep the greater count of
    // each pair to carry evidence without replaying entries present in both saves.
    const remaining = new Map();
    const keyFor = ({ day, outcome }) => JSON.stringify({ day, outcome });
    for (const entry of oldHistory) {
      const key = keyFor(entry);
      remaining.set(key, (remaining.get(key) || 0) + 1);
    }
    const additional = newHistory.filter(entry => {
      const key = keyFor(entry);
      const count = remaining.get(key) || 0;
      if (!count) return true;
      remaining.set(key, count - 1);
      return false;
    });
    return [...oldHistory, ...additional].sort((a, b) => a.day.localeCompare(b.day));
  }

  function retryDate(item) {
    const wrongDay = item.wrongDay || '';
    const stuckDay = item.stuckDay || '';
    return stuckDay > wrongDay ? stuckDay : wrongDay;
  }

  function sameSentenceTarget(left, right) {
    return !!left && !!right && typeof left.word === 'string' && !!left.word &&
      typeof left.pinyin === 'string' && !!left.pinyin && left.char === right.char &&
      left.word === right.word && left.pinyin === right.pinyin;
  }

  function hasSentence(item) {
    return typeof item?.sentence === 'string' && !!item.sentence.trim();
  }

  function mergeBankItem(oldItem, newItem, oldRequest, newRequest) {
    const schedule = (newItem.lastSeen || '') > (oldItem.lastSeen || '') ? newItem : oldItem;
    const retries = retryDate(newItem) > retryDate(oldItem) ? newItem : oldItem;
    const newerRequest = compareRequests(newRequest, oldRequest) > 0;
    const parent = newItem.fromParent && (!oldItem.fromParent || newerRequest) ? newItem : oldItem;
    const other = parent === oldItem ? newItem : oldItem;
    const parentFields = pick(parent, PARENT_FIELDS);
    const sameRequest = (!oldRequest && !newRequest) ||
      (oldRequest?.requestId && oldRequest.requestId === newRequest?.requestId &&
        sameSentenceTarget(oldRequest, newRequest) && sameSentenceTarget(parent, oldRequest));
    const parentRequest = parent === oldItem ? oldRequest : newRequest;
    const otherRequest = parent === oldItem ? newRequest : oldRequest;
    const sentenceSource = hasSentence(parentRequest) ? parentRequest : hasSentence(other) ? other : otherRequest;
    // A generated hint may arrive after the original scheduling save. Enrich
    // that exact request without changing its word, reading, or learning record.
    if (!hasSentence(parent) && hasSentence(sentenceSource) && sameSentenceTarget(oldItem, newItem) && sameRequest) {
      parentFields.sentence = sentenceSource.sentence;
    }
    return {
      ...pick({ ...newItem, ...oldItem }, ['char', 'structure', 'strokeCount', 'curriculumId', 'unit', 'lesson']),
      ...pick(schedule, SCHEDULE_FIELDS),
      ...pick(retries, RETRY_FIELDS),
      ...parentFields,
      history: mergeHistory(oldItem.history || [], newItem.history || []),
      passedDays: [...new Set([...(oldItem.passedDays || []), ...(newItem.passedDays || [])])].sort(),
      ...mergeMastery(oldItem, newItem),
    };
  }

  function mergeRequests(oldQueue, newQueue) {
    const byChar = new Map();
    // Keep batch order for different characters. A newer request for the same
    // character wins even when an older device supplies the first queue.
    const ordered = [...oldQueue, ...newQueue].sort((a, b) =>
      (b.addedDay || '').localeCompare(a.addedDay || '') || requestTime(b) - requestTime(a));
    for (const request of ordered) {
      const selected = byChar.get(request.char);
      if (!selected) byChar.set(request.char, request);
      else if (request.requestId && request.requestId === selected.requestId) {
        let combined = selected;
        if ((request.completedDay || '') > (selected.completedDay || '')) {
          combined = { ...combined, completedDay: request.completedDay };
        }
        // Completion and cancellation are monotone evidence for this exact
        // request. Missing fields from an older client cannot reopen it.
        const cancellationOrder = (request.cancelledDay || '').localeCompare(selected.cancelledDay || '') ||
          (request.cancelledAt || 0) - (selected.cancelledAt || 0);
        if (cancellationOrder > 0) {
          combined = { ...combined, ...pick(request, ['cancelledDay', 'cancelledAt']) };
        }
        if (Number.isSafeInteger(request.requestedAt) &&
            (!Number.isSafeInteger(selected.requestedAt) || request.requestedAt > selected.requestedAt)) {
          combined = { ...combined, requestedAt: request.requestedAt };
        }
        if (request.relearn === true && selected.relearn !== true) combined = { ...combined, relearn: true };
        const start = mergeMastery({relearnStart:selected.relearnStart}, {relearnStart:request.relearnStart}).relearnStart;
        if (start) combined = { ...combined, relearnStart: start };
        if (!hasSentence(selected) && hasSentence(request) && sameSentenceTarget(selected, request)) {
          combined = { ...combined, sentence: request.sentence };
        }
        if (combined !== selected) byChar.set(request.char, combined);
      } else if (compareRequests(request, selected) > 0) {
        byChar.set(request.char, request);
      }
    }
    return [...byChar.values()];
  }

  function mergeLearning(oldState, independentNewState) {
    const oldQueue = oldState.priorityQueue || [];
    const newQueue = independentNewState.priorityQueue || [];
    const withBankSentences = (queue, sourceBank) => {
      const source = new Map(sourceBank.map(item => [item.char, item]));
      return queue.map(request => {
        const item = source.get(request.char);
        return !hasSentence(request) && hasSentence(item) && sameSentenceTarget(request, item)
          ? { ...request, sentence: item.sentence } : request;
      });
    };
    const oldRequests = new Map(oldQueue.map(request => [request.char, request]));
    const newRequests = new Map(newQueue.map(request => [request.char, request]));
    const remaining = new Map(independentNewState.bank.map(item => [item.char, item]));
    const bank = oldState.bank.map(item => {
      const other = remaining.get(item.char);
      if (!other) return item;
      remaining.delete(item.char);
      return mergeBankItem(item, other, oldRequests.get(item.char), newRequests.get(item.char));
    });
    bank.push(...remaining.values());
    return learningRecord({ ...oldState, bank,
      priorityQueue: mergeRequests(withBankSentences(oldQueue, oldState.bank),
        withBankSentences(newQueue, independentNewState.bank)) }, oldState);
  }

  function validRevision(value) {
    return typeof value === 'string' ? value.length > 0 && value.length <= 128
      : Number.isSafeInteger(value) && value > 0;
  }

  function checkedProgress(value) {
    if (!value || value.version !== 1 || !validRevision(value.revision)) {
      throw new Error('浏览器存档的版本或修订号无效。');
    }
    const {version, revision, learning, story, primaryLearning, primaryStory, restoreBackup} = value;
    if (typeof learning !== 'string' || typeof story !== 'string' ||
        (primaryLearning !== null && typeof primaryLearning !== 'string') ||
        (primaryStory !== null && typeof primaryStory !== 'string') ||
        (restoreBackup !== undefined && typeof restoreBackup !== 'string')) {
      throw new Error('浏览器存档的内容无效。');
    }
    const progress = {version, revision, learning, story, primaryLearning, primaryStory};
    if (restoreBackup !== undefined) progress.restoreBackup = restoreBackup;
    return progress;
  }

  function createProgressStore(indexedDB, later = globalThis.setTimeout, cancelTimer = globalThis.clearTimeout) {
    const databaseName = 'hanzi-magic-herbalist-shared-progress-v1';
    const storeName = 'progress';
    const recordKey = 'active';

    function transact(mode, operation) {
      return new Promise((resolve, reject) => {
        if (!indexedDB || typeof indexedDB.open !== 'function') {
          reject(new Error('浏览器数据库暂不可用。'));
          return;
        }
        let db, transaction, value, timer, settled = false;
        function finish(error) {
          if (settled) return;
          settled = true;
          cancelTimer(timer);
          if (db) db.close();
          if (error) reject(error);
          else resolve(value);
        }
        function fail(error) {
          if (transaction) {
            try { transaction.abort(); } catch (_) { /* The transaction may already be closed. */ }
          }
          finish(error);
        }
        timer = later(() => fail(new Error('浏览器数据库操作超时。')), 6000);
        let open;
        try { open = indexedDB.open(databaseName, 1); }
        catch (error) { finish(error); return; }
        open.onerror = () => finish(open.error || new Error('无法打开浏览器数据库。'));
        open.onblocked = () => finish(new Error('浏览器数据库正在被另一页占用。'));
        open.onupgradeneeded = () => {
          try {
            if (settled) open.transaction.abort();
            else open.result.createObjectStore(storeName);
          } catch (error) {
            try { open.transaction.abort(); } catch (_) { /* Preserve the creation error. */ }
            finish(error);
          }
        };
        open.onsuccess = () => {
          db = open.result;
          if (settled) { db.close(); return; }
          db.onversionchange = () => db.close();
          try {
            transaction = db.transaction(storeName, mode);
            transaction.onabort = () => finish(transaction.error || new Error('浏览器数据库保存中断。'));
            transaction.oncomplete = () => finish();
            operation(transaction.objectStore(storeName), result => { value = result; }, fail);
          } catch (error) { fail(error); }
        };
      });
    }

    function read() {
      return transact('readonly', (store, result, fail) => {
        const request = store.get(recordKey);
        request.onsuccess = () => {
          try {
            result(request.result === undefined ? null : checkedProgress(request.result));
          } catch (error) { fail(error); }
        };
      });
    }

    async function save(expectedRevision, record) {
      const next = checkedProgress(record);
      if ((expectedRevision !== null && !validRevision(expectedRevision)) || expectedRevision === next.revision ||
          (typeof next.revision === 'number' && next.revision !== (expectedRevision ?? 0) + 1)) {
        throw new Error('浏览器存档的下一修订号无效。');
      }
      return transact('readwrite', (store, result, fail) => {
        const request = store.get(recordKey);
        request.onsuccess = () => {
          try {
            const previous = request.result === undefined ? null : checkedProgress(request.result);
            if ((previous?.revision ?? null) !== expectedRevision) { result(false); return; }
            if (next.restoreBackup === undefined && previous?.restoreBackup !== undefined) {
              next.restoreBackup = previous.restoreBackup;
            }
            store.put(next, recordKey);
            result(true);
          } catch (error) { fail(error); }
        };
      });
    }
    return { read, save };
  }

  return { mergeLearning, mergeMastery, mergeRequests, learningRecord, storyRecord, assemble, createProgressStore };
});
