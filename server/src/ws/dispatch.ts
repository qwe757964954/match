import { REQUEST_BODIES, UUID_PATTERN, toUInt64 } from '../../../assets/scripts/platform/WsCodec.js';
import { decodeSave, encodeSave } from '../../../assets/scripts/platform/WsSaveMapping.js';
import { ErrorCode, type Envelope, type ErrorResult } from '../../../assets/scripts/platform/WsSchema.js';
import { config } from '../config.js';
import { LoginCredentials, RegistrationCredentials } from '../services/accountCredentials.js';
import { getAccountSession, loginAccount, registerAndLogin, revokeSessionByDigest } from '../services/accounts.js';
import { reserveCredentials } from '../services/credentialLimits.js';
import { db, transaction } from '../store/database.js';
import { digestOperation, getOperation, recordOperation } from '../store/operations.js';
import { getSave, putSaveInTransaction, writeSave } from '../store/saveStore.js';
import { type CloudSavePayload } from '../types/save.js';

const guestOwner = db.prepare('SELECT user_id FROM guest_imports WHERE guest_id = ?');
const recordGuest = db.prepare('INSERT INTO guest_imports VALUES (?, ?)');
const messages: Partial<Record<ErrorCode, string>> = {
  [ErrorCode.INVALID_BODY]: '无效的消息类型',
  [ErrorCode.INVALID_PAYLOAD]: '请求数据不合法',
  [ErrorCode.MISSING_BEARER_TOKEN]: '请先登录',
  [ErrorCode.INVALID_TOKEN]: '会话无效或已过期',
  [ErrorCode.CONFLICT]: '云端已有更新或相同的存档',
  [ErrorCode.INTERNAL_ERROR]: '内部错误',
  [ErrorCode.USERNAME_TAKEN]: '该账号已被注册',
  [ErrorCode.INVALID_CREDENTIALS]: '账号或密码错误',
  [ErrorCode.TOO_MANY_ATTEMPTS]: '操作过于频繁',
  [ErrorCode.GUEST_ALREADY_IMPORTED]: '该游客存档已导入其他账号',
  [ErrorCode.UNSUPPORTED_PROTOCOL]: '不支持该协议版本',
  [ErrorCode.IDEMPOTENCY_CONFLICT]: '操作编号已被使用',
  [ErrorCode.ALREADY_AUTHENTICATED]: '连接已绑定账号',
};

export function failure(code: ErrorCode, fields?: Omit<ErrorResult, 'code' | 'message'>): Envelope {
  return { error: { code, message: messages[code], ...fields } };
}

function saveResult(save: CloudSavePayload | null): Envelope {
  return { save_result: save ? { save: encodeSave(save) } : {} };
}

interface ConnectionState {
  ip: string;
  token?: string;
  revokedCandidate?: string;
}

export async function dispatch(request: Envelope, state: ConnectionState): Promise<Envelope> {
  const body = REQUEST_BODIES.find(name => request[name] !== undefined);
  if (!body) return failure(ErrorCode.INVALID_BODY);

  const operation = request.operation_id ?? '';
  const mutation = body === 'logout_request' || body === 'put_save_request' || body === 'import_save_request';
  if (!UUID_PATTERN.test(request.request_id ?? '') || (mutation ? !UUID_PATTERN.test(operation) : !!operation)) {
    return failure(ErrorCode.INVALID_PAYLOAD);
  }

  if (body === 'ping') return { pong: { nonce: request.ping!.nonce ?? '' } };
  if (body === 'config_request') {
    return { config_result: { config_version: config.configVersion, force_update: config.forceUpdate || undefined } };
  }

  if (body === 'register_request' || body === 'login_request') {
    if (state.token) return failure(ErrorCode.ALREADY_AUTHENTICATED);
    state.revokedCandidate = undefined;
    const wire = request[body]!;
    const schema = body === 'register_request' ? RegistrationCredentials : LoginCredentials;
    const parsed = schema.safeParse({ account: wire.username, password: wire.password });
    const limit = reserveCredentials(state.ip, parsed.data?.account);
    if ('retryAfter' in limit) return failure(ErrorCode.TOO_MANY_ATTEMPTS, { retry_after_seconds: limit.retryAfter });
    if (!parsed.success) return failure(ErrorCode.INVALID_PAYLOAD);
    const { account, password } = parsed.data;
    const result = await (body === 'register_request' ? registerAndLogin : loginAccount)(account, password);
    if (!result) return failure(body === 'register_request' ? ErrorCode.USERNAME_TAKEN : ErrorCode.INVALID_CREDENTIALS);
    limit.accepted();
    state.token = result.token;
    return { auth_result: {
      token: result.token, user_id: result.userId, username: result.account, expires_at_ms: toUInt64(result.expiresAt),
    } };
  }

  if (body === 'authenticate_request') {
    if (state.token) return failure(ErrorCode.ALREADY_AUTHENTICATED);
    const token = request.authenticate_request!.token ?? '';
    const session = getAccountSession(token);
    state.revokedCandidate = session?.revoked ? token : undefined;
    if (!session || session.revoked || session.expires_at <= Date.now()) return failure(ErrorCode.INVALID_TOKEN);
    state.token = token;
    return { session_result: {
      user_id: session.user_id, username: session.username, expires_at_ms: toUInt64(session.expires_at),
    } };
  }

  const token = state.token ?? (body === 'logout_request' ? state.revokedCandidate : undefined);
  if (!token) return failure(state.revokedCandidate ? ErrorCode.INVALID_TOKEN : ErrorCode.MISSING_BEARER_TOKEN);
  const session = getAccountSession(token);
  if (!session) return failure(ErrorCode.INVALID_TOKEN);
  const operationId = operation.toLowerCase();

  if (body === 'logout_request') {
    return transaction(() => {
      const current = getAccountSession(token);
      if (!current) return failure(ErrorCode.INVALID_TOKEN);
      const receipt = getOperation(current.user_id, operationId);
      if (current.revoked) {
        if (receipt?.kind === 'logout' && receipt.result === JSON.stringify(current.digest)) return { logout_result: {} };
        return failure(ErrorCode.INVALID_TOKEN);
      }
      if (current.expires_at <= Date.now()) return failure(ErrorCode.INVALID_TOKEN);
      if (receipt) return failure(ErrorCode.IDEMPOTENCY_CONFLICT);
      revokeSessionByDigest(current.digest);
      // The session proof is stored with the result, outside the business payload digest.
      recordOperation(current.user_id, operationId, 'logout', digestOperation({}), current.digest);
      return { logout_result: {} };
    });
  }

  if (session.revoked || session.expires_at <= Date.now()) return failure(ErrorCode.INVALID_TOKEN);
  if (body === 'me_request') return { session_result: {
    user_id: session.user_id, username: session.username, expires_at_ms: toUInt64(session.expires_at),
  } };
  if (body === 'get_save_request') return saveResult(getSave(session.user_id));

  const importing = body === 'import_save_request';
  const guestId = importing ? request.import_save_request!.guest_id?.toLowerCase() : undefined;
  if (importing && !UUID_PATTERN.test(guestId ?? '')) return failure(ErrorCode.INVALID_PAYLOAD);
  let incoming: CloudSavePayload;
  let digest: string;
  try {
    incoming = decodeSave(importing ? request.import_save_request!.save : request.put_save_request!.save);
    digest = digestOperation(importing ? { guestId, save: incoming } : incoming);
  } catch {
    return failure(ErrorCode.INVALID_PAYLOAD);
  }
  const kind = importing ? 'import' : 'put';
  return transaction(() => {
    const current = getAccountSession(token);
    if (!current || current.revoked || current.expires_at <= Date.now()) return failure(ErrorCode.INVALID_TOKEN);
    const userId = current.user_id;
    const receipt = getOperation(userId, operationId);
    if (receipt) {
      if (receipt.kind !== kind || receipt.digest !== digest) return failure(ErrorCode.IDEMPOTENCY_CONFLICT);
      return saveResult(JSON.parse(receipt.result) as CloudSavePayload);
    }

    let saved: CloudSavePayload;
    if (importing) {
      const owner = guestOwner.get(guestId!);
      if (owner && owner.user_id !== userId) return failure(ErrorCode.GUEST_ALREADY_IMPORTED);
      const existing = getSave(userId);
      if (existing && !owner) return failure(ErrorCode.CONFLICT, { payload: encodeSave(existing) });
      if (existing) saved = existing;
      else {
        saved = { ...incoming, updatedAt: Date.now() };
        writeSave(userId, saved);
        if (!owner) recordGuest.run(guestId!, userId);
      }
    } else {
      const result = putSaveInTransaction(userId, incoming);
      if (!result.ok) return failure(ErrorCode.CONFLICT, { payload: encodeSave(result.server) });
      saved = result.payload;
    }
    recordOperation(userId, operationId, kind, digest, saved);
    return saveResult(saved);
  });
}
