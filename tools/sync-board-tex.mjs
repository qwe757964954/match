#!/usr/bin/env node
/**
 * Copy gem / obstacle pngs into assets/textures and write sprite-frame metas + boardSpriteIndex.json.
 * Does not read or write assets/configs/levels.
 *
 * Usage: node tools/sync-board-tex.mjs <dir-with-gems-and-obstacles>
 */
import fs from 'node:fs';
import path from 'node:path';
import { directoryMeta, pngSize, uuidForAssetKey, writeSpriteMeta } from './image-meta.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const SRC = process.argv[2];
if (!SRC) {
  console.error('pass the extracted texture directory');
  process.exit(1);
}

const INDEX = path.join(ROOT, 'assets/scripts/battle/boardSpriteIndex.json');
const groups = ['gems', 'obstacles'];

for (const group of groups) {
  const dest = path.join(ROOT, 'assets/textures', group);
  fs.mkdirSync(dest, { recursive: true });
  const dirKey = `textures/${group}`;
  const dirMeta = `${dest}.meta`;
  if (!fs.existsSync(dirMeta)) {
    fs.writeFileSync(dirMeta, `${JSON.stringify(directoryMeta(uuidForAssetKey(`dir:${dirKey}`)), null, 2)}\n`);
  }
  const srcDir = path.join(SRC, group);
  for (const name of fs.readdirSync(srcDir)) {
    if (!name.endsWith('.png')) {
      continue;
    }
    fs.copyFileSync(path.join(srcDir, name), path.join(dest, name));
  }
}

const index = {};
for (const group of groups) {
  const dest = path.join(ROOT, 'assets/textures', group);
  for (const name of fs.readdirSync(dest).filter((file) => file.endsWith('.png')).sort()) {
    const full = path.join(dest, name);
    const assetKey = `textures/${group}/${name}`;
    const meta = writeSpriteMeta(full, assetKey);
    const size = pngSize(full);
    index[name] = { ...meta, bytes: size.bytes };
  }
}

fs.writeFileSync(INDEX, `${JSON.stringify(index, null, 2)}\n`);
console.log(`indexed ${Object.keys(index).length} board sprites`);
