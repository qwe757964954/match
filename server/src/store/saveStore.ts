import { readFileSync, existsSync } from 'node:fs';
import { db, transaction } from './database.js';
import { config } from '../config.js';
import type { CloudSavePayload } from '../types/save.js';

const read = db.prepare('SELECT payload FROM saves WHERE user_id = ?');
const write = db.prepare('INSERT INTO saves VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET payload = excluded.payload');

if (!config.memoryStore) {
  transaction(() => {
    if (db.prepare("SELECT 1 FROM metadata WHERE key = 'json_saves_migrated'").get()) return;
    if (existsSync(config.dataFile)) {
      const legacy = JSON.parse(readFileSync(config.dataFile, 'utf8')) as Record<string, CloudSavePayload>;
      const insert = db.prepare('INSERT OR IGNORE INTO saves VALUES (?, ?)');
      for (const [key, save] of Object.entries(legacy)) insert.run(key, JSON.stringify(save));
    }
    db.prepare("INSERT INTO metadata VALUES ('json_saves_migrated', '1')").run();
  });
}

export function getSave(openId: string): CloudSavePayload | null {
  const row = read.get(openId);
  return row ? JSON.parse(row.payload as string) as CloudSavePayload : null;
}

export function writeSave(openId: string, payload: CloudSavePayload): void {
  write.run(openId, JSON.stringify(payload));
}

export type PutResult =
  | { ok: true; payload: CloudSavePayload }
  | { ok: false; conflict: true; server: CloudSavePayload };

/** Call inside a write transaction. The existing updatedAt conflict rule remains shared with HTTP. */
export function putSaveInTransaction(openId: string, incoming: CloudSavePayload): PutResult {
  const existing = getSave(openId);
  if (existing && existing.updatedAt >= incoming.updatedAt) {
    return { ok: false, conflict: true, server: existing };
  }
  writeSave(openId, incoming);
  return { ok: true, payload: incoming };
}

export function putSave(openId: string, incoming: CloudSavePayload): PutResult {
  return transaction(() => putSaveInTransaction(openId, incoming));
}

export function importGuest(openId: string, operationId: string, backup: CloudSavePayload) {
  return transaction(() => {
    const receiptKey = `import:${openId}:${operationId}`;
    const receipt = getSave(receiptKey);
    const existing = getSave(openId);
    if (receipt) return { status: 'imported', save: existing ?? receipt };
    if (existing) return { status: 'cloudExists', save: existing };
    writeSave(openId, backup);
    writeSave(receiptKey, backup);
    return { status: 'imported', save: backup };
  });
}
