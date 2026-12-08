import { describe, expect, it } from '@jest/globals';
import { ValidationError } from '../../errors/domain.errors';
import { parseCreateReservation } from '../reservation.validator';

/**
 * Regression test for the eslint-plugin-security `detect-unsafe-regex` warning on the date-time
 * pattern in validators/common.ts: it has no nested quantifiers, so matching time stays linear
 * even for adversarial input (see docs/security-audit.md).
 */
describe('date-time validation is not vulnerable to ReDoS', () => {
  it('rejects a 1,000,000-character adversarial timestamp in well under a second', () => {
    const evil = `2026-12-01T10:00:00.${'1'.repeat(1_000_000)}!`;
    const started = Date.now();
    expect(() =>
      parseCreateReservation({ resourceId: 'r', userId: 'u', startTime: evil, endTime: evil }),
    ).toThrow(ValidationError);
    expect(Date.now() - started).toBeLessThan(500);
  });
});
