import { createHmac, timingSafeEqual } from 'node:crypto';
import type { UserRole } from '../../shared/api-types';
import { config } from '../config';
import { UnauthorizedError } from '../errors/domain.errors';

/**
 * Access tokens: compact JWTs signed with HMAC-SHA256 (HS256) using Node's built-in crypto,
 * so no third-party JWT dependency has to be audited. Verification is strict:
 *   - the algorithm is pinned to HS256 (rejects "alg": "none" and algorithm-confusion tokens)
 *   - the signature is compared in constant time
 *   - `sub`, `role`, `iat`, and `exp` are required and type-checked; expired tokens are rejected
 */

export interface AuthUser {
  id: string;
  role: UserRole;
}

interface TokenOptions {
  secret?: string;
  /** Current time in seconds (tests). */
  now?: number;
}

const ROLES: readonly UserRole[] = ['STUDENT', 'STAFF', 'ADMIN'];
const USER_ID_PATTERN = /^[A-Za-z0-9._@-]{1,64}$/;
const HEADER = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');

const nowSeconds = (): number => Math.floor(Date.now() / 1000);

function hmac(data: string, secret: string): string {
  return createHmac('sha256', secret).update(data).digest('base64url');
}

function decodeJson(part: string): unknown {
  try {
    return JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
  } catch {
    throw new UnauthorizedError('Malformed access token.');
  }
}

export function isValidUserId(value: string): boolean {
  return USER_ID_PATTERN.test(value);
}

export function isUserRole(value: unknown): value is UserRole {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value);
}

export function signAccessToken(user: AuthUser, options: TokenOptions & { ttlSeconds?: number } = {}): string {
  const iat = options.now ?? nowSeconds();
  const payload = { sub: user.id, role: user.role, iat, exp: iat + (options.ttlSeconds ?? config.jwtTtlSeconds) };
  const body = `${HEADER}.${Buffer.from(JSON.stringify(payload)).toString('base64url')}`;
  return `${body}.${hmac(body, options.secret ?? config.jwtSecret)}`;
}

export function verifyAccessToken(token: string, options: TokenOptions = {}): AuthUser {
  const parts = token.split('.');
  if (parts.length !== 3 || parts.some((part) => part === '')) {
    throw new UnauthorizedError('Malformed access token.');
  }
  const [headerPart, payloadPart, signaturePart] = parts as [string, string, string];

  const header = decodeJson(headerPart);
  if (typeof header !== 'object' || header === null || (header as Record<string, unknown>).alg !== 'HS256') {
    throw new UnauthorizedError('Unsupported token algorithm.');
  }

  const expected = Buffer.from(hmac(`${headerPart}.${payloadPart}`, options.secret ?? config.jwtSecret));
  const actual = Buffer.from(signaturePart);
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    throw new UnauthorizedError('Invalid access token signature.');
  }

  const claims = decodeJson(payloadPart);
  if (typeof claims !== 'object' || claims === null) throw new UnauthorizedError('Malformed access token.');
  const { sub, role, iat, exp } = claims as Record<string, unknown>;
  if (typeof sub !== 'string' || !isValidUserId(sub) || !isUserRole(role) || typeof iat !== 'number' || typeof exp !== 'number') {
    throw new UnauthorizedError('Access token is missing required claims.');
  }
  if (exp <= (options.now ?? nowSeconds())) {
    throw new UnauthorizedError('Access token has expired.');
  }
  return { id: sub, role };
}
