import type { Request, Response } from 'express';
import { getHealth } from '../services/health.service';

/** GET /health -> 200 when the database is connected, 503 otherwise (used by Render and Docker). */
export function health(_req: Request, res: Response): void {
  const status = getHealth();
  res.status(status.status === 'ok' ? 200 : 503).json(status);
}
