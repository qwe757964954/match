import { wireSchema, type Envelope, type UInt64 } from './WsSchema';

export const PROTOCOL_VERSION = 1;
export const MAX_MESSAGE_BYTES = 256 * 1024;
export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const REQUEST_BODIES = [
  'register_request', 'login_request', 'authenticate_request', 'logout_request', 'me_request',
  'config_request', 'get_save_request', 'put_save_request', 'import_save_request', 'ping',
] as const;
export type RequestBody = typeof REQUEST_BODIES[number];
export type ResultBody = 'auth_result' | 'session_result' | 'logout_result' | 'config_result' | 'save_result' | 'pong';
const WORD = 0x100000000;
type Message = Record<string, unknown>;

export function toUInt64(value: number): UInt64 {
  if (!Number.isSafeInteger(value) || value <= 0) throw new RangeError('invalid timestamp');
  return { high: Math.floor(value / WORD), low: value % WORD };
}

export function fromUInt64(value?: UInt64): number {
  const number = value ? value.high * WORD + value.low : 0;
  if (!Number.isSafeInteger(number) || number <= 0) throw new RangeError('invalid timestamp');
  return number;
}

export function encodeEnvelope(envelope: Envelope): Uint8Array {
  return new Uint8Array(encodeMessage('Envelope', envelope as Message));
}

function encodeMessage(schema: string, message: Message): number[] {
  const bytes: number[] = [];
  for (const [tag, [name, kind, target, repeated]] of Object.entries(wireSchema[schema])) {
    const value = message[name];
    if (value === undefined) continue;
    for (const item of repeated ? value as unknown[] : [value]) {
      const delimited = kind === 'string' || kind === 'message';
      writeVarint(bytes, Number(tag) * 8 + (delimited ? 2 : 0));
      if (delimited) {
        const data = kind === 'message' ? encodeMessage(target!, item as Message) : encodeUtf8(item as string);
        writeVarint(bytes, data.length);
        for (const octet of data) bytes.push(octet);
      } else if (kind === 'uint64') {
        const { high, low } = item as UInt64;
        writeVarint(bytes, low, high);
      } else {
        writeVarint(bytes, kind === 'bool' ? Number(!!item) : item as number);
      }
    }
  }
  return bytes;
}

function writeVarint(bytes: number[], low: number, high = 0): void {
  if (!Number.isInteger(low) || low < 0 || low >= WORD ||
      !Number.isInteger(high) || high < 0 || high >= WORD) throw new RangeError('invalid unsigned integer');
  while (high || low >= 128) {
    bytes.push((low & 127) | 128);
    low = ((low >>> 7) | (high << 25)) >>> 0;
    high >>>= 7;
  }
  bytes.push(low);
}

function encodeUtf8(value: string): Uint8Array | number[] {
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(value);
  const encoded = encodeURIComponent(value);
  const bytes: number[] = [];
  for (let i = 0; i < encoded.length; i++) {
    if (encoded[i] === '%') {
      bytes.push(parseInt(encoded.slice(i + 1, i + 3), 16));
      i += 2;
    } else bytes.push(encoded.charCodeAt(i));
  }
  return bytes;
}

function decodeUtf8(bytes: Uint8Array): string {
  if (typeof TextDecoder !== 'undefined') return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  return decodeURIComponent(Array.from(bytes, byte => '%' + byte.toString(16).padStart(2, '0')).join(''));
}

export class InvalidEnvelopeBody extends Error {
  constructor(readonly envelope: Envelope) { super('multiple envelope bodies'); }
}

export function decodeEnvelope(bytes: Uint8Array): Envelope {
  if (bytes.length > MAX_MESSAGE_BYTES) throw new RangeError('message too large');
  return new Reader(bytes).message('Envelope', bytes.length);
}

class Reader {
  private offset = 0;

  constructor(private readonly bytes: Uint8Array) {}

  message(schema: string, end: number): Message {
    const output: Message = {};
    let bodyCount = 0;
    while (this.offset < end) {
      const tag = this.uint32(end);
      const fieldNumber = tag >>> 3;
      const wireType = tag & 7;
      if (!fieldNumber) throw new RangeError('invalid field number');
      const field = wireSchema[schema][fieldNumber];
      if (!field) {
        this.skip(fieldNumber, wireType, end);
        continue;
      }
      const [name, kind, target, repeated] = field;
      const delimited = kind === 'string' || kind === 'message';
      if (wireType !== (delimited ? 2 : 0)) throw new RangeError('unexpected wire type');
      if (schema === 'Envelope' && fieldNumber >= 10) bodyCount++;
      let value: unknown;
      if (delimited) {
        const fieldEnd = this.delimitedEnd(end);
        if (kind === 'message') value = this.message(target!, fieldEnd);
        else {
          value = decodeUtf8(this.bytes.subarray(this.offset, fieldEnd));
          this.offset = fieldEnd;
        }
      } else if (kind === 'uint64') value = this.varint(end);
      else if (kind === 'uint32') value = this.uint32(end);
      else {
        const { high, low } = this.varint(end);
        value = !!(high || low);
      }
      if (repeated) {
        const list = (output[name] ??= []) as unknown[];
        list.push(value);
      } else if (kind === 'message' && output[name]) {
        const previous = output[name] as Message;
        for (const [key, entry] of Object.entries(value as Message)) {
          previous[key] = Array.isArray(entry) ? [...((previous[key] ?? []) as unknown[]), ...entry] : entry;
        }
      } else output[name] = value;
    }
    if (bodyCount > 1) throw new InvalidEnvelopeBody(output);
    return output;
  }

  private varint(end: number): UInt64 {
    let low = 0;
    let high = 0;
    for (let shift = 0; shift < 70 && this.offset < end; shift += 7) {
      const byte = this.bytes[this.offset++];
      if (shift === 63 && byte > 1) break;
      if (shift < 32) low |= (byte & 127) << shift;
      if (shift === 28) high |= (byte & 127) >>> 4;
      if (shift >= 35) high |= (byte & 127) << (shift - 32);
      if (byte < 128) return { high: high >>> 0, low: low >>> 0 };
    }
    throw new RangeError('invalid varint');
  }

  private uint32(end: number): number {
    const { high, low } = this.varint(end);
    if (high) throw new RangeError('uint32 overflow');
    return low;
  }

  private delimitedEnd(end: number): number {
    const length = this.uint32(end);
    if (length > end - this.offset) throw new RangeError('truncated field');
    return this.offset + length;
  }

  private skip(field: number, wire: number, end: number, depth = 0): void {
    switch (wire) {
      case 0: this.varint(end); return;
      case 1: this.offset += 8; break;
      case 2: this.offset = this.delimitedEnd(end); break;
      case 3:
        if (depth >= 32) break;
        while (this.offset < end) {
          const tag = this.uint32(end);
          if ((tag & 7) === 4 && (tag >>> 3) === field) return;
          this.skip(tag >>> 3, tag & 7, end, depth + 1);
        }
        throw new RangeError('unterminated group');
      case 5: this.offset += 4; break;
      default: throw new RangeError('invalid wire type');
    }
    if (wire === 3 || this.offset > end || !field) throw new RangeError('invalid field');
  }
}
