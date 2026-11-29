import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, type AuthedRequest } from '../middleware/auth.js';
import { sendError } from '../middleware/errors.js';
import { getSave, importGuest, putSave } from '../store/saveStore.js';
import { CloudSavePayloadSchema } from '../types/save.js';

export const saveRouter = Router();

saveRouter.get('/', requireAuth, (req, res) => {
  const { openId } = (req as AuthedRequest).player;
  const payload = getSave(openId);
  res.json({ payload });
});

saveRouter.put('/', requireAuth, (req, res) => {
  const { openId } = (req as AuthedRequest).player;
  const parsed = CloudSavePayloadSchema.safeParse(req.body);
  if (!parsed.success) {
    sendError(res, 400, {
      error: 'invalid_payload',
      message: '拒绝无 version/updatedAt 或 progress 字段不合法的脏包',
      details: parsed.error.flatten(),
    });
    return;
  }
  const incoming = parsed.data;
  // Phase-2: if checksum present, verify against canonical progress JSON (not enforced yet).
  if (incoming.checksum) {
    // reserved hook — do not reject in MVP
  }
  const result = putSave(openId, incoming);
  if (!result.ok) {
    sendError(res, 409, {
      error: 'conflict',
      message: 'updatedAt 冲突：服端副本更新或相同',
      payload: result.server,
    });
    return;
  }
  res.json({ payload: result.payload });
});

const ImportBody = z.object({
  operationId: z.string().regex(/^[A-Za-z0-9-]{1,100}$/),
  backup: CloudSavePayloadSchema,
}).strict();

saveRouter.post('/import-guest', requireAuth, (req, res) => {
  const { openId, platform } = (req as AuthedRequest).player;
  if (platform !== 'account') {
    sendError(res, 403, { error: 'account_required' });
    return;
  }
  const parsed = ImportBody.safeParse(req.body);
  if (!parsed.success) {
    sendError(res, 400, { error: 'invalid_payload' });
    return;
  }
  const { operationId, backup } = parsed.data;
  res.json(importGuest(openId, operationId, backup));
});
