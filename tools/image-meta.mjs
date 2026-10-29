import { createHash } from 'node:crypto';
import fs from 'node:fs';

const TEXTURE_ID = '6c48a';
const SPRITE_ID = 'f9941';

export function uuidForAssetKey(key) {
  const hex = createHash('sha256').update(`hero-camp-p0-ui:${key}`).digest('hex').slice(0, 32).split('');
  hex[12] = '4';
  hex[16] = 'a';
  const h = hex.join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export function pngSize(filePath) {
  const buf = fs.readFileSync(filePath);
  if (buf.length < 24 || buf.toString('ascii', 1, 4) !== 'PNG') {
    throw new Error(`not a png: ${filePath}`);
  }
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20), bytes: buf.length };
}

export function jpegSize(filePath) {
  const buf = fs.readFileSync(filePath);
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) {
    throw new Error(`not a jpeg: ${filePath}`);
  }
  let i = 2;
  while (i + 8 < buf.length) {
    if (buf[i] !== 0xff) {
      break;
    }
    const marker = buf[i + 1];
    if (marker === 0xd8 || marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2;
      continue;
    }
    const len = buf.readUInt16BE(i + 2);
    const sof =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);
    if (sof) {
      return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7), bytes: buf.length };
    }
    i += 2 + len;
  }
  throw new Error(`no jpeg size: ${filePath}`);
}

function spriteUserData(uuid, width, height) {
  const hw = width / 2;
  const hh = height / 2;
  return {
    trimType: 'auto',
    trimThreshold: 1,
    rotated: false,
    offsetX: 0,
    offsetY: 0,
    trimX: 0,
    trimY: 0,
    width,
    height,
    rawWidth: width,
    rawHeight: height,
    borderTop: 0,
    borderBottom: 0,
    borderLeft: 0,
    borderRight: 0,
    packable: true,
    pixelsToUnit: 100,
    pivotX: 0.5,
    pivotY: 0.5,
    meshType: 0,
    vertices: {
      rawPosition: [-hw, -hh, 0, hw, -hh, 0, -hw, hh, 0, hw, hh, 0],
      indexes: [0, 1, 2, 2, 1, 3],
      uv: [0, height, width, height, 0, 0, width, 0],
      nuv: [0, 0, 1, 0, 0, 1, 1, 1],
      minPos: [-hw, -hh, 0],
      maxPos: [hw, hh, 0],
    },
    isUuid: true,
    imageUuidOrDatabaseUri: `${uuid}@${TEXTURE_ID}`,
    atlasUuid: '',
  };
}

export function imageMeta(uuid, width, height, displayName, fileExt = '.png') {
  return {
    ver: '1.0.26',
    importer: 'image',
    imported: true,
    uuid,
    files: ['.json', fileExt],
    subMetas: {
      [TEXTURE_ID]: {
        importer: 'texture',
        uuid: `${uuid}@${TEXTURE_ID}`,
        displayName,
        id: TEXTURE_ID,
        name: 'texture',
        userData: {
          wrapModeS: 'clamp-to-edge',
          wrapModeT: 'clamp-to-edge',
          minfilter: 'linear',
          magfilter: 'linear',
          mipfilter: 'none',
          anisotropy: 0,
          isUuid: true,
          imageUuidOrDatabaseUri: uuid,
        },
        ver: '1.0.22',
        imported: true,
        files: ['.json'],
        subMetas: {},
      },
      [SPRITE_ID]: {
        importer: 'sprite-frame',
        uuid: `${uuid}@${SPRITE_ID}`,
        displayName,
        id: SPRITE_ID,
        name: 'spriteFrame',
        userData: spriteUserData(uuid, width, height),
        ver: '1.0.12',
        imported: true,
        files: ['.json'],
        subMetas: {},
      },
    },
    userData: {
      type: 'sprite-frame',
      fixAlphaTransparencyArtifacts: false,
      hasAlpha: fileExt === '.png',
      redirect: `${uuid}@${SPRITE_ID}`,
    },
  };
}

export function directoryMeta(uuid) {
  return {
    ver: '1.2.0',
    importer: 'directory',
    imported: true,
    uuid,
    files: [],
    subMetas: {},
    userData: {
      compressionType: {},
      isRemoteBundle: false,
      isBundle: false,
      priority: 1,
    },
  };
}

export function writeSpriteMeta(pngPath, assetKey) {
  const { width, height } = pngSize(pngPath);
  const uuid = uuidForAssetKey(assetKey);
  const displayName = pngPath.split(/[/\\]/).pop().replace(/\.png$/i, '');
  const body = imageMeta(uuid, width, height, displayName);
  fs.writeFileSync(`${pngPath}.meta`, `${JSON.stringify(body, null, 2)}\n`);
  return { uuid, spriteFrame: `${uuid}@f9941`, width, height };
}

export function writeJpegSpriteMeta(jpgPath, assetKey) {
  const { width, height, bytes } = jpegSize(jpgPath);
  const uuid = uuidForAssetKey(assetKey);
  const displayName = jpgPath.split(/[/\\]/).pop().replace(/\.jpe?g$/i, '');
  const body = imageMeta(uuid, width, height, displayName, '.jpg');
  fs.writeFileSync(`${jpgPath}.meta`, `${JSON.stringify(body, null, 2)}\n`);
  return { uuid, spriteFrame: `${uuid}@f9941`, width, height, bytes };
}
