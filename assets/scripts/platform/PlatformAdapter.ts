import {
  CloudSavePayload,
  PlatformAdapter,
  PlatformKind,
  PlatformUser,
  PlayerProgressSnapshot,
  SAVE_STORAGE_KEY,
  SharePayload,
  createDefaultProgress,
} from './PlatformTypes';

abstract class BasePlatformAdapter implements PlatformAdapter {
  abstract readonly kind: PlatformKind;

  abstract login(): Promise<PlatformUser>;

  async loadCloud(): Promise<CloudSavePayload | null> {
    return readLocalSave();
  }

  async saveCloud(payload: CloudSavePayload): Promise<void> {
    writeLocalSave(payload);
  }

  async share(_payload: SharePayload): Promise<boolean> {
    return false;
  }

  getLaunchQuery(): Record<string, string> {
    return {};
  }
}

function readLocalSave(): CloudSavePayload | null {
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

function writeLocalSave(payload: CloudSavePayload): void {
  if (typeof localStorage === 'undefined') {
    return;
  }
  localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(payload));
}

export class WechatPlatformAdapter extends BasePlatformAdapter {
  readonly kind: PlatformKind = 'wechat';

  async login(): Promise<PlatformUser> {
    return { openId: 'wx_stub_open_id', nickName: '微信玩家' };
  }

  async share(payload: SharePayload): Promise<boolean> {
    console.info('[WechatPlatformAdapter] share stub', payload);
    return true;
  }

  getLaunchQuery(): Record<string, string> {
    return parseQuery(globalThis.wx?.getLaunchOptionsSync?.()?.query);
  }
}

export class DouyinPlatformAdapter extends BasePlatformAdapter {
  readonly kind: PlatformKind = 'douyin';

  async login(): Promise<PlatformUser> {
    return { openId: 'tt_stub_open_id', nickName: '抖音玩家' };
  }

  async share(payload: SharePayload): Promise<boolean> {
    console.info('[DouyinPlatformAdapter] share stub', payload);
    return true;
  }

  getLaunchQuery(): Record<string, string> {
    return parseQuery(globalThis.tt?.getLaunchOptionsSync?.()?.query);
  }
}

export class EditorPlatformAdapter extends BasePlatformAdapter {
  readonly kind: PlatformKind = 'editor';

  async login(): Promise<PlatformUser> {
    return { openId: 'editor_local', nickName: 'Editor' };
  }
}

export function detectPlatformAdapter(): PlatformAdapter {
  if (typeof globalThis.wx !== 'undefined') {
    return new WechatPlatformAdapter();
  }
  if (typeof globalThis.tt !== 'undefined') {
    return new DouyinPlatformAdapter();
  }
  return new EditorPlatformAdapter();
}

export async function bootstrapSave(adapter: PlatformAdapter): Promise<CloudSavePayload> {
  const existing = await adapter.loadCloud();
  if (existing) {
    return existing;
  }
  const fresh: CloudSavePayload = {
    version: 1,
    updatedAt: Date.now(),
    progress: createDefaultProgress(),
  };
  await adapter.saveCloud(fresh);
  return fresh;
}

function parseQuery(query: unknown): Record<string, string> {
  if (!query || typeof query !== 'object') {
    return {};
  }
  const out: Record<string, string> = {};
  Object.entries(query as Record<string, unknown>).forEach(([k, v]) => {
    if (typeof v === 'string') {
      out[k] = v;
    }
  });
  return out;
}

declare global {
  // eslint-disable-next-line no-var
  var wx: { getLaunchOptionsSync?: () => { query?: Record<string, string> } } | undefined;
  // eslint-disable-next-line no-var
  var tt: { getLaunchOptionsSync?: () => { query?: Record<string, string> } } | undefined;
}

export {};
