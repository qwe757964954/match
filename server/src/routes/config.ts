import { Router } from 'express';
import { config } from '../config.js';

export const configRouter = Router();

configRouter.get('/version', (_req, res) => {
  const body: { configVersion: number; forceUpdate?: boolean } = {
    configVersion: config.configVersion,
  };
  if (config.forceUpdate) {
    body.forceUpdate = true;
  }
  res.json(body);
});
