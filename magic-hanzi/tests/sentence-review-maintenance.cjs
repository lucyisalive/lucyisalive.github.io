'use strict';

// In-memory SQLite and synthetic owner/credential records only. This maintenance
// path must never decrypt credentials, call a model, or change consumption caps.
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const { webcrypto, createHash } = require('node:crypto');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const vm = require('node:vm');
if (!globalThis.crypto) globalThis.crypto = webcrypto;

const SITE = 'https://sentence-test.example';
const ROUTE = '/admin/review-sentences';
const OWNER = 'synthetic-pinned-owner';
const EMAIL = 'synthetic-owner@example.test';
const FAMILY_HASH = 'a'.repeat(64);
const WRAPPING = 'synthetic-native-secret-not-used';
const OLD = '爷爷把莲藕切成片放进锅里。';
const NEW = '莲藕长在池塘的泥里，切开后能看到一圈小孔。';
const MANUAL = '我和爸爸采下莲藕，观察它断开时细细的丝。';
const ITEM = { char: '藕', word: '莲藕', pinyin: 'ǒu' };
const hash = value => createHash('sha256').update(value).digest('hex');
const cacheKey = (item, version = 1) => `hanzi-sentences-v${version}:${hash(JSON.stringify([item.char, item.word, item.pinyin]))}`;
const identity = (uid = OWNER, email = EMAIL) => ({ 'oai-authenticated-user-id': uid, 'oai-authenticated-user-email': email });

function request({ method = 'GET', origin, uid, email, body, headers = {} } = {}) {
  const all = { ...headers };
  if (uid !== undefined) Object.assign(all, identity(uid, email === undefined ? EMAIL : email));
  if (origin === undefined && method === 'POST') origin = SITE;
  if (origin !== undefined && origin !== null) all.Origin = origin;
  let payload;
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    if (!Object.keys(all).some(key => key.toLowerCase() === 'content-type')) all['Content-Type'] = 'application/json';
    payload = typeof body === 'string' ? body : JSON.stringify(body === undefined ? {} : body);
  }
  return new Request(SITE + ROUTE, { method, headers: all, body: payload });
}

function binding(database, trace) {
  function statement(sql, values = []) {
    return {
      bind(...parameters) { return statement(sql, parameters); },
      async first(column) {
        trace.push({ sql, operation: 'first' });
        const row = database.prepare(sql).get(...values) || null;
        return column ? row?.[column] ?? null : row;
      },
      async all() {
        trace.push({ sql, operation: 'all' });
        return { success: true, results: database.prepare(sql).all(...values) };
      },
      async run() { return this.execute(); },
      execute() {
        trace.push({ sql, operation: 'run' });
        const result = database.prepare(sql).run(...values);
        return { success: true, meta: { changes: Number(result.changes) } };
      },
    };
  }
  return {
    prepare: sql => statement(sql),
    async batch(statements) {
      database.exec('BEGIN IMMEDIATE');
      try {
        const results = statements.map(prepared => prepared.execute());
        database.exec('COMMIT');
        return results;
      } catch (error) {
        database.exec('ROLLBACK');
        throw error;
      }
    },
  };
}

function protectedSnapshot(database) {
  return JSON.stringify({
    schema: database.prepare("SELECT name, sql FROM sqlite_schema WHERE type IN ('table','index') ORDER BY name").all(),
    limits: database.prepare('SELECT * FROM hanzi_sentence_limits ORDER BY limit_key').all(),
    credentials: database.prepare('SELECT * FROM hanzi_sentence_credentials ORDER BY id').all(),
    pairing: database.prepare('SELECT * FROM hanzi_sentence_pairing ORDER BY id').all(),
  });
}
function cacheSnapshot(database) {
  return JSON.stringify(database.prepare('SELECT * FROM hanzi_sentence_cache ORDER BY cache_key').all());
}
async function errorCode(response, expectedStatus, code) {
  assert.equal(response.status, expectedStatus);
  assert.deepEqual(await response.json(), { error: { code } });
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), null);
}

(async () => {
  const { createSentenceWorker, SENTENCE_WORKER_SCHEMA } = await import(pathToFileURL(path.join(__dirname, '../server/sentence-worker.mjs')));
  function setup({ pinned = true } = {}) {
    const database = new DatabaseSync(':memory:'), trace = [], network = [];
    for (const sql of SENTENCE_WORKER_SCHEMA) database.exec(sql);
    database.prepare('INSERT INTO hanzi_sentence_pairing(id,owner_uid,family_hash) VALUES(1,?,?)').run(pinned ? OWNER : null, FAMILY_HASH);
    database.prepare('INSERT INTO hanzi_sentence_credentials(id,version,iv,ciphertext) VALUES(1,1,?,?)').run('A'.repeat(16), 'B'.repeat(32));
    database.prepare('INSERT INTO hanzi_sentence_limits(limit_key,units,expires_at) VALUES(?,?,?)').run(`hanzi-sentences-v1:generation:${'c'.repeat(64)}:0`, 120, 86400000);
    database.prepare('INSERT INTO hanzi_sentence_limits(limit_key,units,expires_at) VALUES(?,?,?)').run(`hanzi-sentences-v1:requests:${'c'.repeat(64)}:0`, 20, 60000);
    const expiry = Date.now() + 30 * 86400000;
    const put = (item, sentence, version = 1) => database.prepare('INSERT INTO hanzi_sentence_cache(cache_key,value,expires_at) VALUES(?,?,?)')
      .run(cacheKey(item, version), JSON.stringify({ ...item, sentence }), expiry);
    put(ITEM, OLD);
    put(ITEM, MANUAL, 2);
    put({ ...ITEM, pinyin: 'ōu' }, OLD);
    put({ char: '珊', word: '珊瑚', pinyin: 'shān' }, '小鱼躲进鲜红的珊瑚，避开了大鱼。');
    const DB = binding(database, trace);
    const env = { DB, HANZI_OWNER_EMAIL: EMAIL, HANZI_KEY_WRAPPING_SECRET: WRAPPING };
    const app = createSentenceWorker({ cryptoImpl: webcrypto, fetchImpl: async () => { network.push('unexpected'); throw Error('No live requests permitted'); } });
    return { database, trace, network, env, app, expiry };
  }
  let checks = 0;
  async function check(name, run) { await run(); checks++; console.log(`ok ${checks} - ${name}`); }

  await check('anonymous GET redirects to the fixed sign-in return path without touching D1', async () => {
    const fixture = setup();
    const before = protectedSnapshot(fixture.database);
    const result = await fixture.app.fetch(request(), fixture.env);
    assert.equal(result.status, 302);
    assert.equal(result.headers.get('Location'), '/signin-with-chatgpt?return_to=%2Fadmin%2Freview-sentences');
    assert.equal(result.headers.get('Cache-Control'), 'no-store');
    assert.equal(fixture.trace.length, 0);
    assert.equal(protectedSnapshot(fixture.database), before);
    fixture.database.close();
  });

  await check('only the existing pinned owner receives the fixed maintenance page and nonce CSP', async () => {
    const fixture = setup();
    const before = protectedSnapshot(fixture.database), cached = cacheSnapshot(fixture.database);
    await errorCode(await fixture.app.fetch(request({ uid: 'another-user' }), fixture.env), 403, 'owner_forbidden');
    const result = await fixture.app.fetch(request({ uid: OWNER }), fixture.env);
    assert.equal(result.status, 200);
    assert.equal(result.headers.get('X-Frame-Options'), 'DENY');
    assert.match(result.headers.get('Content-Type'), /^text\/html/);
    const html = await result.text();
    assert.match(html, /更新已审核例句/);
    const nonce = /<script nonce="([a-f0-9]{32})">/.exec(html)?.[1];
    assert(nonce);
    const csp = result.headers.get('Content-Security-Policy');
    assert(csp.includes(`script-src 'nonce-${nonce}'`));
    assert(csp.includes(`style-src 'nonce-${nonce}'`));
    assert(csp.includes("connect-src 'self'"));
    assert(csp.includes("frame-ancestors 'none'"));
    for (const secret of [OWNER, EMAIL, FAMILY_HASH, WRAPPING, 'B'.repeat(32)]) assert(!html.includes(secret));
    assert.equal(cacheSnapshot(fixture.database), cached, 'GET cannot perform maintenance');
    assert.equal(protectedSnapshot(fixture.database), before);
    assert(!fixture.trace.some(entry => /(?:INSERT|UPDATE|DELETE|CREATE|DROP|ALTER)\s/i.test(entry.sql)));
    assert.equal(fixture.network.length, 0);
    fixture.database.close();
  });

  await check('maintenance cannot pin a new owner even when the first-owner email matches', async () => {
    const fixture = setup({ pinned: false });
    const before = protectedSnapshot(fixture.database), cached = cacheSnapshot(fixture.database);
    for (const method of ['GET', 'POST']) await errorCode(await fixture.app.fetch(request({ uid: OWNER, method }), fixture.env), 403, 'owner_forbidden');
    assert.equal(protectedSnapshot(fixture.database), before);
    assert.equal(cacheSnapshot(fixture.database), cached);
    fixture.database.close();
  });

  await check('POST rejects anonymous, different-owner and cross-origin callers without changing data', async () => {
    const fixture = setup();
    const before = protectedSnapshot(fixture.database), cached = cacheSnapshot(fixture.database);
    await errorCode(await fixture.app.fetch(request({ method: 'POST' }), fixture.env), 401, 'identity_required');
    await errorCode(await fixture.app.fetch(request({ method: 'POST', uid: 'another-owner' }), fixture.env), 403, 'owner_forbidden');
    for (const origin of [null, 'https://lucyisalive.github.io', SITE + '.evil']) {
      await errorCode(await fixture.app.fetch(request({ method: 'POST', uid: OWNER, origin }), fixture.env), 403, 'origin_forbidden');
    }
    assert.equal(protectedSnapshot(fixture.database), before);
    assert.equal(cacheSnapshot(fixture.database), cached);
    assert.equal(fixture.network.length, 0);
    fixture.database.close();
  });

  await check('only GET and bounded exact-empty JSON POST are accepted', async () => {
    const fixture = setup();
    const before = protectedSnapshot(fixture.database), cached = cacheSnapshot(fixture.database);
    for (const method of ['PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']) {
      await errorCode(await fixture.app.fetch(request({ method, uid: OWNER }), fixture.env), 405, 'method_not_allowed');
    }
    for (const body of [null, [], '"text"', '{"word":"莲藕"}', '{"sql":"DROP TABLE x"}', '{"__proto__":{}}', '{"sentence":"自定义句子"}']) {
      await errorCode(await fixture.app.fetch(request({ method: 'POST', uid: OWNER, body }), fixture.env), 400, 'invalid_review_request');
    }
    await errorCode(await fixture.app.fetch(request({ method: 'POST', uid: OWNER, body: '{broken' }), fixture.env), 400, 'invalid_json');
    await errorCode(await fixture.app.fetch(request({ method: 'POST', uid: OWNER, body: '{}' + ' '.repeat(65) }), fixture.env), 413, 'request_too_large');
    await errorCode(await fixture.app.fetch(request({ method: 'POST', uid: OWNER, headers: { 'Content-Length': '65' } }), fixture.env), 413, 'request_too_large');
    await errorCode(await fixture.app.fetch(request({ method: 'POST', uid: OWNER, headers: { 'Content-Type': 'text/plain' } }), fixture.env), 415, 'unsupported_media_type');
    assert.equal(protectedSnapshot(fixture.database), before);
    assert.equal(cacheSnapshot(fixture.database), cached);
    assert.equal(fixture.network.length, 0);
    fixture.database.close();
  });

  await check('fixed reviewed maintenance updates only matching old sentences and is idempotent', async () => {
    const fixture = setup();
    const before = protectedSnapshot(fixture.database);
    const response = await fixture.app.fetch(request({ method: 'POST', uid: OWNER }), fixture.env);
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.deepEqual(Object.keys(result).sort(), ['reviewedEntries', 'updatedRows']);
    assert(Number.isSafeInteger(result.reviewedEntries) && result.reviewedEntries > 0);
    assert.equal(result.updatedRows, 1);
    const repaired = fixture.database.prepare('SELECT value,expires_at FROM hanzi_sentence_cache WHERE cache_key=?').get(cacheKey(ITEM));
    assert.deepEqual(JSON.parse(repaired.value), { ...ITEM, sentence: NEW });
    assert.equal(repaired.expires_at, fixture.expiry);
    const custom = fixture.database.prepare('SELECT value FROM hanzi_sentence_cache WHERE cache_key=?').get(cacheKey(ITEM, 2));
    assert.equal(JSON.parse(custom.value).sentence, MANUAL);
    const differentReading = fixture.database.prepare('SELECT value FROM hanzi_sentence_cache WHERE cache_key=?').get(cacheKey({ ...ITEM, pinyin: 'ōu' }));
    assert.equal(JSON.parse(differentReading.value).sentence, OLD);
    assert.equal(protectedSnapshot(fixture.database), before, 'limits, credential envelope, owner/family and schema are byte-for-byte unchanged');
    assert(!fixture.trace.some(entry => /SELECT\b.*hanzi_sentence_credentials/i.test(entry.sql)), 'no credential decryption/read');
    assert.equal(fixture.network.length, 0);
    const after = cacheSnapshot(fixture.database);
    const repeated = await fixture.app.fetch(request({ method: 'POST', uid: OWNER }), fixture.env);
    assert.equal(repeated.status, 200);
    assert.deepEqual(await repeated.json(), { reviewedEntries: result.reviewedEntries, updatedRows: 0 });
    assert.equal(cacheSnapshot(fixture.database), after);
    assert.equal(protectedSnapshot(fixture.database), before);
    fixture.database.close();
  });

  await check('the page button posts a same-origin fixed empty object and shows updated count', async () => {
    const fixture = setup();
    const page = await fixture.app.fetch(request({ uid: OWNER }), fixture.env);
    const html = await page.text();
    const source = /<script nonce="[a-f0-9]{32}">([\s\S]*?)<\/script>/.exec(html)?.[1];
    assert(source);
    let handler;
    const button = { disabled: false, addEventListener(name, callback) { assert.equal(name, 'click'); handler = callback; } };
    const status = { textContent: '' }, calls = [];
    vm.runInNewContext(source, {
      document: { getElementById: id => id === 'update' ? button : status },
      fetch: async (url, options) => { calls.push({ url, options }); return new Response(JSON.stringify({ reviewedEntries: 1, updatedRows: 7 })); },
    });
    assert.equal(typeof handler, 'function');
    await handler();
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, ROUTE);
    assert.equal(calls[0].options.method, 'POST');
    assert.equal(calls[0].options.credentials, 'same-origin');
    assert.equal(calls[0].options.cache, 'no-store');
    assert.deepEqual(JSON.parse(calls[0].options.body), {});
    assert.equal(status.textContent, '已更新 7 条旧例句。');
    assert.equal(button.disabled, false);
    fixture.database.close();
  });

  await check('storage failures are sanitized and cannot touch credentials or allowances', async () => {
    const fixture = setup();
    const before = protectedSnapshot(fixture.database), cached = cacheSnapshot(fixture.database);
    const broken = { ...fixture.env, DB: { prepare() { throw Error('private diagnostic must not escape'); } } };
    await errorCode(await fixture.app.fetch(request({ method: 'POST', uid: OWNER }), broken), 503, 'storage_unavailable');
    await errorCode(await fixture.app.fetch(request({ uid: OWNER }), { ...fixture.env, DB: null }), 503, 'storage_unavailable');
    assert.equal(protectedSnapshot(fixture.database), before);
    assert.equal(cacheSnapshot(fixture.database), cached);
    assert.equal(fixture.network.length, 0);
    fixture.database.close();
  });

  console.log(`sentence reviewed maintenance: ${checks} offline checks passed; no live API, secrets file, migrations or deployment`);
})().catch(error => { console.error(error); process.exitCode = 1; });
