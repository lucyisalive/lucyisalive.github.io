'use strict';

const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const checks = [
  ['tools/build-page.cjs', '--check'],
  ['tests/glyph-files.cjs'],
  ['tests/offline-startup.cjs'],
  ['tests/feedback-module.cjs'],
  ['tests/cottage-household-audio-v2.cjs'],
  ['tests/cottage-care-effects-v2.cjs'],
  ['tests/cottage-room-layout-v2.cjs', '--browser-required'],
  ['tests/cottage-room-layout-v4.cjs', '--browser-required'],
  ['tests/eagle-cry.cjs'],
  ['tests/story-audio.cjs'],
  ['tests/feedback-integration.cjs'],
  ['tests/ipad-audio-integration.cjs'],
  ['tests/herbalist-room-integration.cjs'],
  ['tests/enchantment-room-story.cjs'],
  ['tests/castle-secrets-story.cjs'],
  ['tests/sky-summons-story.cjs'],
  ['tests/eight-stories.cjs'],
  ['tests/story-scene-visibility.cjs'],
  ['tests/story-art-recovery.cjs'],
  ['tests/legacy-art-recovery.cjs'],
  ['tests/scene-art-loading.cjs'],
  ['tests/wild-garden-art-recovery.cjs'],
  ['tests/magic-shop-catalog.cjs'],
  ['tests/paid-floor-lamp.cjs'],
  ['tests/magic-dragon-policy.cjs'],
  ['tests/magic-dragon-ledger.cjs'],
  ['tests/magic-dragon-room.cjs', '--browser-required'],
  ['tests/magic-shop-ledger.cjs'],
  ['tests/household-ledger.cjs'],
  ['tests/household-reward-journal.cjs'],
  ['tests/magic-household-ui.cjs'],
  ['tests/household-effects-preview.cjs'],
  ['tests/magic-shop-room-input.cjs', '--browser-required'],
];

for (const [file, ...args] of checks) {
  const result = spawnSync(process.execPath, [file, ...args], { cwd: root, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

console.log('The iPad audio release checks passed.');
