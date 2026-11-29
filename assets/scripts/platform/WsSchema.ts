// Generated from protocol/hero_camp_v1.proto by tools/generate-ws-schema.py.
export interface UInt64 { high: number; low: number }
export type WireKind = 'uint32' | 'uint64' | 'bool' | 'string' | 'message';
export type WireField = readonly [name: string, kind: WireKind, target?: string, repeated?: boolean];

export enum ErrorCode {
  ERROR_CODE_UNSPECIFIED = 0,
  INVALID_BODY = 1,
  INVALID_PAYLOAD = 2,
  MISSING_BEARER_TOKEN = 3,
  INVALID_TOKEN = 4,
  CONFLICT = 5,
  INTERNAL_ERROR = 6,
  NOT_FOUND = 7,
  USERNAME_TAKEN = 8,
  INVALID_CREDENTIALS = 9,
  TOO_MANY_ATTEMPTS = 10,
  GUEST_ALREADY_IMPORTED = 11,
  UNSUPPORTED_PROTOCOL = 12,
  IDEMPOTENCY_CONFLICT = 13,
  OPERATION_EXPIRED = 14,
  ALREADY_AUTHENTICATED = 15,
}

export interface Envelope {
  protocol_version?: number;
  request_id?: string;
  operation_id?: string;
  register_request?: RegisterRequest;
  login_request?: LoginRequest;
  authenticate_request?: AuthenticateRequest;
  logout_request?: LogoutRequest;
  me_request?: MeRequest;
  config_request?: ConfigRequest;
  get_save_request?: GetSaveRequest;
  put_save_request?: PutSaveRequest;
  import_save_request?: ImportSaveRequest;
  ping?: Ping;
  auth_result?: AuthResult;
  session_result?: SessionResult;
  logout_result?: LogoutResult;
  config_result?: ConfigResult;
  save_result?: SaveResult;
  pong?: Pong;
  error?: ErrorResult;
}

export interface RegisterRequest {
  username?: string;
  password?: string;
}

export interface LoginRequest {
  username?: string;
  password?: string;
}

export interface AuthenticateRequest {
  token?: string;
}

export type LogoutRequest = Record<string, never>;

export type MeRequest = Record<string, never>;

export type ConfigRequest = Record<string, never>;

export type GetSaveRequest = Record<string, never>;

export interface PutSaveRequest {
  save?: CloudSave;
}

export interface ImportSaveRequest {
  guest_id?: string;
  save?: CloudSave;
}

export interface Ping {
  nonce?: string;
}

export interface Pong {
  nonce?: string;
}

export interface AuthResult {
  token?: string;
  user_id?: string;
  username?: string;
  expires_at_ms?: UInt64;
}

export interface SessionResult {
  user_id?: string;
  username?: string;
  expires_at_ms?: UInt64;
}

export type LogoutResult = Record<string, never>;

export interface ConfigResult {
  config_version?: number;
  force_update?: boolean;
}

export interface SaveResult {
  save?: CloudSave;
}

export interface CloudSave {
  version?: number;
  updated_at_ms?: UInt64;
  progress?: PlayerProgress;
  checksum?: string;
}

export interface PlayerProgress {
  level?: number;
  wood?: number;
  ore?: number;
  mainline_stage?: number;
  unlocked_hero_ids?: string[];
  selected_hero_ids?: string[];
  barracks_level?: number;
  barracks_tutorial_done?: boolean;
  pending_barracks_only?: boolean;
  first_defeat_blacksmith_used?: boolean;
  smith_narrative_seen?: boolean;
  daily_limits_json?: string;
  rune?: number;
  palace_level?: number;
  warehouse_lit?: boolean;
  pending_short_camp?: string;
  pending_barracks_level_up?: boolean;
  frost_lord_blacksmith_used?: boolean;
  frost_enter_seen?: boolean;
}

export interface ErrorResult {
  code?: ErrorCode;
  message?: string;
  payload?: CloudSave;
  retry_after_seconds?: number;
}

export const wireSchema: Record<string, Record<number, WireField>> = {
  Envelope: {
    1: ['protocol_version', 'uint32'],
    2: ['request_id', 'string'],
    3: ['operation_id', 'string'],
    10: ['register_request', 'message', 'RegisterRequest'],
    11: ['login_request', 'message', 'LoginRequest'],
    12: ['authenticate_request', 'message', 'AuthenticateRequest'],
    13: ['logout_request', 'message', 'LogoutRequest'],
    14: ['me_request', 'message', 'MeRequest'],
    15: ['config_request', 'message', 'ConfigRequest'],
    16: ['get_save_request', 'message', 'GetSaveRequest'],
    17: ['put_save_request', 'message', 'PutSaveRequest'],
    18: ['import_save_request', 'message', 'ImportSaveRequest'],
    19: ['ping', 'message', 'Ping'],
    30: ['auth_result', 'message', 'AuthResult'],
    31: ['session_result', 'message', 'SessionResult'],
    32: ['logout_result', 'message', 'LogoutResult'],
    33: ['config_result', 'message', 'ConfigResult'],
    34: ['save_result', 'message', 'SaveResult'],
    35: ['pong', 'message', 'Pong'],
    39: ['error', 'message', 'ErrorResult'],
  },
  RegisterRequest: {
    1: ['username', 'string'],
    2: ['password', 'string'],
  },
  LoginRequest: {
    1: ['username', 'string'],
    2: ['password', 'string'],
  },
  AuthenticateRequest: {
    1: ['token', 'string'],
  },
  LogoutRequest: {
  },
  MeRequest: {
  },
  ConfigRequest: {
  },
  GetSaveRequest: {
  },
  PutSaveRequest: {
    1: ['save', 'message', 'CloudSave'],
  },
  ImportSaveRequest: {
    1: ['guest_id', 'string'],
    2: ['save', 'message', 'CloudSave'],
  },
  Ping: {
    1: ['nonce', 'string'],
  },
  Pong: {
    1: ['nonce', 'string'],
  },
  AuthResult: {
    1: ['token', 'string'],
    2: ['user_id', 'string'],
    3: ['username', 'string'],
    4: ['expires_at_ms', 'uint64'],
  },
  SessionResult: {
    1: ['user_id', 'string'],
    2: ['username', 'string'],
    3: ['expires_at_ms', 'uint64'],
  },
  LogoutResult: {
  },
  ConfigResult: {
    1: ['config_version', 'uint32'],
    2: ['force_update', 'bool'],
  },
  SaveResult: {
    1: ['save', 'message', 'CloudSave'],
  },
  CloudSave: {
    1: ['version', 'uint32'],
    2: ['updated_at_ms', 'uint64'],
    3: ['progress', 'message', 'PlayerProgress'],
    4: ['checksum', 'string'],
  },
  PlayerProgress: {
    1: ['level', 'uint32'],
    2: ['wood', 'uint32'],
    3: ['ore', 'uint32'],
    4: ['mainline_stage', 'uint32'],
    5: ['unlocked_hero_ids', 'string', undefined, true],
    6: ['selected_hero_ids', 'string', undefined, true],
    7: ['barracks_level', 'uint32'],
    8: ['barracks_tutorial_done', 'bool'],
    9: ['pending_barracks_only', 'bool'],
    10: ['first_defeat_blacksmith_used', 'bool'],
    11: ['smith_narrative_seen', 'bool'],
    12: ['daily_limits_json', 'string'],
    13: ['rune', 'uint32'],
    14: ['palace_level', 'uint32'],
    15: ['warehouse_lit', 'bool'],
    16: ['pending_short_camp', 'string'],
    17: ['pending_barracks_level_up', 'bool'],
    18: ['frost_lord_blacksmith_used', 'bool'],
    19: ['frost_enter_seen', 'bool'],
  },
  ErrorResult: {
    1: ['code', 'uint32'],
    2: ['message', 'string'],
    3: ['payload', 'message', 'CloudSave'],
    4: ['retry_after_seconds', 'uint32'],
  },
};
