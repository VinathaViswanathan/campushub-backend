import type { NextFunction, Request, Response } from 'express';
import { ForbiddenError, UnauthorizedError } from '../errors/domain.errors';
import * as reservationService from '../services/reservation.service';
import { verifyAccessToken, type AuthUser } from '../services/token.service';

/**
 * Authentication and authorization middleware (OWASP A01: Broken Access Control).
 *
 * - authenticate: requires `Authorization: Bearer <JWT>` and stores the verified user in
 *   res.locals.user. Invalid or expired tokens -> 401.
 * - requireSelfOrStaff / requireReservationOwnerOrStaff: a STUDENT may act only on their own
 *   reservations (prevents IDOR); STAFF and ADMIN may act on anyone's -> otherwise 403.
 * - requireStaff: STAFF or ADMIN only (e.g. confirming reservations) -> otherwise 403.
 *
 * All checks run before the controller, so a forbidden request never reaches the service layer.
 */

const BEARER = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/;

export function getAuthUser(res: Response): AuthUser {
  const user: unknown = res.locals.user;
  if (typeof user !== 'object' || user === null) {
    throw new UnauthorizedError('Authentication required.');
  }
  return user as AuthUser;
}

function isStaff(user: AuthUser): boolean {
  return user.role === 'STAFF' || user.role === 'ADMIN';
}

export function authenticate(req: Request, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  const match = typeof header === 'string' ? BEARER.exec(header) : null;
  if (!match) {
    throw new UnauthorizedError('Missing or malformed Authorization header. Use "Bearer <token>".');
  }
  res.locals.user = verifyAccessToken(match[1]!);
  next();
}

export function requireStaff(_req: Request, res: Response, next: NextFunction): void {
  if (!isStaff(getAuthUser(res))) {
    throw new ForbiddenError('Only staff can perform this action.');
  }
  next();
}

/**
 * Compares the user id a request targets (body or path) with the caller. A missing or blank
 * id is left for the validator to reject with 400, so validation errors stay precise.
 */
export function requireSelfOrStaff(getTargetUserId: (req: Request) => unknown) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const user = getAuthUser(res);
    const target = getTargetUserId(req);
    if (typeof target === 'string' && target.trim() !== '' && target !== user.id && !isStaff(user)) {
      throw new ForbiddenError('You can only access your own reservations.');
    }
    next();
  };
}

/** Loads the reservation's owner and requires it to be the caller (unless staff). */
export async function requireReservationOwnerOrStaff(req: Request, res: Response, next: NextFunction): Promise<void> {
  const user = getAuthUser(res);
  if (!isStaff(user)) {
    const ownerId = await reservationService.getReservationOwner(String(req.params.id ?? ''));
    if (ownerId !== user.id) {
      throw new ForbiddenError('You can only change your own reservations.');
    }
  }
  next();
}
