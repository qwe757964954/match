/**
 * MVP 云存档 HTTP：对齐 hero-camp-server :8787
 * POST /v1/auth/login · GET/PUT /v1/save · GET /v1/config/version
 */
import { CloudSavePayload, ConfigVersionResult, PlatformKind, SAVE_STORAGE_KEY } from './PlatformTypes';

export const MVP_API_BASE = 'http://127.0.0.1:8787';
const TOKEN_KEY = 'hero_camp_match3_token_v1';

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
  const res = await fetch(`${MVP_API_BASE}/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      platform: loginPlatformForApi(kind),
      code: loginCodeForApi(kind),
    }),
  });
  if (!res.ok) {
    throw new Error(`login failed HTTP ${res.status}`);
  }
  const data = (await res.json()) as AuthLoginResult;
  if (!data?.token) {
    throw new Error('login missing token');
  }
  storeToken(data.token);
  return data;
}

export async function apiGetSave(token: string): Promise<CloudSavePayload | null> {
  const res = await fetch(`${MVP_API_BASE}/v1/save`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    throw new Error(`get save failed HTTP ${res.status}`);
  }
  const data = (await res.json()) as { payload: CloudSavePayload | null };
  return data.payload ?? null;
}

/**
 * PUT 存档。409 时返回服端 payload，调用方应覆盖本地。
 */
export async function apiPutSave(
  token: string,
  payload: CloudSavePayload,
): Promise<{ ok: true; payload: CloudSavePayload } | { ok: false; conflict: true; payload: CloudSavePayload }> {
  const res = await fetch(`${MVP_API_BASE}/v1/save`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  if (res.status === 409) {
    const data = (await res.json()) as { payload: CloudSavePayload };
    return { ok: false, conflict: true, payload: data.payload };
  }
  if (!res.ok) {
    throw new Error(`put save failed HTTP ${res.status}`);
  }
  const data = (await res.json()) as { payload: CloudSavePayload };
  return { ok: true, payload: data.payload };
}

export async function apiConfigVersion(): Promise<ConfigVersionResult> {
  const res = await fetch(`${MVP_API_BASE}/v1/config/version`);
  if (!res.ok) {
    throw new Error(`config version failed HTTP ${res.status}`);
  }
  return (await res.json()) as ConfigVersionResult;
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
