#!/usr/bin/env node
/**
 * Copy P0 UI pngs into assets/textures/ui and write sprite-frame .meta + p0SpriteIndex.json.
 * Does not read or write assets/configs/levels.
 *
 * Optional sources (skipped when missing):
 *   P0_UI_SRC     directory of base pngs
 *   P0_UI_POLISH  directory overlaid last (ore / lose title / collect-flame hint)
 */
import fs from 'node:fs';
import path from 'node:path';
import { directoryMeta, pngSize, uuidForAssetKey, writeJpegSpriteMeta, writeSpriteMeta } from './image-meta.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const DEST = path.join(ROOT, 'assets/textures/ui');
const INDEX = path.join(ROOT, 'assets/scripts/ui/p0SpriteIndex.json');
const SRC = process.env.P0_UI_SRC || '/tmp/hero-camp-bundle/assets/textures/ui';
const POLISH = process.env.P0_UI_POLISH || '/tmp/hero-camp-polish';

function copyPngs(dir) {
  if (!dir || !fs.existsSync(dir)) {
    console.log(`skip missing ${dir}`);
    return;
  }
  for (const name of fs.readdirSync(dir)) {
    if (!name.endsWith('.png')) {
      continue;
    }
    fs.copyFileSync(path.join(dir, name), path.join(DEST, name));
    console.log(`copied ${name}`);
  }
}

fs.mkdirSync(DEST, { recursive: true });
fs.mkdirSync(path.dirname(INDEX), { recursive: true });

for (const dir of [path.join(ROOT, 'assets/textures'), DEST]) {
  const key = path.relative(path.join(ROOT, 'assets'), dir);
  const metaPath = `${dir}.meta`;
  if (!fs.existsSync(metaPath)) {
    fs.writeFileSync(metaPath, `${JSON.stringify(directoryMeta(uuidForAssetKey(`dir:${key}`)), null, 2)}\n`);
  }
}

copyPngs(SRC);
copyPngs(POLISH);

const index = {};
for (const name of fs.readdirSync(DEST).filter((n) => n.endsWith('.png') || n.endsWith('.jpg')).sort()) {
  const full = path.join(DEST, name);
  const assetKey = `textures/ui/${name}`;
  if (name.endsWith('.jpg')) {
    const meta = writeJpegSpriteMeta(full, assetKey);
    index[name] = meta;
    continue;
  }
  const meta = writeSpriteMeta(full, assetKey);
  const size = pngSize(full);
  index[name] = { ...meta, bytes: size.bytes };
}

fs.writeFileSync(INDEX, `${JSON.stringify(index, null, 2)}\n`);
console.log(`indexed ${Object.keys(index).length} sprites`);
