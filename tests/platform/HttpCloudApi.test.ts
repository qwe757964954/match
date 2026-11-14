import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MVP_API_BASE,
  apiConfigVersion,
  apiGetSave,
  apiLogin,
  apiPutSave,
  getStoredToken,
} from '../../assets/scripts/platform/HttpCloudApi';
import { DEFAULT_MAX_ATTEMPTS, HttpError } from '../../assets/scripts/platform/HttpClient';
import { CloudSavePayload } from '../../assets/scripts/platform/PlatformTypes';

const storage = new Map<string, string>();

function installStorage(): void {
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => {
      storage.set(key, value);
    },
    removeItem: (key: string) => {
      storage.delete(key);
    },
  });
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function makePayload(): CloudSavePayload {
  return {
    version: 1,
    updatedAt: 1730000000000,
    progress: {
      level: 8,
      wood: 1200,
      ore: 340,
      unlockedHeroIds: ['jinrui'],
      selectedHeroIds: [],
      mainlineStage: 2,
      firstDefeatBlacksmithUsed: false,
      barracksLevel: 0,
      barracksTutorialDone: false,
      pendingBarracksOnly: false,
      smithNarrativeSeen: false,
    },
  };
}

describe('HttpCloudApi', () => {
  beforeEach(() => {
    storage.clear();
    installStorage();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('posts wechat stub credentials to /v1/auth/login and stores the token', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({ token: 'tok_wx', openId: 'open_wx', expiresIn: 3600 }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await apiLogin('wechat');

    expect(result).toEqual({ token: 'tok_wx', openId: 'open_wx', expiresIn: 3600 });
    expect(getStoredToken()).toBe('tok_wx');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(`${MVP_API_BASE}/v1/auth/login`);
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({ 'Content-Type': 'application/json' });
    expect(JSON.parse(String(init.body))).toEqual({ platform: 'wechat', code: 'wx-dev-stub' });
  });

  it('posts douyin platform and tt stub code for douyin', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ token: 'tok_tt', openId: 'open_tt', expiresIn: 60 }));
    vi.stubGlobal('fetch', fetchMock);

    await apiLogin('douyin');

    expect(fetchMock.mock.calls[0][0]).toBe(`${MVP_API_BASE}/v1/auth/login`);
    expect(JSON.parse(String((fetchMock.mock.calls[0][1] as RequestInit).body))).toEqual({
      platform: 'douyin',
      code: 'tt-dev-stub',
    });
  });

  it('posts wechat + editor-dev for the editor kind', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ token: 'tok_editor', openId: 'open_editor', expiresIn: 60 }));
    vi.stubGlobal('fetch', fetchMock);

    await apiLogin('editor');

    expect(JSON.parse(String((fetchMock.mock.calls[0][1] as RequestInit).body))).toEqual({
      platform: 'wechat',
      code: 'editor-dev',
    });
  });

  it('throws http_error on login 401 and does not store a token', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ error: 'invalid_body' }, 401));
    vi.stubGlobal('fetch', fetchMock);

    const error = await apiLogin('wechat').catch((err) => err);

    expect(error).toBeInstanceOf(HttpError);
    expect(error.code).toBe('http_error');
    expect(error.status).toBe(401);
    expect(getStoredToken()).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('gets the save with a bearer token and maps payload', async () => {
    const payload = makePayload();
    const fetchMock = vi.fn(async () => jsonResponse({ payload }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await apiGetSave('tok_1');

    expect(result).toEqual(payload);
    expect(fetchMock.mock.calls[0][0]).toBe(`${MVP_API_BASE}/v1/save`);
    expect((fetchMock.mock.calls[0][1] as RequestInit).headers).toEqual({
      Authorization: 'Bearer tok_1',
    });
  });

  it('maps a null cloud payload to null', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ payload: null }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(apiGetSave('tok_1')).resolves.toBeNull();
  });

  it('puts the save body and maps the ok payload', async () => {
    const payload = makePayload();
    const fetchMock = vi.fn(async () => jsonResponse({ payload }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await apiPutSave('tok_1', payload);

    expect(result).toEqual({ ok: true, payload });
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(fetchMock.mock.calls[0][0]).toBe(`${MVP_API_BASE}/v1/save`);
    expect(init.method).toBe('PUT');
    expect(init.headers).toEqual({
      Authorization: 'Bearer tok_1',
      'Content-Type': 'application/json',
    });
    expect(JSON.parse(String(init.body))).toEqual(payload);
  });

  it('turns a 409 into a conflict result with the server payload', async () => {
    const server = makePayload();
    server.updatedAt += 5000;
    const fetchMock = vi.fn(async () =>
      jsonResponse({ error: 'conflict', message: 'updatedAt conflict', payload: server }, 409),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await apiPutSave('tok_1', makePayload());

    expect(result).toEqual({ ok: false, conflict: true, payload: server });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('maps the config version body', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ configVersion: 7, forceUpdate: true }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(apiConfigVersion()).resolves.toEqual({ configVersion: 7, forceUpdate: true });
    expect(fetchMock.mock.calls[0][0]).toBe(`${MVP_API_BASE}/v1/config/version`);
  });

  it('retries network failures inside the request and surfaces network_error', async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    vi.stubGlobal('fetch', fetchMock);

    const error = await apiConfigVersion().catch((err) => err);

    expect(error).toBeInstanceOf(HttpError);
    expect(error.code).toBe('network_error');
    expect(fetchMock).toHaveBeenCalledTimes(DEFAULT_MAX_ATTEMPTS);
  });
});
