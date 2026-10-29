/** Cocos Creator 3.8 script cid: 5 hex chars + 18 base64 chars (23). */
const BASE64_KEYS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function compressUuid(uuid, min = false) {
  const hex = uuid.replace(/-/g, '').toLowerCase();
  if (hex.length !== 32 || !/^[0-9a-f]+$/.test(hex)) {
    throw new Error(`not a uuid: ${uuid}`);
  }
  const reserved = min ? 2 : 5;
  let i = reserved;
  let out = hex.slice(0, reserved);
  while (i < hex.length) {
    const h1 = parseInt(hex[i], 16);
    const h2 = parseInt(hex[i + 1], 16);
    const h3 = parseInt(hex[i + 2], 16);
    out += BASE64_KEYS[(h1 << 2) | (h2 >> 2)];
    out += BASE64_KEYS[((h2 & 3) << 4) | h3];
    i += 3;
  }
  return out;
}

export function spriteFrameUuid(imageUuid) {
  return `${imageUuid}@f9941`;
}
