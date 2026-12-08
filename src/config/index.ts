import dotenv from 'dotenv';

dotenv.config({ quiet: true });

/**
 * Centralized configuration. No other file reads process.env directly.
 */

export interface AppConfig {
  readonly nodeEnv: string;
  readonly port: number;
  readonly mongoUri: string;
  readonly apiPrefix: string;
  /** HMAC secret for access tokens (JWT_SECRET, at least 32 characters). */
  readonly jwtSecret: string;
  /** Access token lifetime in seconds (JWT_TTL_SECONDS, default 3600). */
  readonly jwtTtlSeconds: number;
  /**
   * POST /auth/dev-login is mounted if AUTH_DEV_LOGIN=true and either NODE_ENV is not production,
   * or ALLOW_DEMO_LOGIN_IN_PRODUCTION=true is also set (public demo deployments).
   */
  readonly authDevLogin: boolean;
  /** In production demo mode dev-login issues STUDENT tokens only, never STAFF/ADMIN. */
  readonly devLoginStudentOnly: boolean;
  /** Origins allowed to call the API cross-origin (CLIENT_ORIGIN, comma-separated). Empty = same-origin only. */
  readonly clientOrigins: readonly string[];
}

function requireEnv(name: string): string {
  const value = process.env[name];
  if (value === undefined || value.trim() === '') {
    throw new Error(
      `Missing required environment variable "${name}". Copy .env-example to .env and fill it in.`,
    );
  }
  return value.trim();
}

function parsePort(raw: string | undefined, fallback: number): number {
  if (raw === undefined || raw.trim() === '') {
    return fallback;
  }
  const port = Number(raw);
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new Error(`Invalid PORT value: "${raw}"`);
  }
  return port;
}

function requireSecret(name: string, minLength: number): string {
  const value = requireEnv(name);
  if (value.length < minLength) {
    throw new Error(`${name} must be at least ${minLength} characters long.`);
  }
  return value;
}

function parsePositiveInt(raw: string | undefined, fallback: number, name: string): number {
  if (raw === undefined || raw.trim() === '') return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) throw new Error(`Invalid ${name} value: "${raw}"`);
  return value;
}

/** First of several equivalent variable names that is set (MONGO_URI or MONGODB_URI). */
function requireEnvAlias(names: readonly string[]): string {
  const name = names.find((n) => (process.env[n] ?? '').trim() !== '');
  return requireEnv(name ?? names[0]!);
}

/** "https://a.example, https://b.example/" -> ["https://a.example", "https://b.example"] */
export function parseOrigins(raw: string | undefined): string[] {
  if (raw === undefined || raw.trim() === '') return [];
  return raw.split(',').map((entry) => {
    let url: URL;
    try {
      url = new URL(entry.trim());
    } catch {
      throw new Error(`Invalid CLIENT_ORIGIN entry "${entry.trim()}": expected e.g. https://campushub.example.com`);
    }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') {
      throw new Error(`CLIENT_ORIGIN entries must be http(s) origins, got "${entry.trim()}".`);
    }
    return url.origin;
  });
}

const nodeEnv = process.env.NODE_ENV ?? 'development';
const isProduction = nodeEnv === 'production';

export const config: AppConfig = Object.freeze({
  nodeEnv,
  port: parsePort(process.env.PORT, 3000),
  mongoUri: requireEnvAlias(['MONGO_URI', 'MONGODB_URI']),
  apiPrefix: process.env.API_PREFIX ?? '/api/v1',
  jwtSecret: requireSecret('JWT_SECRET', 32),
  jwtTtlSeconds: parsePositiveInt(process.env.JWT_TTL_SECONDS, 3600, 'JWT_TTL_SECONDS'),
  // In production only with an explicit, separately named opt-in (demo deployments).
  authDevLogin:
    process.env.AUTH_DEV_LOGIN === 'true' &&
    (!isProduction || process.env.ALLOW_DEMO_LOGIN_IN_PRODUCTION === 'true'),
  devLoginStudentOnly: isProduction,
  clientOrigins: parseOrigins(process.env.CLIENT_ORIGIN),
});
