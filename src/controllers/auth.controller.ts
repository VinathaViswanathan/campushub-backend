import type { Request, Response } from 'express';
import type { AccessToken } from '../../shared/api-types';
import { config } from '../config';
import { signAccessToken } from '../services/token.service';
import { parseDevLogin } from '../validators/auth.validator';

/** POST /auth/dev-login -> 200 | 400. Mounted only when config.authDevLogin is true. */
export function devLogin(req: Request, res: Response): void {
  const { userId, role } = parseDevLogin(req.body);
  const body: AccessToken = {
    token: signAccessToken({ id: userId, role }),
    tokenType: 'Bearer',
    expiresIn: config.jwtTtlSeconds,
    userId,
    role,
  };
  res.status(200).json(body);
}
