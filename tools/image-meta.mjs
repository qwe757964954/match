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
  const size = imageSize(filePath);
  if (size.ext !== 'png') {
    throw new Error(`not a png: ${filePath}`);
  }
  return size;
}

export function imageSize(filePath) {
  const buf = fs.readFileSync(filePath);
  if (buf.length >= 24 && buf.toString('ascii', 1, 4) === 'PNG') {
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20), bytes: buf.length, ext: 'png' };
  }
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i < buf.length - 8) {
      if (buf[i] !== 0xff) {
        i += 1;
        continue;
      }
      const marker = buf[i + 1];
      if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
        return {
          width: buf.readUInt16BE(i + 7),
          height: buf.readUInt16BE(i + 5),
          bytes: buf.length,
          ext: 'jpg',
        };
      }
      if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) {
        i += 2;
        continue;
      }
      const seglen = buf.readUInt16BE(i + 2);
      i += 2 + seglen;
    }
  }
  throw new Error(`unsupported image: ${filePath}`);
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

export function imageMeta(uuid, width, height, displayName, ext = 'png') {
  return {
    ver: '1.0.26',
    importer: 'image',
    imported: true,
    uuid,
    files: ['.json', `.${ext}`],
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
      hasAlpha: ext !== 'jpg',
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

export function writeSpriteMeta(imagePath, assetKey) {
  const { width, height, ext } = imageSize(imagePath);
  const uuid = uuidForAssetKey(assetKey);
  const displayName = imagePath.split(/[/\\]/).pop().replace(/\.(png|jpe?g)$/i, '');
  const body = imageMeta(uuid, width, height, displayName, ext);
  fs.writeFileSync(`${imagePath}.meta`, `${JSON.stringify(body, null, 2)}\n`);
  return { uuid, spriteFrame: `${uuid}@f9941`, width, height };
}
