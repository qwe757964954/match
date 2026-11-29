import { createHash } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import type { AuthTokenClaims, Platform } from '../types/save.js';

export interface LoginResult {
  token: string;
  openId: string;
  expiresIn: number;
}

/**
 * MVP: derive a stable fake openId from platform+code.
 * When WECHAT / DOUYIN secrets are set, call real code2session (TODO hook below).
 */
export async function loginWithCode(platform: Platform, code: string): Promise<LoginResult> {
  const openId = await resolveOpenId(platform, code);
  const expiresIn = config.tokenTtlSeconds;
  const token = jwt.sign(
    { openId, platform } satisfies AuthTokenClaims,
    config.jwtSecret,
    { expiresIn },
  );
  return { token, openId, expiresIn };
}

async function resolveOpenId(platform: Platform, code: string): Promise<string> {
  if (platform === 'wechat' && config.wechat.appId && config.wechat.secret) {
    // TODO: POST https://api.weixin.qq.com/sns/jscode2session
    // For now still stub so local curl works without real codes.
    console.warn('[auth] WECHAT_APPID/SECRET set but code2session not wired; using stub openId');
  }
  if (platform === 'douyin' && config.douyin.appId && config.douyin.secret) {
    // TODO: Douyin code2session endpoint when wiring production
    console.warn('[auth] DOUYIN_APPID/SECRET set but code2session not wired; using stub openId');
  }
  const digest = createHash('sha256').update(`${platform}:${code}`).digest('hex').slice(0, 24);
  const prefix = platform === 'wechat' ? 'wx' : 'tt';
  return `${prefix}_${digest}`;
}

export function verifyToken(token: string): AuthTokenClaims {
  const decoded = jwt.verify(token, config.jwtSecret);
  if (typeof decoded !== 'object' || decoded === null) {
    throw new Error('invalid token payload');
  }
  const openId = (decoded as { openId?: unknown }).openId;
  const platform = (decoded as { platform?: unknown }).platform;
  if (typeof openId !== 'string' || (platform !== 'wechat' && platform !== 'douyin')) {
    throw new Error('invalid token claims');
  }
  const prefix = platform === 'wechat' ? 'wx' : 'tt';
  if (!new RegExp(`^${prefix}_[a-f0-9]{24}$`).test(openId)) throw new Error('invalid platform identity');
  return { openId, platform };
}
