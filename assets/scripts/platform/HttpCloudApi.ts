/**
 * MVP 云存档 HTTP：对齐 hero-camp-server :8787
 * POST /v1/auth/login · GET/PUT /v1/save · GET /v1/config/version
 * 超时、重试与错误码统一由 HttpClient 处理。
 */
import { HttpClient, createHttpClient } from './HttpClient';
import { CloudSavePayload, ConfigVersionResult, PlatformKind, SAVE_STORAGE_KEY } from './PlatformTypes';

export const MVP_API_BASE = 'http://127.0.0.1:8787';
const TOKEN_KEY = 'hero_camp_match3_token_v1';

const http: HttpClient = createHttpClient({ baseUrl: MVP_API_BASE });

export interface AuthLoginResult {
  token: string;
  openId: string;
  expiresIn: number;
}

export function getStoredToken(): string | null {
  if (typeof localStorage === 'undefined') {
    return null;
  }
  return localStorage.getItem(TOKEN_KEY);
}

export function storeToken(token: string): void {
  if (typeof localStorage === 'undefined') {
    return;
  }
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken(): void {
  if (typeof localStorage === 'undefined') {
    return;
  }
  localStorage.removeItem(TOKEN_KEY);
}

/** 编辑器没有真实 jscode：用 wechat + 固定 code 打通 stub 登录。 */
export function loginPlatformForApi(kind: PlatformKind): 'wechat' | 'douyin' {
  return kind === 'douyin' ? 'douyin' : 'wechat';
}

export function loginCodeForApi(kind: PlatformKind): string {
  if (kind === 'editor') {
    return 'editor-dev';
  }
  if (kind === 'douyin') {
    return 'tt-dev-stub';
  }
  return 'wx-dev-stub';
}

export async function apiLogin(kind: PlatformKind): Promise<AuthLoginResult> {
  const res = await http.request<AuthLoginResult>('/v1/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      platform: loginPlatformForApi(kind),
      code: loginCodeForApi(kind),
    }),
  });
  const data = res.data;
  if (!data?.token) {
    throw new Error('login missing token');
  }
  storeToken(data.token);
  return data;
}

export async function apiGetSave(token: string): Promise<CloudSavePayload | null> {
  const res = await http.request<{ payload: CloudSavePayload | null }>('/v1/save', {
    headers: { Authorization: `Bearer ${token}` },
  });
  return res.data.payload ?? null;
}

/**
 * PUT 存档。409 时返回服端 payload，调用方应覆盖本地。
 */
export async function apiPutSave(
  token: string,
  payload: CloudSavePayload,
): Promise<{ ok: true; payload: CloudSavePayload } | { ok: false; conflict: true; payload: CloudSavePayload }> {
  const res = await http.request<{ payload: CloudSavePayload }>('/v1/save', {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
    acceptStatus: [409],
  });
  if (res.status === 409) {
    return { ok: false, conflict: true, payload: res.data.payload };
  }
  return { ok: true, payload: res.data.payload };
}

export async function apiConfigVersion(): Promise<ConfigVersionResult> {
  const res = await http.request<ConfigVersionResult>('/v1/config/version');
  return res.data;
}

export function writeLocalSaveMirror(payload: CloudSavePayload): void {
  if (typeof localStorage === 'undefined') {
    return;
  }
  localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(payload));
}

export function readLocalSaveMirror(): CloudSavePayload | null {
  if (typeof localStorage === 'undefined') {
    return null;
  }
  const raw = localStorage.getItem(SAVE_STORAGE_KEY);
  if (!raw) {
    return null;
  }
  try {
    return JSON.parse(raw) as CloudSavePayload;
  } catch {
    return null;
  }
}

export type { ConfigVersionResult };
