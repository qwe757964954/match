import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { sendError } from '../middleware/errors.js';
import { loginAccount, registerAccount, revokeAccountSession } from '../services/accounts.js';
import { LoginCredentials, RegistrationCredentials } from '../services/accountCredentials.js';
import { reserveCredentials } from '../services/credentialLimits.js';
import { loginWithCode } from '../services/auth.js';

const LoginBody = z.object({
  platform: z.enum(['wechat', 'douyin']),
  code: z.string().min(1),
});

export const authRouter = Router();

authRouter.post('/login', async (req, res) => {
  const parsed = LoginBody.safeParse(req.body);
  if (!parsed.success) {
    sendError(res, 400, {
      error: 'invalid_body',
      message: 'platform/code 不合法',
      details: parsed.error.flatten(),
    });
    return;
  }
  const { platform, code } = parsed.data;
  const result = await loginWithCode(platform, code);
  res.json(result);
});

async function accountCredentials(req: Request, res: Response, mode: 'register' | 'login'): Promise<void> {
  const schema = mode === 'register' ? RegistrationCredentials : LoginCredentials;
  const parsed = schema.safeParse(req.body);
  const limit = reserveCredentials(req.ip ?? req.socket.remoteAddress ?? '', parsed.data?.account);
  res.set('Cache-Control', 'no-store');
  if ('retryAfter' in limit) {
    res.set('Retry-After', String(limit.retryAfter));
    sendError(res, 429, { error: 'rate_limited' });
    return;
  }
  if (!parsed.success) {
    sendError(res, 400, { error: 'invalid_credentials_format' });
    return;
  }
  const { account, password } = parsed.data;
  if (mode === 'register') {
    if (!await registerAccount(account, password)) {
      sendError(res, 409, { error: 'account_exists' });
      return;
    }
    limit.accepted();
    res.status(201).json({ ok: true });
    return;
  }
  const identity = await loginAccount(account, password);
  if (!identity) {
    sendError(res, 401, { error: 'invalid_credentials' });
    return;
  }
  limit.accepted();
  res.json({ userId: identity.userId, account: identity.account, token: identity.token });
}

authRouter.post('/account/register', (req, res) => accountCredentials(req, res, 'register'));
authRouter.post('/account/login', (req, res) => accountCredentials(req, res, 'login'));

authRouter.delete('/account/session', (req, res) => {
  const header = req.headers.authorization ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (token.startsWith('acct_')) revokeAccountSession(token);
  res.json({ ok: true });
});
