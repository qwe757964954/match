import type { Request, Response, NextFunction } from 'express';

/** Canonical API error body. Extra keys (e.g. details) are allowed by callers. */
export interface ApiErrorBody {
  error: string;
  message?: string;
  payload?: unknown;
}

export function sendError(
  res: Response,
  status: number,
  body: ApiErrorBody & Record<string, unknown>,
): void {
  res.status(status).json(body);
}

/** Catch-all for unhandled errors → 500 with unified shape. */
export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (res.headersSent) {
    _next(err);
    return;
  }
  const status = (err as { status?: number } | null)?.status;
  if (status === 400 || status === 413) {
    sendError(res, status, { error: 'invalid_body' });
    return;
  }
  console.error('[api] request failed', err instanceof Error ? err.name : 'unknown');
  sendError(res, 500, { error: 'internal_error' });
}

/** 404 for unmatched routes (optional shell). */
export function notFoundHandler(_req: Request, res: Response): void {
  sendError(res, 404, { error: 'not_found', message: 'route not found' });
}
