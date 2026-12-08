import mongoose from 'mongoose';
import type { HealthStatus } from '../../shared/api-types';

/** Liveness and readiness for GET /health: the process is up, and is the database connected? */

const startedAt = Date.now();

/** Mongoose readyState: 0 disconnected, 1 connected, 2 connecting, 3 disconnecting. */
export function getHealth(readyState: number = mongoose.connection.readyState): HealthStatus {
  return {
    status: readyState === 1 ? 'ok' : 'degraded',
    database: readyState === 1 ? 'connected' : 'disconnected',
    uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
  };
}
