import type { NextFunction, Request, Response } from 'express';

/**
 * Input sanitization (OWASP A03: Injection), defense in depth behind the validators.
 *
 * Recursively removes keys that MongoDB or JavaScript would treat as code rather than data:
 *   - keys containing "$" (query operators such as $ne, $gt, $where) or "." (path traversal)
 *   - __proto__, constructor, prototype (prototype pollution)
 * from req.body and req.query, and caps nesting depth. The validators then reject whatever
 * is left in the wrong shape, e.g. {"userId": {"$ne": null}} -> {"userId": {}} -> 400.
 *
 * Written in-house because express-mongo-sanitize reassigns req.query, which Express 5 makes
 * a read-only getter; here the sanitized query is installed with Object.defineProperty.
 * Route params are always plain strings and are validated per route.
 */

const POLLUTION_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const MAX_DEPTH = 10;

export function isUnsafeKey(key: string): boolean {
  return key.includes('$') || key.includes('.') || POLLUTION_KEYS.has(key);
}

/** Returns a sanitized copy; anything nested deeper than MAX_DEPTH is dropped. */
export function stripUnsafeKeys(value: unknown, depth = 0): unknown {
  if (depth > MAX_DEPTH) return undefined;
  if (Array.isArray(value)) {
    return value.map((item) => stripUnsafeKeys(item, depth + 1));
  }
  if (typeof value === 'object' && value !== null) {
    const clean: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      if (!isUnsafeKey(key)) clean[key] = stripUnsafeKeys(item, depth + 1);
    }
    return clean;
  }
  return value;
}

export function sanitizeRequest(req: Request, _res: Response, next: NextFunction): void {
  if (req.body !== undefined) {
    req.body = stripUnsafeKeys(req.body);
  }
  Object.defineProperty(req, 'query', {
    value: stripUnsafeKeys(req.query),
    writable: true,
    configurable: true,
    enumerable: true,
  });
  next();
}
