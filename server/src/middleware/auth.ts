import type { Request, Response, NextFunction } from 'express';
import { verifyAccountSession } from '../services/accounts.js';
import { verifyToken } from '../services/auth.js';
import type { PlayerSession } from '../types/player.js';
import { sendError } from './errors.js';

export type { PlayerSession };

export interface AuthedRequest extends Request {
  /** Set by requireAuth after JWT verification. */
  player: PlayerSession;
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    sendError(res, 401, { error: 'missing_bearer_token' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    sendError(res, 401, { error: 'missing_bearer_token' });
    return;
  }
  try {
    if (token.startsWith('acct_')) {
      const openId = verifyAccountSession(token);
      if (!openId) {
        sendError(res, 401, { error: 'invalid_token' });
        return;
      }
      (req as AuthedRequest).player = { openId, platform: 'account' };
      next();
      return;
    }
    const claims = verifyToken(token);
    (req as AuthedRequest).player = {
      openId: claims.openId,
      platform: claims.platform,
    };
    next();
  } catch {
    sendError(res, 401, { error: 'invalid_token' });
  }
}
