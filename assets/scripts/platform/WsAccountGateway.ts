import {
  AccountFailure, type AccountCredentials, type AccountFailureCode, type AccountGateway, type AccountIdentity,
} from './AccountSession';
import { requestUuid } from './RequestUuid';
import type { CloudSavePayload, ConfigVersionResult, StoredCloudSave } from './PlatformTypes';
import { fromUInt64 } from './WsCodec';
import { WsBusinessError, WsConnection } from './WsConnection';
import { decodeSave, encodeSave } from './WsSaveMapping';
import { ErrorCode, type Envelope } from './WsSchema';

export const ACCOUNT_WS_URL = 'ws://127.0.0.1:8788/v1/ws';

const failureCodes: Partial<Record<ErrorCode, AccountFailureCode>> = {
  [ErrorCode.INVALID_CREDENTIALS]: 'credentials',
  [ErrorCode.USERNAME_TAKEN]: 'duplicate',
  [ErrorCode.TOO_MANY_ATTEMPTS]: 'rateLimited',
  [ErrorCode.INVALID_PAYLOAD]: 'invalidInput',
  [ErrorCode.INVALID_TOKEN]: 'expired',
  [ErrorCode.MISSING_BEARER_TOKEN]: 'expired',
  [ErrorCode.CONFLICT]: 'saveConflict',
  [ErrorCode.GUEST_ALREADY_IMPORTED]: 'guestAlreadyImported',
  [ErrorCode.NOT_FOUND]: 'unavailable',
};

export class WsAccountGateway implements AccountGateway {
  readonly requiresUuidOperations = true;
  private connection?: WsConnection;
  private token?: string;
  private authenticating?: Promise<void>;
  private logoutOperation?: string;
  private reconnectTimer?: ReturnType<typeof setTimeout>;
  private reconnectAttempt = 0;
  private suspended = false;
  private disposed = false;

  constructor(private readonly url = ACCOUNT_WS_URL, private readonly onExpired = () => {}) {
    globalThis.addEventListener?.('online', this.networkRestored);
  }

  register(credentials: AccountCredentials): Promise<AccountIdentity> {
    return this.establish('register_request', credentials);
  }

  login(credentials: AccountCredentials): Promise<AccountIdentity> {
    return this.establish('login_request', credentials);
  }

  async load(token: string): Promise<StoredCloudSave | null> {
    const result = await this.call(async () => (await this.authenticated(token)).request('get_save_request', {}, 'save_result'), token);
    return result.save_result!.save ? this.readSave(result.save_result!.save) : null;
  }

  async save(token: string, payload: CloudSavePayload): Promise<StoredCloudSave> {
    const operationId = requestUuid();
    const save = encodeSave(payload);
    const result = await this.call(async () => (await this.authenticated(token)).request(
      'put_save_request', { save }, 'save_result', operationId,
    ), token);
    return this.readSave(result.save_result?.save);
  }

  async importGuest(token: string, operationId: string, backup: CloudSavePayload, guestId?: string) {
    try {
      const connection = await this.authenticated(token);
      const result = await connection.request(
        'import_save_request', { guest_id: guestId, save: encodeSave(backup) }, 'save_result', operationId,
      );
      this.readSave(result.save_result?.save);
    } catch (error) {
      if (!(error instanceof WsBusinessError) || error.result.code !== ErrorCode.CONFLICT) {
        const failure = this.failure(error);
        if (failure.code === 'expired' && token && token === this.token) this.clearIdentity();
        else if (!this.connection) this.scheduleReconnect();
        throw failure;
      }
      this.readSave(error.result.payload);
      return { status: 'cloudExists' as const, save: await this.currentSave(token) };
    }
    // A replay returns its original receipt, which can predate another device's writes.
    return { status: 'imported' as const, save: await this.currentSave(token) };
  }

  async revoke(token: string): Promise<void> {
    if (token !== this.token) throw new AccountFailure('expired');
    this.logoutOperation ??= requestUuid();
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = undefined;
    await this.call(async () => {
      const connection = await this.authenticated(token, true);
      return connection.request('logout_request', {}, 'logout_result', this.logoutOperation);
    }, token);
    this.clearIdentity();
  }

  async configVersion(): Promise<ConfigVersionResult> {
    // The config request has no account dependency.
    const response = await this.call(async () => {
      const connection = this.token ? await this.authenticated(this.token) : this.connection ?? this.connect();
      return connection.request('config_request', {}, 'config_result');
    }, this.token);
    const version = response.config_result?.config_version;
    if (version === undefined) throw new AccountFailure('invalidResponse');
    return { configVersion: version, forceUpdate: response.config_result?.force_update };
  }

  suspend(): void {
    this.suspended = true;
    this.stopConnection();
  }

  resume(): void {
    this.suspended = false;
    this.networkRestored();
  }

  dispose(): void {
    this.disposed = true;
    this.clearIdentity();
    globalThis.removeEventListener?.('online', this.networkRestored);
  }

  private async establish(body: 'register_request' | 'login_request', credentials: AccountCredentials): Promise<AccountIdentity> {
    this.clearIdentity();
    const connection = this.connect();
    try {
      const response = await this.call(() => connection.request(body, {
        username: credentials.account, password: credentials.password,
      }, 'auth_result'));
      const result = response.auth_result;
      if (connection !== this.connection || !result?.token || !result.user_id || !result.username) {
        throw new AccountFailure('invalidResponse');
      }
      this.checkExpiry(result.expires_at_ms);
      this.token = result.token;
      this.reconnectAttempt = 0;
      return { token: result.token, userId: result.user_id, account: result.username };
    } catch (error) {
      if (this.connection === connection) this.stopConnection();
      throw error;
    }
  }

  private connect(): WsConnection {
    if (this.suspended || this.disposed) throw new AccountFailure('network');
    const connection = new WsConnection(this.url, () => {
      // Some runtimes can fail a connection synchronously during construction.
      void Promise.resolve().then(() => {
        if (this.connection !== connection) return;
        this.connection = undefined;
        this.authenticating = undefined;
        this.scheduleReconnect();
      });
    });
    this.connection = connection;
    return connection;
  }

  private async authenticated(token: string, logout = false): Promise<WsConnection> {
    if (token !== this.token) throw new AccountFailure('expired');
    if (this.logoutOperation && !logout) throw new AccountFailure('network');
    const existing = this.connection;
    const connection = existing ?? this.connect();
    if (!existing) {
      this.authenticating = connection.request('authenticate_request', { token }, 'session_result')
        .then(response => {
          if (!response.session_result?.user_id || !response.session_result.username) throw new AccountFailure('invalidResponse');
          this.checkExpiry(response.session_result.expires_at_ms);
          this.reconnectAttempt = 0;
        })
        .catch(error => {
          // A revoked token can only replay its original logout on this new socket.
          if (logout && error instanceof WsBusinessError && error.result.code === ErrorCode.INVALID_TOKEN) return;
          if (this.connection === connection) this.stopConnection();
          throw error;
        });
    }
    await this.authenticating;
    if (this.connection !== connection || this.token !== token) throw new AccountFailure('network');
    return connection;
  }

  private readonly networkRestored = (): void => {
    const token = this.token;
    if (!token || this.connection || this.suspended || this.disposed || this.logoutOperation) return;
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = undefined;
    void this.authenticated(token).catch(error => {
      if (token !== this.token) return;
      if (this.failure(error).code === 'expired') {
        this.clearIdentity();
        this.onExpired();
      } else this.scheduleReconnect();
    });
  };

  private scheduleReconnect(): void {
    if (!this.token || this.reconnectTimer || this.suspended || this.disposed || this.logoutOperation) return;
    const seconds = Math.min(30, 2 ** Math.min(this.reconnectAttempt++, 5));
    this.reconnectTimer = setTimeout(this.networkRestored, seconds * 1000 * (0.8 + Math.random() * 0.4));
  }

  private async call(operation: () => Promise<Envelope>, token?: string): Promise<Envelope> {
    try {
      return await operation();
    } catch (error) {
      const failure = this.failure(error);
      if (failure.code === 'expired' && token && token === this.token) this.clearIdentity();
      else if (!this.connection) this.scheduleReconnect();
      throw failure;
    }
  }

  private stopConnection(): void {
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = undefined;
    const previous = this.connection;
    this.connection = undefined;
    this.authenticating = undefined;
    previous?.close();
  }

  private clearIdentity(): void {
    this.token = undefined;
    this.logoutOperation = undefined;
    this.reconnectAttempt = 0;
    this.stopConnection();
  }

  private async currentSave(token: string): Promise<StoredCloudSave> {
    const save = await this.load(token);
    if (!save) throw new AccountFailure('invalidResponse');
    return save;
  }

  private readSave(save: NonNullable<Envelope['save_result']>['save']): StoredCloudSave {
    try { return decodeSave(save); } catch { throw new AccountFailure('invalidResponse'); }
  }

  private checkExpiry(time: NonNullable<Envelope['session_result']>['expires_at_ms']): void {
    try { fromUInt64(time); } catch { throw new AccountFailure('invalidResponse'); }
  }

  private failure(error: unknown): AccountFailure {
    if (error instanceof AccountFailure) return error;
    if (error instanceof WsBusinessError) return new AccountFailure(failureCodes[error.result.code ?? ErrorCode.ERROR_CODE_UNSPECIFIED] ?? 'invalidResponse');
    return new AccountFailure('invalidResponse');
  }
}
