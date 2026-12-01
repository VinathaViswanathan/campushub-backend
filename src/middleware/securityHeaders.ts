import type { NextFunction, Request, Response } from 'express';

/**
 * Baseline response headers for a JSON API (OWASP A05: Security Misconfiguration).
 * X-Powered-By is disabled in app.ts.
 */
export function securityHeaders(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff'); // no MIME sniffing of JSON
  res.setHeader('Cache-Control', 'no-store'); // reservations are personal data
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  next();
}
