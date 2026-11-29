import { requestUuid } from './RequestUuid';
import { UUID_PATTERN } from './WsCodec';
import { createDefaultProgress, type CloudSavePayload, type PlayerProgressSnapshot, type StoredCloudSave } from './PlatformTypes';

export type AccountFailureCode =
  | 'unavailable' | 'credentials' | 'duplicate' | 'rateLimited' | 'invalidInput'
  | 'network' | 'expired' | 'invalidResponse' | 'saveConflict' | 'guestAlreadyImported' | 'storage';

export class AccountFailure extends Error {
  constructor(readonly code: AccountFailureCode) {
    super(code);
  }
}

export interface AccountIdentity {
  userId: string;
  account: string;
  token: string;
}

export interface AccountCredentials {
  account: string;
  password: string;
}

export type ImportResult =
  | { status: 'imported'; save: StoredCloudSave }
  | { status: 'cloudExists'; save: StoredCloudSave };

/** Client-side port. The backend integration owns the wire format and error mapping. */
export interface AccountGateway {
  readonly requiresUuidOperations?: boolean;
  login(credentials: AccountCredentials): Promise<AccountIdentity>;
  register(credentials: AccountCredentials): Promise<void | AccountIdentity>;
  load(token: string): Promise<StoredCloudSave | null>;
  save(token: string, payload: CloudSavePayload): Promise<StoredCloudSave>;
  revoke(token: string): Promise<void>;
  /** Atomically import only if absent. Replays of the same operation return its original outcome. */
  importGuest(token: string, operationId: string, backup: CloudSavePayload, guestId?: string): Promise<ImportResult>;
}

let gateway: AccountGateway | undefined;

/** Call from the platform integration before Main.scene loads. */
export function configureAccountGateway(value: AccountGateway): void {
  gateway = value;
}

export const accountFailureText: Record<AccountFailureCode, string> = {
  unavailable: '账号服务尚未开放，可先本地试玩。',
  credentials: '账号或密码错误，请重新输入。',
  duplicate: '该账号已被注册。',
  rateLimited: '操作过于频繁，请稍后再试。',
  invalidInput: '账号或密码不符合服务端要求。',
  network: '网络连接失败，请重试。',
  expired: '会话已过期，请重新登录。',
  invalidResponse: '账号服务返回异常，请稍后再试。',
  saveConflict: '本机与云端存档尚未对齐，已保留本机进度，暂不覆盖。',
  guestAlreadyImported: '该游客存档已导入其他账号。',
  storage: '本机存储不可用，请检查后重试。',
};

export function accountFailureCode(error: unknown): AccountFailureCode {
  return error instanceof AccountFailure ? error.code : 'invalidResponse';
}

interface SaveStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const GUEST_SAVE_KEY = 'hero_camp_match3_guest_v1';
const GUEST_ID_KEY = 'hero_camp_match3_guest_id_v1';
const BACKUP_KEY = 'hero_camp_match3_guest_backup_v1';

interface GuestBackup {
  save: CloudSavePayload;
  pending?: { userId: string; operationId: string };
  migratedTo?: string;
}

export type AccountLoad =
  | { status: 'ready'; progress: PlayerProgressSnapshot }
  | { status: 'offerImport'; pending: boolean };

export class AccountSession {
  private identity: AccountIdentity | null = null;
  private mode: 'closed' | 'guest' | 'account' = 'closed';
  private generation = 0;
  private dirty: CloudSavePayload | null = null;
  private timer?: ReturnType<typeof setTimeout>;
  private writing: number | null = null;

  constructor(
    private readonly storage: SaveStorage,
    private readonly onSaveError: (code: AccountFailureCode) => void,
    private readonly api: AccountGateway | undefined = gateway,
  ) {}

  get account(): string | null {
    return this.identity?.account ?? null;
  }

  get scope(): number {
    return this.generation;
  }

  get available(): boolean {
    return !!this.api;
  }

  playAsGuest(): PlayerProgressSnapshot {
    if (this.identity) throw new AccountFailure('invalidResponse');
    this.closeProgress();
    const progress = this.progress(this.read(GUEST_SAVE_KEY));
    this.mode = 'guest';
    return progress;
  }

  async register(credentials: AccountCredentials): Promise<AccountLoad | undefined> {
    return this.enterAccount(() => this.service().register(credentials));
  }

  async login(credentials: AccountCredentials): Promise<AccountLoad> {
    const result = await this.enterAccount(() => this.service().login(credentials));
    if (!result) throw new AccountFailure('invalidResponse');
    return result;
  }

  expire(): void {
    if (!this.identity) return;
    this.identity = null;
    this.closeProgress();
    this.onSaveError('expired');
  }

  private async enterAccount(authenticate: () => Promise<void | AccountIdentity>): Promise<AccountLoad | undefined> {
    if (this.identity) throw new AccountFailure('invalidResponse');
    this.backupGuest();
    this.closeProgress();
    const scope = this.generation;
    const identity = await authenticate();
    this.assertCurrent(scope);
    if (!identity) return undefined;
    if (![identity.userId, identity.account, identity.token].every(value => typeof value === 'string' && value.trim())) {
      throw new AccountFailure('invalidResponse');
    }
    this.identity = identity;
    return this.load();
  }

  async load(): Promise<AccountLoad> {
    const identity = this.requireIdentity();
    this.assertNoPendingSave();
    this.closeProgress();
    const scope = this.generation;
    const remote = await this.withSession(scope, () => this.service().load(identity.token));
    const backup = this.read<GuestBackup>(BACKUP_KEY);
    if (backup?.pending?.userId === identity.userId) {
      // Even if the cloud now has a save, only replaying the operation can confirm its outcome.
      return { status: 'offerImport', pending: true };
    }
    if (remote) return this.openAccount(remote);
    if (backup && !backup.migratedTo && !backup.pending) {
      return { status: 'offerImport', pending: false };
    }
    return this.openAccount(null);
  }

  startFresh(): AccountLoad {
    const identity = this.requireIdentity();
    if (this.read<GuestBackup>(BACKUP_KEY)?.pending?.userId === identity.userId) {
      throw new AccountFailure('invalidResponse');
    }
    return this.openAccount(null);
  }

  async importGuest(): Promise<AccountLoad> {
    const identity = this.requireIdentity();
    const scope = this.generation;
    const backup = this.read<GuestBackup>(BACKUP_KEY);
    if (!backup || backup.migratedTo || (backup.pending && backup.pending.userId !== identity.userId)) {
      throw new AccountFailure('invalidResponse');
    }
    const service = this.service();
    const previous = backup.pending;
    const pending = previous && (!service.requiresUuidOperations || UUID_PATTERN.test(previous.operationId))
      ? previous
      : { userId: identity.userId, operationId: requestUuid() };
    const guestId = this.guestId();
    this.write(BACKUP_KEY, { save: backup.save, pending });
    const result = await this.withSession(scope, () => service.importGuest(identity.token, pending.operationId, backup.save, guestId));
    if ((result?.status !== 'imported' && result?.status !== 'cloudExists') || !result.save?.progress) {
      throw new AccountFailure('invalidResponse');
    }
    this.write(BACKUP_KEY, result.status === 'imported'
      ? { save: backup.save, migratedTo: identity.userId }
      : { save: backup.save });
    return this.openAccount(result.save);
  }

  async logout(): Promise<void> {
    const identity = this.requireIdentity();
    this.closeProgress();
    const scope = this.generation;
    await this.withSession(scope, () => this.service().revoke(identity.token));
    this.identity = null;
  }

  saveProgress(scope: number, progress: PlayerProgressSnapshot, immediate = false): void {
    if (scope !== this.generation || this.mode === 'closed') return;
    const payload = { version: 1, updatedAt: Date.now(), progress };
    try {
      if (this.mode === 'guest') {
        this.guestId();
        this.write(GUEST_SAVE_KEY, payload);
        return;
      }
      this.write(this.pendingSaveKey(), payload);
      this.write(this.accountKey(), payload);
    } catch (error) {
      this.onSaveError(accountFailureCode(error));
      return;
    }
    this.dirty = payload;
    clearTimeout(this.timer);
    if (immediate) {
      void this.flush(scope);
    } else {
      this.timer = setTimeout(() => void this.flush(scope), 1200);
    }
  }

  closeProgress(): void {
    this.generation += 1;
    this.mode = 'closed';
    this.dirty = null;
    clearTimeout(this.timer);
  }

  private async flush(scope: number): Promise<void> {
    const payload = this.dirty;
    if (scope !== this.generation || this.writing === scope || !payload || !this.identity) return;
    const token = this.identity.token;
    this.writing = scope;
    this.dirty = null;
    try {
      const saved = await this.service().save(token, payload);
      this.assertCurrent(scope);
      if (!this.dirty) {
        this.write(this.accountKey(), saved);
        this.write(this.pendingSaveKey(), null);
      }
    } catch (error) {
      const code = accountFailureCode(error);
      if (scope === this.generation) {
        if (!this.dirty) this.dirty = payload;
        if (code === 'expired') {
          this.identity = null;
          this.closeProgress();
        }
        this.onSaveError(code);
      }
      return;
    } finally {
      if (this.writing === scope) this.writing = null;
    }
    if (scope === this.generation && this.dirty) void this.flush(scope);
  }

  private async withSession<T>(scope: number, operation: () => Promise<T>): Promise<T> {
    try {
      const value = await operation();
      this.assertCurrent(scope);
      return value;
    } catch (error) {
      this.assertCurrent(scope);
      if (accountFailureCode(error) === 'expired') {
        this.identity = null;
        this.closeProgress();
      }
      throw error;
    }
  }

  private assertCurrent(scope: number): void {
    if (scope !== this.generation) throw new AccountFailure('invalidResponse');
  }

  private openAccount(save: StoredCloudSave | null): AccountLoad {
    this.assertNoPendingSave();
    if (save) this.write(this.accountKey(), save);
    this.mode = 'account';
    return { status: 'ready', progress: this.progress(save) };
  }

  private guestId(): string {
    const existing = this.read<string>(GUEST_ID_KEY);
    if (existing && UUID_PATTERN.test(existing)) return existing;
    const id = requestUuid();
    this.write(GUEST_ID_KEY, id);
    return id;
  }

  private backupGuest(): void {
    const save = this.read<CloudSavePayload>(GUEST_SAVE_KEY);
    const backup = this.read<GuestBackup>(BACKUP_KEY);
    if (save && !backup?.pending && !backup?.migratedTo) this.write(BACKUP_KEY, { save });
  }

  private progress(save: StoredCloudSave | null): PlayerProgressSnapshot {
    return { ...createDefaultProgress(), ...save?.progress };
  }

  private service(): AccountGateway {
    if (!this.api) throw new AccountFailure('unavailable');
    return this.api;
  }

  private requireIdentity(): AccountIdentity {
    if (!this.identity) throw new AccountFailure('expired');
    return this.identity;
  }

  private assertNoPendingSave(): void {
    if (this.read<CloudSavePayload>(this.pendingSaveKey()) !== null) {
      throw new AccountFailure('saveConflict');
    }
  }

  private pendingSaveKey(): string {
    return `hero_camp_match3_account_pending_v1:${encodeURIComponent(this.requireIdentity().userId)}`;
  }

  private accountKey(): string {
    return `hero_camp_match3_account_v1:${encodeURIComponent(this.requireIdentity().userId)}`;
  }

  private read<T>(key: string): T | null {
    try {
      const raw = this.storage.getItem(key);
      return raw === null ? null : JSON.parse(raw) as T;
    } catch {
      throw new AccountFailure('storage');
    }
  }

  private write(key: string, value: unknown): void {
    try {
      this.storage.setItem(key, JSON.stringify(value));
    } catch {
      throw new AccountFailure('storage');
    }
  }
}
