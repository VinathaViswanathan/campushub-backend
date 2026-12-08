import type { Request, Response } from 'express';
import type { AccessToken } from '../../shared/api-types';
import { config } from '../config';
import { ForbiddenError } from '../errors/domain.errors';
import { signAccessToken } from '../services/token.service';
import { parseDevLogin } from '../validators/auth.validator';

/**
 * POST /auth/dev-login -> 200 | 400 | 403. Mounted only when config.authDevLogin is true.
 * With `studentOnly` (production demo mode) STAFF/ADMIN tokens are refused, so a public demo can
 * never hand out elevated access.
 */
export function devLoginHandler(studentOnly: boolean) {
  return (req: Request, res: Response): void => {
    const { userId, role } = parseDevLogin(req.body);
    if (studentOnly && role !== 'STUDENT') {
      throw new ForbiddenError('Only STUDENT tokens are issued in production demo mode.');
    }
    res.status(200).json(issueToken(userId, role));
  };
}

function issueToken(userId: string, role: AccessToken['role']): AccessToken {
  return {
    token: signAccessToken({ id: userId, role }),
    tokenType: 'Bearer',
    expiresIn: config.jwtTtlSeconds,
    userId,
    role,
  };
}
