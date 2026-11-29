import { AccountFailure, type AccountFailureCode, type AccountGateway, type AccountIdentity, type ImportResult } from './AccountSession';
import { createHttpClient, HttpError, type HttpRequestOptions } from './HttpClient';
import type { CloudSavePayload } from './PlatformTypes';

export const ACCOUNT_API_BASE = 'http://127.0.0.1:8788';

const failureCodes: ReadonlyMap<string, AccountFailureCode> = new Map([
  ['invalid_credentials', 'credentials'],
  ['account_exists', 'duplicate'],
  ['rate_limited', 'rateLimited'],
  ['invalid_credentials_format', 'invalidInput'],
  ['invalid_token', 'expired'],
  ['missing_bearer_token', 'expired'],
  ['conflict', 'saveConflict'],
  ['not_found', 'unavailable'],
]);

export function createAccountGateway(baseUrl = ACCOUNT_API_BASE): AccountGateway {
  const http = createHttpClient({ baseUrl, maxAttempts: 1 });

  async function request<T>(path: string, options: HttpRequestOptions = {}, token?: string): Promise<T> {
    try {
      const headers = { ...options.headers };
      if (token) headers.Authorization = `Bearer ${token}`;
      if (options.body) headers['Content-Type'] = 'application/json';
      return (await http.request<T>(path, { ...options, headers })).data;
    } catch (error) {
      if (error instanceof HttpError) {
        const wireCode = (error.body as { error?: string } | null)?.error;
        const mapped = wireCode ? failureCodes.get(wireCode) : undefined;
        if (mapped) throw new AccountFailure(mapped);
        if (error.code === 'timeout' || error.code === 'network_error') throw new AccountFailure('network');
      }
      throw new AccountFailure('invalidResponse');
    }
  }

  return {
    async register(credentials) {
      const result = await request<{ ok?: boolean }>('/v1/auth/account/register', { method: 'POST', body: JSON.stringify(credentials) });
      if (result?.ok !== true) throw new AccountFailure('invalidResponse');
    },
    login(credentials) {
      return request<AccountIdentity>('/v1/auth/account/login', { method: 'POST', body: JSON.stringify(credentials) });
    },
    async load(token) {
      const result = await request<{ payload: CloudSavePayload | null }>('/v1/save', {}, token);
      if (result?.payload === null) return null;
      if (!result?.payload?.progress) throw new AccountFailure('invalidResponse');
      return result.payload;
    },
    async save(token, payload) {
      const result = await request<{ payload: CloudSavePayload }>('/v1/save', { method: 'PUT', body: JSON.stringify(payload) }, token);
      if (!result?.payload?.progress) throw new AccountFailure('invalidResponse');
      return result.payload;
    },
    async revoke(token) {
      const result = await request<{ ok?: boolean }>('/v1/auth/account/session', { method: 'DELETE' }, token);
      if (result?.ok !== true) throw new AccountFailure('invalidResponse');
    },
    importGuest(token, operationId, backup) {
      return request<ImportResult>('/v1/save/import-guest', { method: 'POST', body: JSON.stringify({ operationId, backup }) }, token);
    },
  };
}
