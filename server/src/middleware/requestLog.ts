import type { Request, Response, NextFunction } from 'express';

/** Simple access log: METHOD path → status (ms). */
export function requestLog(req: Request, res: Response, next: NextFunction): void {
  const started = Date.now();
  res.on('finish', () => {
    const ms = Date.now() - started;
    console.log(`${req.method} ${req.originalUrl || req.url} ${res.statusCode} ${ms}ms`);
  });
  next();
}
