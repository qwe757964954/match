#!/usr/bin/env node
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { writeJpegSpriteMeta, writeSpriteMeta } from './image-meta.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const ASSETS = path.join(ROOT, 'assets');
const uuidMap = new Map();

function uuidFor(key) {
  if (!uuidMap.has(key)) {
    uuidMap.set(key, randomUUID());
  }
  return uuidMap.get(key);
}

function writeMeta(filePath, importer) {
  const metaPath = `${filePath}.meta`;
  if (fs.existsSync(metaPath)) {
    return;
  }
  const relKey = path.relative(ROOT, filePath);
  const body = {
    ver:
      importer === 'typescript'
        ? '4.0.24'
        : importer === 'scene'
          ? '1.1.50'
          : importer === 'json'
            ? '1.0.0'
            : importer === 'audio-clip'
              ? '1.0.0'
              : '1.2.0',
    importer,
    imported: true,
    uuid: uuidFor(relKey),
    files: importer === 'scene' ? ['.json'] : [],
    subMetas: {},
    userData:
      importer === 'directory'
        ? {
            compressionType: {},
            isRemoteBundle: false,
            isBundle: false,
            priority: 1,
          }
        : {},
  };
  fs.writeFileSync(metaPath, `${JSON.stringify(body, null, 2)}\n`);
}

function walk(dir) {
  if (!fs.existsSync(dir)) {
    return;
  }
  writeMeta(dir, 'directory');
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
    } else if (!entry.name.endsWith('.meta')) {
      if (entry.name.endsWith('.ts')) {
        writeMeta(full, 'typescript');
      } else if (entry.name.endsWith('.json')) {
        writeMeta(full, 'json');
      } else if (entry.name.endsWith('.scene')) {
        writeMeta(full, 'scene');
      } else if (entry.name.endsWith('.png')) {
        const metaPath = `${full}.meta`;
        if (!fs.existsSync(metaPath)) {
          const assetKey = path.relative(ASSETS, full).split(path.sep).join('/');
          writeSpriteMeta(full, assetKey);
        }
      } else if (entry.name.endsWith('.jpg') || entry.name.endsWith('.jpeg')) {
        const metaPath = `${full}.meta`;
        if (!fs.existsSync(metaPath)) {
          const assetKey = path.relative(ASSETS, full).split(path.sep).join('/');
          writeJpegSpriteMeta(full, assetKey);
        }
      } else if (
        entry.name.endsWith('.mp3') ||
        entry.name.endsWith('.ogg') ||
        entry.name.endsWith('.wav')
      ) {
        writeMeta(full, 'audio-clip');
      }
    }
  }
}

walk(ASSETS);
console.log('Wrote .meta files for assets/');
