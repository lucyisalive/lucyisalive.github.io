'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { buildPage } = require('./build-page.cjs');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file));
const assets = [
  'assets/shop/furniture-atlas.webp',
  'assets/shop/room-atlas.webp',
  'assets/shop/curios-atlas.webp',
  'assets/shop/companions-atlas.webp',
  'assets/shop/special-motion-atlas.webp',
  'assets/shop/room-bedding-fitted.webp',
  'assets/shop/room-curtains-fitted.webp',
  'assets/shop/household-care-atlas-v1.webp',
  'assets/shop/household-tools-atlas-v1.webp',
  'assets/shop/household-werewolf-v1.webp',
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
  'assets/shop/cottage-room-v2.webp',
  'assets/shop/cottage-room-dressed-v2.webp',
  'assets/shop/cottage-cat-poses-v2.webp',
  'assets/shop/cottage-care-props-v2.webp',
  'assets/shop/cottage-werewolf-full-v2.webp',
  'assets/shop/cottage-cat-content-v2.wav',
  'assets/shop/cottage-cat-eat-v2.wav',
  'assets/shop/cottage-cat-hungry-v2.wav',
  'assets/shop/cottage-perfume-spray-v2.wav',
  'assets/shop/cottage-sprites-mischief-v2.wav',
  'assets/shop/cottage-sweep-v2.wav',
  'assets/shop/cottage-ward-hit-v2.wav',
  'assets/shop/cottage-wood-grumble-v2.wav',
  'assets/herbalist/apothecary.webp',
  'assets/herbalist/cottage.webp',
  'assets/herbalist/stone-wall.webp',
  'assets/observatory/observatory.webp',
  'assets/story/giant-kitchen.webp',
  'assets/story/mountain-face.webp',
  'assets/story/bridge.webp',
  'assets/story/train.webp',
  'assets/story/tomb.webp',
  'assets/story/underwater.webp',
  'assets/story/mermaid.webp',
  'assets/story/cloud-flight.webp',
  'assets/story/sea-surface.webp',
  'assets/story/fierce-guards-a.webp',
  'assets/story/fierce-guards-b.webp',
  'assets/story/dunes.webp',
  'assets/story/dune-dragon-hornless-v2.webp',
  'assets/story/dragon-riding-hornless-v2.webp',
  'assets/story/forbidden-library-v2.webp',
  'assets/story/book-step-plain-v2.webp',
  'assets/story/forbidden-book.webp',
  'assets/story/ghost-knight.webp',
  'assets/story/frozen-courtyard.webp',
  'assets/story/ice-goddess.webp',
  'assets/story/ice-goddess-awake.webp',
  'assets/story/ice-goddess-shell-v2.webp',
  'assets/story/goddess-handhold-flight-v3.webp',
  'assets/story/ice-flight-sky-v3.webp',
  'assets/story/armor-chamber.webp',
  'assets/story/castle-armor-standing-v2.webp',
  'assets/story/castle-armor-kneeling-v3.webp',
  'assets/story/bean-cloud-garden-v1.webp',
  'assets/story/bean-depth-cloud-v1.webp',
  'assets/story/heaven-station-v1.webp',
  'assets/story/heaven-train-v1.webp',
  'assets/story/rose-crypt-v1.webp',
  'assets/story/rose-awake-face-v1.webp',
  'assets/story/rose-bloom-v1.webp',
  'assets/story/rose-leaf-v1.webp',
  'assets/story/bagua-door-closed-v1.webp',
  'assets/story/bagua-door-open-v1.webp',
  'assets/story/goose-courtyard-v2.webp',
  'assets/story/golden-goose-v1.webp',
  'assets/story/goose-followers-a-v1.webp',
  'assets/story/goose-followers-b-v1.webp',
  'assets/story/goose-princess-v2.webp',
  'assets/story/clockwork-workshop-v1.webp',
  'assets/story/clockwork-nightingale-v1.webp',
  'assets/story/nightingale-flock-v1.webp',
  'assets/story/elves-tailor-workshop-v1.webp',
  'assets/story/elves-puppet-base-v2.webp',
  'assets/story/elves-puppet-dressed-v2.webp',
  'assets/story/elves-puppet-awake-v2.webp',
  'assets/story/elves-puppet-sneak-atlas-v2.webp',
  'assets/story/midnight-menagerie-route-v2.webp',
  'assets/story/butterfly-hedge-maze-v2.webp',
  'assets/story/garden-hedge-screen-v1.webp',
  'assets/story/midnight-menagerie-illuminated-v2.webp',
  'assets/story/butterfly-fairy-flight-atlas-v2.webp',
  'assets/story/butterfly-maze-materials-v2.webp',
  'assets/story/fairy-disguise-flower-v1.webp',
  'assets/story/butterfly-fairy-laugh-v1.webp',
  'assets/story/tomb-depth-corridor-v1.webp',
  'assets/story/tomb-treasure-chest-v1.webp',
  'assets/story/tomb-sword-hand-v1.webp',
  'assets/story/pirate-map-blank-v1.webp',
  'assets/story/pirate-map-complete-v2.webp',
  'assets/story/pirate-moon-deck-v1.webp',
  'assets/story/pirate-sail-v1.webp',
  'assets/story/pirate-bone-parts-v2.webp',
  'assets/story/pirate-empty-coat-v1.webp',
  'assets/story/pirate-human-captain-v2.webp',
  'assets/story/seed-workbench-v1.webp',
  'assets/story/matryoshka-classic-dolls-v1.webp',
  'assets/story/matryoshka-classic-halves-v1.webp',
  'assets/story/seed-sand-planet-v1.webp',
  'assets/story/seed-sand-rose-arrival-v1.webp',
  'assets/story/fairy-found-v1.wav',
  'assets/story/sky-summon-eagle-cry-v2.wav',
  'assets/story/mermaid-arrival-v2.wav',
  'assets/mountain-journey/forest-trail.webp',
  'assets/mountain-journey/gate-frame.webp',
  'assets/mountain-journey/gate-doors.webp',
  'assets/robes/black.svg',
  'assets/robes/purple.svg',
  'assets/robes/green.svg',
  'assets/robes/blue.svg',
  'assets/robes/silver.svg',
  'assets/robes/blood.svg',
];
const glyphs = ['hanzi-data.js', 'curriculum-hanzi-data.js', 'pinyin-data.js'];
const destination = process.argv[2];
if (!destination) throw new Error('Usage: node tools/build-offline-preview.cjs <output.html>');

// The eight new adventures declare literal project-local artwork paths.
for (const file of ['enchantment-room-story.js','castle-secrets-story.js','sky-summons-story.js']) {
  for (const match of read(file).toString('utf8').matchAll(/assets\/story\/[a-z0-9-]+\.webp/g)) {
    if (!assets.includes(match[0])) assets.push(match[0]);
  }
}
let { html } = buildPage(root);
for (const file of assets) {
  const mimeType = file.endsWith('.svg') ? 'image/svg+xml' : file.endsWith('.wav') ? 'audio/wav' : 'image/webp';
  html = html.replaceAll(file, 'data:' + mimeType + ';base64,' + read(file).toString('base64'));
}
const inlineGlyphs = glyphs.map(file => {
  const code = read(file).toString('utf8').replace(/<\/script/gi, '<\\/script');
  return '<script data-source="' + file + '">\n' + code + '\n</script>';
}).join('\n');
html = html.replace('<script data-source="herbalist-room.js">', inlineGlyphs + '\n<script data-source="herbalist-room.js">');
fs.writeFileSync(destination, html);
