import {
  apiConfigVersion,
  apiGetSave,
  apiLogin,
  apiPutSave,
  clearToken,
  getStoredToken,
  readLocalSaveMirror,
  writeLocalSaveMirror,
} from './HttpCloudApi';
import {
  CloudSavePayload,
  ConfigVersionResult,
  PlatformAdapter,
  PlatformKind,
  PlatformUser,
  SharePayload,
  createDefaultProgress,
} from './PlatformTypes';

abstract class BasePlatformAdapter implements PlatformAdapter {
  abstract readonly kind: PlatformKind;

  abstract login(): Promise<PlatformUser>;

  /** 优先云端；失败/无网回落本地，不挡预览。 */
  async loadCloud(): Promise<CloudSavePayload | null> {
    const token = getStoredToken();
    if (token) {
      try {
        const remote = await apiGetSave(token);
        if (remote) {
          writeLocalSaveMirror(remote);
          return remote;
        }
      } catch (err) {
        console.warn('[PlatformAdapter] loadCloud remote failed, use local', err);
      }
    }
    return readLocalSaveMirror();
  }

  /**
   * 先写本地，再 PUT 云端。
   * 409：吃服端 payload 覆盖本地（产品口径）。
   */
  async saveCloud(payload: CloudSavePayload): Promise<void> {
    writeLocalSaveMirror(payload);
    const token = getStoredToken();
    if (!token) {
      return;
    }
    try {
      const result = await apiPutSave(token, payload);
      if (!result.ok && result.conflict) {
        writeLocalSaveMirror(result.payload);
        console.info('[PlatformAdapter] save conflict 409, took server payload');
      }
    } catch (err) {
      console.warn('[PlatformAdapter] saveCloud remote failed, local kept', err);
    }
  }

  async share(_payload: SharePayload): Promise<boolean> {
    return false;
  }

  getLaunchQuery(): Record<string, string> {
    return {};
  }

  async fetchConfigVersion(): Promise<ConfigVersionResult | null> {
    try {
      return await apiConfigVersion();
    } catch (err) {
      console.warn('[PlatformAdapter] config/version failed', err);
      return null;
    }
  }
}

async function loginRemoteThenLocal(
  kind: PlatformKind,
  localUser: PlatformUser,
): Promise<PlatformUser> {
  try {
    const auth = await apiLogin(kind);
    return { ...localUser, openId: auth.openId || localUser.openId };
  } catch (err) {
    console.warn('[PlatformAdapter] login remote failed, keep stub user', err);
    clearToken();
    return localUser;
  }
}

export class WechatPlatformAdapter extends BasePlatformAdapter {
  readonly kind: PlatformKind = 'wechat';

  async login(): Promise<PlatformUser> {
    return loginRemoteThenLocal(this.kind, {
      openId: 'wx_stub_open_id',
      nickName: '微信玩家',
    });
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
    return loginRemoteThenLocal(this.kind, {
      openId: 'tt_stub_open_id',
      nickName: '抖音玩家',
    });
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
    return loginRemoteThenLocal(this.kind, {
      openId: 'editor_local',
      nickName: 'Editor',
    });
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

export { MVP_API_BASE } from './HttpCloudApi';
