import { randomBytes, scrypt, timingSafeEqual, createHash, createHmac } from 'node:crypto';
import { mkdir, readFile, writeFile, link, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { config } from '../config.js';
import { db } from '../store/database.js';

interface AccountRecord {
  userId: string;
  account: string;
  salt: string;
  hash: string;
}

const inMemoryAccounts = new Map<string, AccountRecord>();
db.prepare("INSERT OR IGNORE INTO metadata VALUES ('session_key', ?)").run(randomBytes(32).toString('hex'));
const signingKey = db.prepare("SELECT value FROM metadata WHERE key = 'session_key'").get()!.value as string;
const sessionLookup = db.prepare('SELECT digest, user_id, username, expires_at, revoked FROM account_sessions WHERE digest = ?');
const sessionInsert = db.prepare('INSERT INTO account_sessions VALUES (?, ?, ?, ?, 0)');
const sessionRevoke = db.prepare('UPDATE account_sessions SET revoked = 1 WHERE digest = ?');

export interface AccountSessionRecord {
  digest: string;
  user_id: string;
  username: string;
  expires_at: number;
  revoked: number;
}
const dummySalt = randomBytes(16);
const dummyHash = Buffer.alloc(64);

function hashPassword(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }, (error, hash) => {
      if (error) reject(error);
      else resolve(hash);
    });
  });
}

function accountFile(key: string): string {
  const digest = createHash('sha256').update(key).digest('hex');
  return join(config.accountsDir, `${digest}.json`);
}

async function readAccount(key: string): Promise<AccountRecord | undefined> {
  if (config.memoryStore) return inMemoryAccounts.get(key);
  try {
    return JSON.parse(await readFile(accountFile(key), 'utf8')) as AccountRecord;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw error;
  }
}

async function createAccount(account: string, password: string): Promise<AccountRecord | null> {
  const key = account.toLowerCase();
  const salt = randomBytes(16);
  const hash = await hashPassword(password, salt);
  const record = { userId: `acct_${randomBytes(16).toString('hex')}`, account, salt: salt.toString('hex'), hash: hash.toString('hex') };
  if (config.memoryStore) {
    if (inMemoryAccounts.has(key)) return null;
    inMemoryAccounts.set(key, record);
    return record;
  }
  await mkdir(config.accountsDir, { recursive: true, mode: 0o700 });
  const temp = join(config.accountsDir, `${record.userId}.tmp`);
  await writeFile(temp, JSON.stringify(record), { flag: 'wx', mode: 0o600 });
  try {
    // Publish a complete record without replacing an account created concurrently.
    await link(temp, accountFile(key));
    return record;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') return null;
    throw error;
  } finally {
    await unlink(temp);
  }
}

export async function registerAccount(account: string, password: string): Promise<boolean> {
  return !!await createAccount(account, password);
}

export async function registerAndLogin(account: string, password: string) {
  const record = await createAccount(account, password);
  return record ? createSession(record) : null;
}

export async function loginAccount(account: string, password: string) {
  const record = await readAccount(account.toLowerCase());
  const hash = await hashPassword(password, record ? Buffer.from(record.salt, 'hex') : dummySalt);
  const matches = timingSafeEqual(hash, record ? Buffer.from(record.hash, 'hex') : dummyHash);
  if (!record || !matches) return null;

  return createSession(record);
}

function signature(value: string): Buffer {
  return createHmac('sha256', signingKey).update(value).digest();
}

function createSession(record: AccountRecord) {
  const value = randomBytes(32).toString('base64url');
  const token = `acct_${value}.${signature(value).toString('base64url')}`;
  const expiresAt = Date.now() + config.tokenTtlSeconds * 1000;
  sessionInsert.run(tokenDigest(token), record.userId, record.account, expiresAt);
  return { userId: record.userId, account: record.account, token, expiresAt };
}

function tokenDigest(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** An authenticated credential can identify its own revoked session for logout replay. */
export function getAccountSession(token: string): AccountSessionRecord | undefined {
  const parts = /^acct_([A-Za-z0-9_-]{43})\.([A-Za-z0-9_-]{43})$/.exec(token);
  if (!parts || !timingSafeEqual(signature(parts[1]), Buffer.from(parts[2], 'base64url'))) return undefined;
  return sessionLookup.get(tokenDigest(token)) as AccountSessionRecord | undefined;
}

export function verifyAccountSession(token: string): string | undefined {
  const session = getAccountSession(token);
  return session && !session.revoked && session.expires_at > Date.now() ? session.user_id : undefined;
}

export function revokeSessionByDigest(digest: string): void {
  sessionRevoke.run(digest);
}

export function revokeAccountSession(token: string): void {
  const session = getAccountSession(token);
  if (session) revokeSessionByDigest(session.digest);
}

const cleanup = db.prepare('DELETE FROM account_sessions WHERE expires_at <= ? AND revoked = 0');
setInterval(() => cleanup.run(Date.now()), 60_000).unref();
