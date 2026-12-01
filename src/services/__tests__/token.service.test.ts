import { createHmac } from 'node:crypto';
import { describe, expect, it } from '@jest/globals';
import { UnauthorizedError } from '../../errors/domain.errors';
import { isUserRole, isValidUserId, signAccessToken, verifyAccessToken } from '../token.service';

const b64 = (value: unknown): string => Buffer.from(JSON.stringify(value)).toString('base64url');
const NOW = 1_800_000_000;

describe('signAccessToken / verifyAccessToken', () => {
  it('round-trips the user id and role', () => {
    const token = signAccessToken({ id: 'user-456', role: 'STAFF' }, { now: NOW });
    expect(verifyAccessToken(token, { now: NOW + 10 })).toEqual({ id: 'user-456', role: 'STAFF' });
  });

  it('rejects a token at or after its expiry', () => {
    const token = signAccessToken({ id: 'u1', role: 'STUDENT' }, { now: NOW, ttlSeconds: 60 });
    expect(verifyAccessToken(token, { now: NOW + 59 }).id).toBe('u1');
    expect(() => verifyAccessToken(token, { now: NOW + 60 })).toThrow('expired');
  });

  it.each<[string, string]>([
    ['empty', ''],
    ['two parts', 'a.b'],
    ['an empty part', 'a..c'],
    ['a header that is not JSON', `${Buffer.from('nope').toString('base64url')}.e30.sig`],
    ['a non-HS256 algorithm', `${b64({ alg: 'HS512' })}.${b64({ sub: 'u1' })}.sig`],
    ['a header that is not an object', `${b64('HS256')}.${b64({ sub: 'u1' })}.sig`],
  ])('rejects a token with %s', (_label, token) => {
    expect(() => verifyAccessToken(token, { now: NOW })).toThrow(UnauthorizedError);
  });

  it.each<[string, Record<string, unknown> | string]>([
    ['no sub', { role: 'STUDENT', iat: NOW, exp: NOW + 60 }],
    ['an invalid sub', { sub: 'a b', role: 'STUDENT', iat: NOW, exp: NOW + 60 }],
    ['an unknown role', { sub: 'u1', role: 'ROOT', iat: NOW, exp: NOW + 60 }],
    ['a string exp', { sub: 'u1', role: 'STUDENT', iat: NOW, exp: 'never' }],
    ['a non-object payload', 'just-a-string'],
  ])('rejects a correctly signed token whose claims have %s', (_label, claims) => {
    // Re-sign a forged payload with the real secret to prove claim validation runs after the signature check.
    const [header] = signAccessToken({ id: 'u1', role: 'STUDENT' }, { now: NOW }).split('.');
    const body = `${header}.${b64(claims)}`;
    const sig = createHmac('sha256', process.env.JWT_SECRET ?? '').update(body).digest('base64url');
    expect(() => verifyAccessToken(`${body}.${sig}`, { now: NOW })).toThrow(UnauthorizedError);
  });
});

describe('isValidUserId / isUserRole', () => {
  it.each(['user-456', 'jane.doe@uni.edu', 'a_b-c.d'])('accepts user id %p', (id) => expect(isValidUserId(id)).toBe(true));
  it.each(['', 'has space', 'x'.repeat(65), 'a/b', '$ne'])('rejects user id %p', (id) => expect(isValidUserId(id)).toBe(false));
  it.each(['STUDENT', 'STAFF', 'ADMIN'])('accepts role %p', (role) => expect(isUserRole(role)).toBe(true));
  it.each(['student', 'ROOT', 3, null])('rejects role %p', (role) => expect(isUserRole(role)).toBe(false));
});
