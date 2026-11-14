import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_MAX_ATTEMPTS,
  HttpClient,
  HttpError,
} from '../../assets/scripts/platform/HttpClient';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function client(overrides: Partial<ConstructorParameters<typeof HttpClient>[0]> = {}): HttpClient {
  return new HttpClient({
    baseUrl: 'http://127.0.0.1:8787',
    retryDelayMs: 0,
    ...overrides,
  });
}

describe('HttpClient', () => {
  it('joins baseUrl and parses JSON on success', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ ok: true }));
    const http = client({ fetchImpl: fetchMock as unknown as typeof fetch });

    const res = await http.request<{ ok: boolean }>('/v1/ping');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe('http://127.0.0.1:8787/v1/ping');
    expect((fetchMock.mock.calls[0][1] as RequestInit).method).toBe('GET');
    expect(res.status).toBe(200);
    expect(res.ok).toBe(true);
    expect(res.data).toEqual({ ok: true });
  });

  it('throws timeout when a request exceeds the configured timeout', async () => {
    const fetchMock = vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
        }),
    );
    const http = client({
      timeoutMs: 40,
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    await expect(http.request('/v1/slow')).rejects.toMatchObject({
      name: 'HttpError',
      code: 'timeout',
    });
  });

  it('retries network failures and returns the later success', async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(jsonResponse({ ok: true }));
    const http = client({ fetchImpl: fetchMock as unknown as typeof fetch });

    const res = await http.request<{ ok: boolean }>('/v1/flaky');

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(res.data).toEqual({ ok: true });
  });

  it('stops retrying and throws network_error after the last attempt', async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    const http = client({
      maxAttempts: DEFAULT_MAX_ATTEMPTS,
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    await expect(http.request('/v1/down')).rejects.toMatchObject({
      name: 'HttpError',
      code: 'network_error',
    });
    expect(fetchMock).toHaveBeenCalledTimes(DEFAULT_MAX_ATTEMPTS);
  });

  it('does not retry a 4xx and keeps the status on http_error', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ error: 'bad_token' }, 401));
    const http = client({ fetchImpl: fetchMock as unknown as typeof fetch });

    const error = await http.request('/v1/save').catch((err) => err);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(error).toBeInstanceOf(HttpError);
    expect(error.code).toBe('http_error');
    expect(error.status).toBe(401);
  });

  it('retries 5xx responses and finally wraps them as http_error', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ error: 'boom' }, 503));
    const http = client({ fetchImpl: fetchMock as unknown as typeof fetch });

    const error = await http.request('/v1/save').catch((err) => err);

    expect(fetchMock).toHaveBeenCalledTimes(DEFAULT_MAX_ATTEMPTS);
    expect(error.code).toBe('http_error');
    expect(error.status).toBe(503);
  });

  it('returns accepted non-2xx responses without throwing', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ payload: { version: 1 } }, 409));
    const http = client({ fetchImpl: fetchMock as unknown as typeof fetch });

    const res = await http.request<{ payload: { version: number } }>('/v1/save', {
      method: 'PUT',
      acceptStatus: [409],
    });

    expect(res.status).toBe(409);
    expect(res.ok).toBe(false);
    expect(res.data).toEqual({ payload: { version: 1 } });
  });

  it('wraps malformed JSON in invalid_response', async () => {
    const fetchMock = vi.fn(async () => new Response('not json', { status: 200 }));
    const http = client({ fetchImpl: fetchMock as unknown as typeof fetch });

    await expect(http.request('/v1/broken')).rejects.toMatchObject({
      name: 'HttpError',
      code: 'invalid_response',
    });
  });
});
