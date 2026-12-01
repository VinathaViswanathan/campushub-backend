import type { DevLoginRequest, UserRole } from '../../shared/api-types';
import { isUserRole, isValidUserId } from '../services/token.service';
import { asRecord, failValidation, readNonEmptyString, rejectUnknownKeys } from './common';

const DEV_LOGIN_FIELDS = ['userId', 'role'] as const;

/** POST /auth/dev-login body: { userId, role? } with role defaulting to STUDENT. */
export function parseDevLogin(body: unknown): Required<DevLoginRequest> {
  const src = asRecord(body);
  const errors: string[] = [];
  rejectUnknownKeys(src, DEV_LOGIN_FIELDS, [], errors);

  const userId = readNonEmptyString(src, 'userId', errors);
  if (userId !== undefined && !isValidUserId(userId)) {
    errors.push('userId may contain only letters, digits, and . _ @ - (max 64 characters).');
  }
  let role: UserRole = 'STUDENT';
  if (src.role !== undefined) {
    if (isUserRole(src.role)) role = src.role;
    else errors.push('role must be one of STUDENT, STAFF, ADMIN.');
  }

  if (errors.length > 0 || userId === undefined) return failValidation(errors);
  return { userId, role };
}
