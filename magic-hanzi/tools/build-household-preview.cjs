'use strict';

// This package contains only the independent preview and its visual dependencies.
// It does not start, copy or attach to the persistent wallet or learning game.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');

const ROOT = path.resolve(__dirname, '..');
const SOURCE_ENTRY = 'household-effects-preview.html';
const OUTPUT_ENTRY = '小屋效果演示.html';
const MANIFEST = '演示文件清单.json';
const INSTRUCTIONS = '打开说明.md';
const GAME_URL = 'https://lucyisalive.github.io/magic-hanzi/';
const CODE_FILES = new Set([
  'game-feedback.js', 'magic-shop-catalog.js', 'magic-household.js', 'magic-dragon-policy.js', 'magic-dragon-room.js', 'magic-dragon-room.css', 'magic-shop.js',
  'cottage-care-effects-v2.js', 'cottage-care-effects-v2.css',
  'household-effects-preview.js', 'magic-shop.css', 'household-effects-preview.css'
]);
const EXPLICIT_ART = [
  'assets/shop/furniture-atlas.webp', 'assets/shop/room-atlas.webp',
  'assets/shop/curios-atlas.webp', 'assets/shop/companions-atlas.webp',
  'assets/shop/special-motion-atlas.webp', 'assets/shop/room-bedding-fitted.webp',
  'assets/shop/room-curtains-fitted.webp', 'assets/shop/household-care-atlas-v1.webp',
  'assets/shop/household-tools-atlas-v1.webp', 'assets/shop/household-werewolf-v1.webp',
  'assets/story/enchant-actors-atlas-v1.webp', 'assets/herbalist/cottage.webp',
  'assets/shop/cottage-chair-back-v3.webp',
  'assets/shop/cottage-wall-room-v4.webp',
  'assets/shop/cottage-wall-furniture-v4.webp',
  'assets/shop/cottage-wall-props-v4.webp',
  'assets/shop/cottage-wall-desk-v4.webp',
  'assets/shop/cottage-wall-dressed-v4.webp',
  'assets/shop/dragon-ember-atlas-v1.webp',
  'assets/shop/dragon-moon-atlas-v1.webp',
  'assets/shop/dragon-moss-atlas-v1.webp',
  'assets/shop/dragon-supplies-atlas-v1.webp',
  'assets/shop/dragon-hatching-atlas-v1.webp',
  'assets/shop/dragon-release-props-v1.webp',
  'assets/shop/dragon-balcony-v1.webp',
  'assets/shop/cottage-room-v2.webp', 'assets/shop/cottage-room-dressed-v2.webp',
  'assets/shop/cottage-care-props-v2.webp', 'assets/shop/cottage-cat-poses-v2.webp',
  'assets/shop/cottage-werewolf-full-v2.webp', 'assets/shop/cottage-household-audio-v2.json'
];
const ASSET_EXTENSION = /\.(?:webp|png|jpe?g|gif|avif|svg|wav|mp3|ogg|woff2?|ttf)$/i;
const META_FILES = new Set(['assets/shop/cottage-household-audio-v2.json']);
const approvedAsset = file => file.startsWith('assets/') && (ASSET_EXTENSION.test(file) || META_FILES.has(file));
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

function localReference(owner, value, allowEmbedded = true) {
  const raw = String(value).trim().replaceAll('&amp;', '&');
  if (!raw || raw.startsWith('#')) return null;
  if (/^(?:data:|blob:)/i.test(raw) && allowEmbedded) return null;
  if (/^(?:[a-z][\w+.-]*:|\/)/i.test(raw)) throw new Error('Preview dependencies must be local: ' + raw);
  let decoded;
  try { decoded = decodeURIComponent(raw.split(/[?#]/)[0]); }
  catch (_) { throw new Error('Invalid dependency URL in ' + owner); }
  if (!decoded || decoded.includes('\\') || decoded.includes('\0')) throw new Error('Invalid dependency path: ' + raw);
  const result = path.posix.normalize(path.posix.join(path.posix.dirname(owner), decoded));
  if (result === '..' || result.startsWith('../') || result.split('/').some(part => part.startsWith('.'))) throw new Error('Dependency escapes its public source: ' + raw);
  if (!CODE_FILES.has(result) && !approvedAsset(result)) {
    throw new Error('Not an approved visual preview dependency: ' + result);
  }
  return result;
}

function sourceFile(file) {
  const full = path.resolve(ROOT, file);
  if (!full.startsWith(ROOT + path.sep)) throw new Error('Source path escaped project');
  const actual = fs.realpathSync(full);
  if (!actual.startsWith(ROOT + path.sep) || !fs.statSync(actual).isFile()) throw new Error('Dependency is not a public project file: ' + file);
  return full;
}

function references(file, text) {
  const found = [];
  const add = value => { const local = localReference(file, value); if (local) found.push(local); };
  if (/\.html$/i.test(file)) {
    // Anchors are navigation, not downloaded dependencies. In particular the
    // return-to-game link must never cause the child game to enter this package.
    for (const tag of text.matchAll(/<(?:script|link|img|source|video|audio)\b[^>]*>/gi)) {
      for (const attr of tag[0].matchAll(/\b(?:src|href|poster)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)) add(attr[1] ?? attr[2] ?? attr[3]);
    }
  }
  if (/\.css$/i.test(file)) {
    const css = text.replace(/\/\*[\s\S]*?\*\//g, '');
    for (const match of css.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*?))\s*\)/gi)) add(match[1] ?? match[2] ?? match[3]);
    for (const match of css.matchAll(/@import\s+(?:"([^"]+)"|'([^']+)')/gi)) add(match[1] ?? match[2]);
  }
  // JS uses project-root asset literals, including the original artUrl calls.
  // The explicit list above also covers atlas names assembled from fragments.
  for (const match of text.matchAll(/\bassets\/[a-z0-9_./-]+\.(?:webp|png|jpe?g|gif|avif|svg|wav|mp3|ogg|woff2?|ttf)\b/gi)) {
    const local = localReference(SOURCE_ENTRY, match[0]);
    if (local) found.push(local);
  }
  return [...new Set(found)];
}

function collectDependencies() {
  const queue = [SOURCE_ENTRY, ...EXPLICIT_ART];
  const files = new Map();
  while (queue.length) {
    const file = queue.shift();
    if (files.has(file)) continue;
    if (file !== SOURCE_ENTRY && !CODE_FILES.has(file) && !approvedAsset(file)) throw new Error('Unexpected package file: ' + file);
    const bytes = fs.readFileSync(sourceFile(file));
    const dependencies = /\.(?:html|js|css)$/i.test(file) ? references(file, bytes.toString('utf8')) : [];
    files.set(file, { bytes, dependencies });
    queue.push(...dependencies);
  }
  for (const file of CODE_FILES) assert(files.has(file), 'The preview must load its expected code file: ' + file);
  for (const [file, record] of files) for (const dependency of record.dependencies) assert(files.has(dependency), 'Missing dependency of ' + file + ': ' + dependency);
  return files;
}

function verifyPackage(destination, manifest) {
  const names = new Set(manifest.files.map(file => file.file));
  for (const record of manifest.files) {
    const bytes = fs.readFileSync(path.join(destination, record.file));
    assert.equal(bytes.length, record.bytes, 'Packaged size: ' + record.file);
    assert.equal(hash(bytes), record.sha256, 'Packaged SHA256: ' + record.file);
    for (const dependency of record.dependencies) assert(names.has(dependency) && fs.existsSync(path.join(destination, dependency)), 'Referenced file missing: ' + dependency);
    if (record.source !== SOURCE_ENTRY) assert.equal(record.sha256, record.sourceSHA256, 'Dependencies must be copied without editing: ' + record.file);
  }
  assert(names.has(OUTPUT_ENTRY));
  assert(!names.has('magic-shop-ledger.js') && ![...names].some(file => /(?:progress-sync|shared-learning|curriculum|game-source|\.env|^work\/)/i.test(file)), 'No wallet, learning, cloud or private source may be packaged');
  return true;
}

function buildPreview(outputDirectory) {
  if (!outputDirectory) throw new Error('Usage: node tools/build-household-preview.cjs <output-directory>');
  const destination = path.resolve(outputDirectory);
  if (destination === ROOT || ROOT.startsWith(destination + path.sep)) throw new Error('Output cannot overwrite the project or its parent');
  const within = path.relative(ROOT, destination);
  if (within && !within.startsWith('..') && !within.startsWith('work' + path.sep)) throw new Error('Project-local packages belong under work/');
  if (fs.existsSync(destination) && fs.readdirSync(destination).length) throw new Error('Choose an empty output directory; existing files will not be overwritten');
  const dependencies = collectDependencies();
  // A double-clicked file:// page cannot fetch WAV files in Safari/Chrome.
  // Embed only the eight fixed cottage recordings, keeping the original files
  // as exact package dependencies too. Playback still uses the shared engine.
  const embeddedAudio = Object.fromEntries([...dependencies].filter(([file]) => /^assets\/shop\/cottage-[a-z-]+-v2\.wav$/.test(file)).map(([file, record]) => [file, 'data:audio/wav;base64,' + record.bytes.toString('base64')]));
  assert.equal(Object.keys(embeddedAudio).length, 8, 'All eight finite cottage cues must be embedded for file playback');
  const files = [];
  fs.mkdirSync(destination, { recursive: true });
  for (const [source, record] of dependencies) {
    const file = source === SOURCE_ENTRY ? OUTPUT_ENTRY : source;
    let bytes = record.bytes;
    const transformations = [];
    if (source === SOURCE_ENTRY) {
      // Only this explicit navigation changes; all visual code/art stays exact.
      const html = bytes.toString('utf8').replace(/(<a\b[^>]*\bhref=)(["'])\.\/?\2/gi, (_, prefix, quote) => prefix + quote + GAME_URL + quote)
        .replace(/(?=<script\s+src="game-feedback\.js)/, '<script>window.HanziHouseholdPreviewAudio=Object.freeze(' + JSON.stringify(embeddedAudio) + ');</script>\n');
      bytes = Buffer.from(html);
      if (!bytes.equals(record.bytes)) transformations.push('Return-to-game navigation points to the official game URL instead of a local directory');
      transformations.push('Eight exact cottage WAVs embedded as data URLs for offline file playback in the shared audio engine');
    }
    const target = path.join(destination, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, bytes);
    files.push({ file, source, bytes: bytes.length, sha256: hash(bytes), sourceSHA256: hash(record.bytes), dependencies: record.dependencies.map(name => name === SOURCE_ENTRY ? OUTPUT_ENTRY : name), transformations });
  }
  files.sort((a, b) => a.file.localeCompare(b.file, 'en'));
  const manifest = { format: 'hanzi-household-effects-offline-directory', version:'2027.01.02.5', createdAt: new Date().toISOString(), entry: OUTPUT_ENTRY, independentPreview: true, persistentWalletIncluded: false, learningAndCloudCodeIncluded: false, dependenciesCopiedByteForByte: true, embeddedCottageAudioFiles:Object.keys(embeddedAudio), totalBytes: files.reduce((sum, file) => sum + file.bytes, 0), files };
  verifyPackage(destination, manifest);
  fs.writeFileSync(path.join(destination, MANIFEST), JSON.stringify(manifest, null, 2) + '\n');
  fs.writeFileSync(path.join(destination, INSTRUCTIONS), '# 小屋效果离线演示\n\n双击“小屋效果演示.html”，用浏览器打开。请保留整个文件夹，HTML、脚本、样式和图片需要放在一起。\n\n所有画面和声音依赖都已放在文件夹内，断网也可演示。点击“播放完整经过”启用本页声音；演示不读取或保存孩子的余额、学习或云端记录。9项演示等待完整动作结束；可暂停后从当前阶段继续。\n\n“返回孩子的游戏”会打开正式网址，需要联网：\n' + GAME_URL + '\n\n需要转移到另一台电脑时，可在访达（Finder）中右键此文件夹，选择“压缩”，把完整压缩包一起转移。\n\n“演示文件清单.json”记录每个依赖的路径、大小和SHA256校验值；原JS、CSS、美术与音频逐字节复制。离线HTML调整返回导航，并内嵌8份与WAV原件逐字节一致的音效数据，便于直接双击播放。\n');
  return { destination, manifest, verified: true };
}

if (require.main === module) {
  const result = buildPreview(process.argv[2]);
  console.log(JSON.stringify({ outputDirectory: result.destination, entry: result.manifest.entry, files: result.manifest.files.length, bytes: result.manifest.totalBytes, verified: result.verified }));
}
module.exports = { buildPreview, collectDependencies, verifyPackage };
