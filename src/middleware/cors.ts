import type { NextFunction, Request, Response } from 'express';

/**
 * CORS for the deployed frontend (e.g. https://campushub-web.onrender.com calling the API on its
 * own domain). Only origins listed in CLIENT_ORIGIN get CORS headers; others are left to the
 * browser's same-origin policy. Auth uses the Authorization header, not cookies, so credentials
 * are never allowed. Preflight (OPTIONS) requests are answered here with 204.
 */
export function corsMiddleware(allowedOrigins: readonly string[]) {
  const allowed = new Set(allowedOrigins);
  return (req: Request, res: Response, next: NextFunction): void => {
    const origin = req.headers.origin;
    res.setHeader('Vary', 'Origin'); // responses differ by Origin; keep caches from mixing them up
    if (typeof origin === 'string' && allowed.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
      res.setHeader('Access-Control-Max-Age', '600');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  };
}
