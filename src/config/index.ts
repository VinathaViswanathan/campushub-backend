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
  /** POST /auth/dev-login is mounted only if AUTH_DEV_LOGIN=true and NODE_ENV is not production. */
  readonly authDevLogin: boolean;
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

const nodeEnv = process.env.NODE_ENV ?? 'development';

export const config: AppConfig = Object.freeze({
  nodeEnv,
  port: parsePort(process.env.PORT, 3000),
  mongoUri: requireEnv('MONGO_URI'),
  apiPrefix: process.env.API_PREFIX ?? '/api/v1',
  jwtSecret: requireSecret('JWT_SECRET', 32),
  jwtTtlSeconds: parsePositiveInt(process.env.JWT_TTL_SECONDS, 3600, 'JWT_TTL_SECONDS'),
  // Never in production, even if the flag is set by mistake.
  authDevLogin: process.env.AUTH_DEV_LOGIN === 'true' && nodeEnv !== 'production',
});
