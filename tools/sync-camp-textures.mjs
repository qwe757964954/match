#!/usr/bin/env node
/** Index assets/textures/camp into sprite-frame metas. Does not touch level JSON. */
import fs from 'node:fs';
import path from 'node:path';
import { directoryMeta, imageSize, uuidForAssetKey, writeSpriteMeta } from './image-meta.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const DEST = path.join(ROOT, 'assets/textures/camp');
const INDEX = path.join(ROOT, 'assets/scripts/ui/campSpriteIndex.json');

if (!fs.existsSync(DEST)) {
  throw new Error(`missing ${DEST}`);
}

const dirKey = 'textures/camp';
const dirMeta = path.join(ROOT, 'assets/textures/camp.meta');
if (!fs.existsSync(dirMeta)) {
  fs.writeFileSync(dirMeta, `${JSON.stringify(directoryMeta(uuidForAssetKey(`dir:${dirKey}`)), null, 2)}\n`);
}

const index = {};
for (const name of fs.readdirSync(DEST).filter((file) => /\.(png|jpg)$/i.test(file)).sort()) {
  const full = path.join(DEST, name);
  const meta = writeSpriteMeta(full, `${dirKey}/${name}`);
  const size = imageSize(full);
  index[name] = { ...meta, bytes: size.bytes };
}

fs.writeFileSync(INDEX, `${JSON.stringify(index, null, 2)}\n`);
const indexMeta = `${INDEX}.meta`;
if (!fs.existsSync(indexMeta)) {
  fs.writeFileSync(
    indexMeta,
    `${JSON.stringify(
      {
        ver: '1.0.0',
        importer: 'json',
        imported: true,
        uuid: uuidForAssetKey('json:scripts/ui/campSpriteIndex.json'),
        files: [],
        subMetas: {},
        userData: {},
      },
      null,
      2,
    )}\n`,
  );
}
console.log(`indexed ${Object.keys(index).length} camp sprites`);
