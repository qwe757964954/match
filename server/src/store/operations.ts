import { createHash } from 'node:crypto';
import { db } from './database.js';

export type OperationKind = 'put' | 'import' | 'logout';

const lookup = db.prepare('SELECT kind, digest, result FROM operations WHERE user_id = ? AND operation_id = ?');
const insert = db.prepare('INSERT INTO operations VALUES (?, ?, ?, ?, ?)');

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(canonicalJson).join(',') + ']';
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).sort();
    return '{' + keys.map(key => JSON.stringify(key) + ':' + canonicalJson(record[key])).join(',') + '}';
  }
  if (typeof value === 'number' && !Number.isFinite(value)) throw new RangeError('invalid JSON number');
  return JSON.stringify(value);
}

export function digestOperation(payload: unknown): string {
  return createHash('sha256').update(canonicalJson(payload)).digest('hex');
}

export function getOperation(userId: string, operationId: string) {
  return lookup.get(userId, operationId) as { kind: OperationKind; digest: string; result: string } | undefined;
}

export function recordOperation(userId: string, operationId: string, kind: OperationKind, digest: string, result: unknown): void {
  insert.run(userId, operationId, kind, digest, JSON.stringify(result));
}
