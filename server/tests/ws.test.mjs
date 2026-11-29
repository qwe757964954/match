import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Duplex } from 'node:stream';
import { after, test } from 'node:test';
import { WebSocket } from 'ws';
import { createDefaultProgress } from '../../assets/scripts/platform/PlatformTypes.ts';
import { encodeEnvelope, decodeEnvelope, toUInt64 } from '../../assets/scripts/platform/WsCodec.ts';
import { encodeSave } from '../../assets/scripts/platform/WsSaveMapping.ts';
import { ErrorCode } from '../../assets/scripts/platform/WsSchema.ts';
import { WsAccountGateway } from '../../assets/scripts/platform/WsAccountGateway.ts';

const temp = mkdtempSync(join(tmpdir(), 'hero-camp-ws-'));
process.env.ACCOUNTS_DIR = join(temp, 'accounts');
process.env.DATA_FILE = join(temp, 'saves.json');
process.env.SQLITE_FILE = join(temp, 'saves.sqlite');
process.env.MEMORY_STORE = 'false';

const legacyId = 'acct_00000000000000000000000000000000';
const base = { version: 1, updatedAt: 1_800_000_000_000, progress: createDefaultProgress() };
writeFileSync(process.env.DATA_FILE, JSON.stringify({ [legacyId]: base }));

const { createGameServer } = await import('../src/index.ts');
const { db } = await import('../src/store/database.ts');
const { config } = await import('../src/config.ts');
const server = createGameServer();
const clients = new Set();
const sockets = new Set();
const url = 'ws://127.0.0.1:8788/v1/ws';

// Run the HTTP parser and real ws framing against a duplex pair. This works in sandboxes
// which disallow binding a TCP port.
class MemorySocket extends Duplex {
  remoteAddress = '127.0.0.1';
  setTimeout() { return this; }
  setNoDelay() { return this; }
  setKeepAlive() { return this; }
  _read() {}
  _write(chunk, _encoding, callback) {
    if (this.dropWrite) {
      this.dropWrite = false;
      this.destroy();
      callback();
      return;
    }
    if (!this.peer.destroyed) this.peer.push(Buffer.from(chunk));
    callback();
  }
  _final(callback) {
    if (!this.peer.destroyed) this.peer.push(null);
    callback();
  }
  _destroy(error, callback) {
    if (!this.peer.destroyed) this.peer.destroy();
    callback(error);
  }
}
function transport() {
  const client = new MemorySocket();
  const host = new MemorySocket();
  client.peer = host;
  host.peer = client;
  sockets.add(client).add(host);
  client.once('close', () => sockets.delete(client));
  host.once('close', () => sockets.delete(host));
  server.emit('connection', host);
  return client;
}

function createClient(target = url, options) {
  const ws = new WebSocket(target, { createConnection: transport, handshakeTimeout: 2_000, closeTimeout: 200, ...options });
  clients.add(ws);
  ws.once('close', () => clients.delete(ws));
  return ws;
}

async function connect() {
  const ws = createClient();
  await once(ws, 'open');
  return ws;
}
async function ask(ws, fields, extras = {}) {
  const request = { protocol_version: 1, request_id: randomUUID(), ...fields, ...extras };
  const response = once(ws, 'message');
  ws.send(encodeEnvelope(request));
  const [bytes, binary] = await response;
  assert.equal(binary, true);
  const message = decodeEnvelope(bytes);
  assert.equal(message.protocol_version, request.protocol_version);
  assert.equal(message.request_id, request.request_id);
  assert.equal(message.operation_id ?? '', request.operation_id ?? '');
  return message;
}
const register = (ws, username) => ask(ws, { register_request: { username, password: ' local-test ' } });
const login = (ws, username, password = ' local-test ') => ask(ws, { login_request: { username, password } });
const auth = (ws, token) => ask(ws, { authenticate_request: { token } });
const get = ws => ask(ws, { get_save_request: {} });
const put = (ws, save, operationId = randomUUID()) => ask(ws, { put_save_request: { save }, operation_id: operationId });
const logout = (ws, operationId) => ask(ws, { logout_request: {}, operation_id: operationId });
const imported = (ws, guestId, save, operationId = randomUUID()) => ask(ws, {
  import_save_request: { guest_id: guestId, save }, operation_id: operationId,
});
const errorIs = (response, code) => assert.equal(response.error?.code, code);

function http(method, path, token, body) {
  return new Promise((resolve, reject) => {
    const payload = body === undefined ? undefined : JSON.stringify(body);
    const req = httpRequest({
      method, path, host: '127.0.0.1', port: 8788, createConnection: transport,
      headers: {
        ...(token && { Authorization: 'Bearer ' + token }),
        ...(payload && { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) }),
      },
    }, async res => {
      let json = '';
      for await (const chunk of res) json += chunk;
      resolve([res.statusCode, JSON.parse(json)]);
    });
    req.on('error', reject);
    req.end(payload);
  });
}

after(() => {
  for (const client of clients) client.terminate();
  for (const socket of sockets) socket.destroy();
  server.emit('close');
  db.close();
  rmSync(temp, { recursive: true, force: true });
});

test('validates the wire, preserves optional fields, and rejects malformed or oversized messages', { timeout: 10_000 }, async () => {
  const ws = await connect();
  errorIs(await get(ws), ErrorCode.MISSING_BEARER_TOKEN);
  const config = await ask(ws, { config_request: {} });
  assert.equal(config.config_result.config_version, 1);
  assert.equal((await ask(ws, { ping: { nonce: '营地' } })).pong.nonce, '营地');

  const unknown = once(ws, 'message');
  ws.send(Buffer.concat([encodeEnvelope({ protocol_version: 1, request_id: randomUUID() }), Buffer.from([0xa2, 0x06, 0x00])]));
  errorIs(decodeEnvelope((await unknown)[0]), ErrorCode.INVALID_BODY);

  const wrongVersion = await connect();
  const badVersionClose = once(wrongVersion, 'close');
  errorIs(await ask(wrongVersion, { ping: {} }, { protocol_version: 2 }), ErrorCode.UNSUPPORTED_PROTOCOL);
  assert.equal((await badVersionClose)[0], 1008);

  const multiple = await connect();
  const multipleClose = once(multiple, 'close');
  errorIs(await ask(multiple, { ping: {}, config_request: {} }), ErrorCode.INVALID_BODY);
  assert.equal((await multipleClose)[0], 1008);

  for (const [message, closeCode] of [['text', 1003], [Buffer.from([0xff]), 1003], [Buffer.alloc(262_145), 1009]]) {
    const raw = await connect();
    const closed = once(raw, 'close');
    raw.send(message);
    assert.equal((await closed)[0], closeCode);
  }
});

test('shares HTTP saves, checks identity per request, and persists receipts through process restart', { timeout: 15_000 }, async () => {
  const a = await connect();
  const mirror = await connect();
  const parallel = await connect();
  const b = await connect();
  const alice = (await register(a, 'Alice')).auth_result;
  const bob = (await register(b, 'Bob')).auth_result;
  assert.notEqual(alice.user_id, bob.user_id);
  errorIs(await login(a, 'Bob'), ErrorCode.ALREADY_AUTHENTICATED);
  const other = await connect();
  errorIs(await register(other, 'ALICE'), ErrorCode.USERNAME_TAKEN);
  errorIs(await login(other, 'alice', 'local-test'), ErrorCode.INVALID_CREDENTIALS);
  assert.equal((await auth(mirror, alice.token)).session_result.user_id, alice.user_id);
  assert.equal((await login(parallel, 'alice')).auth_result.user_id, alice.user_id);
  assert.equal((await get(a)).save_result.save, undefined);

  const id = randomUUID();
  const save = encodeSave({ ...base, progress: {
    ...base.progress, frostEnterSeen: true, pendingShortCamp: null, barracksLevel: 0,
    dailyLimits: { z: 0, a: false },
  } });
  errorIs(await put(a, { ...save, updated_at_ms: { high: 0x200000, low: 1 } }), ErrorCode.INVALID_PAYLOAD);
  errorIs(await put(a, { ...save, progress: { ...save.progress, first_defeat_blacksmith_used: undefined } }), ErrorCode.INVALID_PAYLOAD);

  const dropped = once(a, 'close');
  a._socket.peer.dropWrite = true;
  a.send(encodeEnvelope({ protocol_version: 1, request_id: randomUUID(), operation_id: id, put_save_request: { save } }));
  await dropped;
  const replay = await put(mirror, { ...save, progress: { ...save.progress, daily_limits_json: '{"a":false,"z":0}' } }, id);
  assert.equal(replay.save_result.save.progress.barracks_level, 0);
  assert.equal(replay.save_result.save.progress.first_defeat_blacksmith_used, false);
  assert.equal((await get(b)).save_result.save, undefined);
  errorIs(await put(mirror, { ...save, version: 2 }, id), ErrorCode.IDEMPOTENCY_CONFLICT);
  const tied = { ...save, updated_at_ms: toUInt64(base.updatedAt + 1) };
  const writes = await Promise.all([put(mirror, tied), put(parallel, tied)]);
  assert.equal(writes.filter(result => result.save_result).length, 1);
  assert.equal(writes.find(result => result.error)?.error.code, ErrorCode.CONFLICT);

  const [status, body] = await http('GET', '/v1/save', alice.token);
  assert.equal(status, 200);
  assert.equal(body.payload.progress.frostEnterSeen, true);
  assert.equal(body.payload.progress.pendingShortCamp, null);
  assert.equal((await http('PUT', '/v1/save', alice.token, { ...base, updatedAt: base.updatedAt + 10 }))[0], 200);
  assert.deepEqual((await get(mirror)).save_result.save.updated_at_ms, toUInt64(base.updatedAt + 10));

  const restart = spawnSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', `
    import assert from 'node:assert/strict';
    import { dispatch } from './src/ws/dispatch.ts';
    import { getSave } from './src/store/saveStore.ts';
    const { token, id, save, legacyId, userId } = JSON.parse(process.env.WS_TEST_DATA);
    const state = { ip: 'test' };
    const request = { request_id: '00000000-0000-4000-8000-000000000000' };
    assert.ok((await dispatch({ ...request, authenticate_request: { token } }, state)).session_result);
    assert.ok((await dispatch({ ...request, operation_id: id, put_save_request: { save } }, state)).save_result);
    assert.equal(getSave(userId).updatedAt, 1800000000010);
    assert.equal(getSave(legacyId).updatedAt, 1800000000000);
  `], {
    cwd: new URL('..', import.meta.url),
    env: { ...process.env, WS_TEST_DATA: JSON.stringify({ token: alice.token, id, save, legacyId, userId: alice.user_id }) },
    encoding: 'utf8', timeout: 5_000,
  });
  assert.equal(restart.status, 0, restart.stderr);

  const alsoBound = await connect();
  await auth(alsoBound, alice.token);
  const logoutId = randomUUID();
  assert.ok((await logout(mirror, logoutId)).logout_result);
  errorIs(await get(alsoBound), ErrorCode.INVALID_TOKEN);
  assert.ok((await get(parallel)).save_result.save);
  errorIs(await logout(parallel, logoutId), ErrorCode.IDEMPOTENCY_CONFLICT);
  const retry = await connect();
  errorIs(await auth(retry, alice.token), ErrorCode.INVALID_TOKEN);
  assert.ok((await logout(retry, logoutId)).logout_result);
  errorIs(await logout(retry, randomUUID()), ErrorCode.INVALID_TOKEN);
  assert.equal((await http('GET', '/v1/save', alice.token))[0], 401);
});

test('imports a guest once and keeps newer cloud progress', { timeout: 10_000 }, async () => {
  const owner = await connect();
  const rival = await connect();
  await register(owner, 'Owner');
  await register(rival, 'Rival');
  const guest = randomUUID();
  const id = randomUUID();
  const wire = encodeSave(base);
  const first = await imported(owner, guest, wire, id);
  assert.ok(first.save_result?.save);
  assert.notDeepEqual(first.save_result.save.updated_at_ms, wire.updated_at_ms);
  assert.ok((await put(owner, wire)).save_result);
  assert.deepEqual((await imported(owner, guest, wire, id)).save_result, first.save_result);
  assert.deepEqual((await imported(owner, guest, wire)).save_result.save.updated_at_ms, wire.updated_at_ms);
  errorIs(await imported(rival, guest, wire), ErrorCode.GUEST_ALREADY_IMPORTED);
  const conflict = await imported(owner, randomUUID(), wire);
  errorIs(conflict, ErrorCode.CONFLICT);
  assert.deepEqual(conflict.error.payload.updated_at_ms, wire.updated_at_ms);
});

test('the game gateway authenticates again after backgrounding and switches accounts', { timeout: 10_000 }, async () => {
  const original = globalThis.WebSocket;
  let lastConnection;
  globalThis.WebSocket = class extends WebSocket {
    constructor(target) {
      super(target, { createConnection: transport, closeTimeout: 200 });
      lastConnection = this;
    }
  };
  const gateway = new WsAccountGateway(url);
  try {
    const alice = await gateway.register({ account: 'GatewayA', password: 'local-test' });
    await gateway.save(alice.token, base);
    gateway.suspend();
    await assert.rejects(gateway.load(alice.token), { code: 'network' });
    gateway.resume();
    assert.deepEqual(await gateway.load(alice.token), base);
    lastConnection._socket.peer.dropWrite = true;
    await assert.rejects(gateway.revoke(alice.token), { code: 'network' });
    await gateway.revoke(alice.token);
    const bob = await gateway.register({ account: 'GatewayB', password: 'local-test' });
    await assert.rejects(gateway.load(alice.token), { code: 'expired' });
    assert.equal(await gateway.load(bob.token), null);
  } finally {
    gateway.dispose();
    globalThis.WebSocket = original;
  }
});


for (const platform of ['wx', 'tt']) {
  test(`${platform} SocketTask adapter sends binary frames and reauthenticates on resume`, { timeout: 10_000 }, async () => {
    const originalApi = globalThis[platform];
    const originalWebSocket = globalThis.WebSocket;
    let connectionCount = 0;
    let sends = 0;
    globalThis.WebSocket = class {
      constructor() { throw new Error('The mini-game adapter must use SocketTask'); }
    };
    globalThis[platform] = {
      connectSocket({ url: target }) {
        const socket = createClient(target);
        connectionCount++;
        socket.binaryType = 'arraybuffer';
        return {
          onOpen: callback => socket.on('open', callback),
          onMessage: callback => socket.addEventListener('message', event => {
            assert.ok(event.data instanceof ArrayBuffer);
            callback(event);
          }),
          onClose: callback => socket.on('close', callback),
          onError: callback => socket.on('error', callback),
          send({ data, fail }) {
            assert.ok(data instanceof ArrayBuffer);
            sends++;
            socket.send(data, error => { if (error) fail(); });
          },
          close: ({ code }) => socket.close(code),
        };
      },
    };

    const gateway = new WsAccountGateway(url);
    try {
      const identity = await gateway.register({ account: `Adapter${platform}`, password: 'local-test' });
      await gateway.save(identity.token, base);
      gateway.suspend();
      gateway.resume();
      assert.deepEqual(await gateway.load(identity.token), base);
      await gateway.revoke(identity.token);
      assert.equal(connectionCount, 2);
      assert.equal(sends, 5);
    } finally {
      gateway.dispose();
      if (originalApi === undefined) delete globalThis[platform];
      else globalThis[platform] = originalApi;
      globalThis.WebSocket = originalWebSocket;
    }
  });
}

test('TLS proxy mode requires HTTPS forwarding and an allowed browser Origin', { timeout: 10_000 }, async () => {
  const previous = config.websocketBehindTlsProxy;
  config.websocketBehindTlsProxy = true;
  const origin = config.browserOrigins[0];
  try {
    const rejected = [
      { origin },
      { origin: 'https://unlisted.example', headers: { 'X-Forwarded-Proto': 'https' } },
    ];
    for (const options of rejected) {
      const socket = createClient(url, options);
      const [error] = await once(socket, 'error');
      assert.match(error.message, /403/);
    }
    const socket = createClient(url, { origin, headers: { 'X-Forwarded-Proto': 'https' } });
    await once(socket, 'open');
    assert.ok((await ask(socket, { config_request: {} })).config_result);
    socket.terminate();
  } finally {
    config.websocketBehindTlsProxy = previous;
  }
});

test('registers six-character passwords over WebSocket and HTTP and keeps legacy login compatible', async () => {
  const ws = await connect();
  const credentials = { username: 'Camp123', password: '123456' };
  errorIs(await ask(ws, { register_request: { ...credentials, password: '12345' } }), ErrorCode.INVALID_PAYLOAD);
  errorIs(await ask(ws, { register_request: { ...credentials, username: 'Camp_123' } }), ErrorCode.INVALID_PAYLOAD);
  assert.ok((await ask(ws, { register_request: credentials })).auth_result);

  const [wsLoginStatus] = await http('POST', '/v1/auth/account/login', null, { account: 'camp123', password: '123456' });
  assert.equal(wsLoginStatus, 200);
  const [registered] = await http('POST', '/v1/auth/account/register', null, { account: 'Http123', password: 'a12345' });
  assert.equal(registered, 201);
  const [invalid] = await http('POST', '/v1/auth/account/register', null, { account: 'Http_123', password: '123456' });
  assert.equal(invalid, 400);
  assert.ok((await login(await connect(), 'HTTP123', 'a12345')).auth_result);

  const { registerAccount } = await import('../src/services/accounts.ts');
  await registerAccount('Old_Account', 'old-password');
  assert.ok((await login(await connect(), 'old_account', 'old-password')).auth_result);
  const [legacyStatus] = await http('POST', '/v1/auth/account/login', null, { account: 'OLD_ACCOUNT', password: 'old-password' });
  assert.equal(legacyStatus, 200);
});

test('expired sessions lose access and credential failures trigger retry_after_seconds', { timeout: 10_000 }, async () => {
  const active = await connect();
  const { auth_result: player } = await register(active, 'Expiring');
  db.prepare('UPDATE account_sessions SET expires_at = 0 WHERE user_id = ?').run(player.user_id);
  errorIs(await get(active), ErrorCode.INVALID_TOKEN);

  const ws = await connect();
  let limited;
  for (let i = 0; i <= 15; i++) {
    const response = await ask(ws, { login_request: { username: 'Expiring', password: '' } });
    if (response.error?.code === ErrorCode.TOO_MANY_ATTEMPTS) {
      limited = response;
      break;
    }
    errorIs(response, ErrorCode.INVALID_PAYLOAD);
  }
  assert.ok(limited?.error.retry_after_seconds > 0);
});
