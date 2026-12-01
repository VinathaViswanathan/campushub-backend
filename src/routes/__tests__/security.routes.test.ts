import { beforeEach, describe, expect, it } from '@jest/globals';
import { Types } from 'mongoose';
import request from 'supertest';
import { createApp } from '../../app';
import { Reservation } from '../../models/Reservation.model';
import { signAccessToken } from '../../services/token.service';
import { bearer, createResource } from '../../test/factories';

/**
 * Security regression tests, one block per finding in docs/security-audit.md.
 * Every remediation is checked through the real HTTP stack.
 */

const app = createApp();
const API = '/api/v1';
const OWNER = bearer('student-1');
const OTHER = bearer('student-2');
const STAFF = bearer('staff-1', 'STAFF');

let resourceId: string;
const slot = { startTime: '2026-12-01T10:00:00Z', endTime: '2026-12-01T11:00:00Z' };
const bookAs = (auth: string, userId: string) =>
  request(app).post(`${API}/reservations`).set('Authorization', auth).send({ resourceId, userId, ...slot });
const b64 = (value: unknown): string => Buffer.from(JSON.stringify(value)).toString('base64url');

beforeEach(async () => {
  resourceId = (await createResource({ name: 'Robotics Lab', type: 'LAB' })).id;
});

describe('A01/A07 authentication: reservation endpoints require a valid Bearer token', () => {
  const id = new Types.ObjectId().toString();
  it.each<[string, () => request.Test]>([
    ['POST /reservations', () => request(app).post(`${API}/reservations`).send({ resourceId, userId: 'student-1', ...slot })],
    ['GET /reservations/user/:userId', () => request(app).get(`${API}/reservations/user/student-1`)],
    ['PATCH /reservations/:id/cancel', () => request(app).patch(`${API}/reservations/${id}/cancel`)],
    ['PATCH /reservations/:id/confirm', () => request(app).patch(`${API}/reservations/${id}/confirm`)],
  ])('%s without a token -> 401 with WWW-Authenticate', async (_label, send) => {
    const res = await send();
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('UNAUTHORIZED');
    expect(res.headers['www-authenticate']).toBe('Bearer');
  });

  const now = Math.floor(Date.now() / 1000);
  const validPayload = { sub: 'student-1', role: 'STUDENT', iat: now, exp: now + 600 };
  it.each<[string, string]>([
    ['wrong scheme', `Token ${signAccessToken({ id: 'student-1', role: 'STUDENT' })}`],
    ['not a JWT', 'Bearer not-a-token'],
    ['signed with a different secret', `Bearer ${signAccessToken({ id: 'student-1', role: 'STUDENT' }, { secret: 'x'.repeat(40) })}`],
    ['expired', `Bearer ${signAccessToken({ id: 'student-1', role: 'STUDENT' }, { now: now - 7200, ttlSeconds: 60 })}`],
    ['alg "none" (unsigned)', `Bearer ${b64({ alg: 'none', typ: 'JWT' })}.${b64(validPayload)}.unsigned`],
    [
      'payload tampered to escalate the role to STAFF',
      `Bearer ${signAccessToken({ id: 'student-1', role: 'STUDENT' }).split('.')[0]}.${b64({ ...validPayload, role: 'STAFF' })}.${signAccessToken({ id: 'student-1', role: 'STUDENT' }).split('.')[2]}`,
    ],
  ])('rejects a token that is %s -> 401', async (_label, header) => {
    const res = await request(app).get(`${API}/reservations/user/student-1`).set('Authorization', header);
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('UNAUTHORIZED');
  });

  it('keeps the resource catalog public', async () => {
    await request(app).get(`${API}/resources`).expect(200);
  });
});

describe('A01 broken access control: students act only on their own reservations (IDOR)', () => {
  it('another student cannot cancel my reservation -> 403, and it stays PENDING', async () => {
    const { body: mine } = await bookAs(OWNER, 'student-1').expect(201);
    const res = await request(app).patch(`${API}/reservations/${mine.id}/cancel`).set('Authorization', OTHER);
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('FORBIDDEN');
    expect((await Reservation.findById(mine.id))?.status).toBe('PENDING');
  });

  it('another student cannot read my reservation list -> 403', async () => {
    const res = await request(app).get(`${API}/reservations/user/student-1`).set('Authorization', OTHER);
    expect(res.status).toBe(403);
  });

  it('a student cannot book on behalf of someone else -> 403, nothing stored', async () => {
    const res = await bookAs(OTHER, 'student-1');
    expect(res.status).toBe(403);
    expect(await Reservation.countDocuments()).toBe(0);
  });

  it('a student cannot confirm, not even their own reservation -> 403 (staff only)', async () => {
    const { body: mine } = await bookAs(OWNER, 'student-1').expect(201);
    await request(app).patch(`${API}/reservations/${mine.id}/confirm`).set('Authorization', OWNER).expect(403);
  });

  it('staff can read, confirm, and cancel any reservation', async () => {
    const { body: mine } = await bookAs(OWNER, 'student-1').expect(201);
    await request(app).get(`${API}/reservations/user/student-1`).set('Authorization', STAFF).expect(200);
    await request(app).patch(`${API}/reservations/${mine.id}/confirm`).set('Authorization', STAFF).expect(200);
    await request(app).patch(`${API}/reservations/${mine.id}/cancel`).set('Authorization', STAFF).expect(200);
  });

  it('cancelling an unknown reservation is still 404 for its would-be owner', async () => {
    const res = await request(app)
      .patch(`${API}/reservations/${new Types.ObjectId().toString()}/cancel`)
      .set('Authorization', OWNER);
    expect(res.status).toBe(404);
  });
});

describe('A03 injection: operator keys and prototype pollution are stripped before validation', () => {
  it('{"userId": {"$ne": null}} cannot match other users -> 400, nothing stored', async () => {
    const res = await request(app)
      .post(`${API}/reservations`)
      .set('Authorization', OWNER)
      .send({ resourceId, userId: { $ne: null }, ...slot });
    expect(res.status).toBe(400);
    expect(await Reservation.countDocuments()).toBe(0);
  });

  it('a top-level "$where" key is stripped, so it never reaches the database', async () => {
    const res = await request(app)
      .post(`${API}/reservations`)
      .set('Authorization', OWNER)
      .send({ resourceId, userId: 'student-1', ...slot, $where: 'sleep(1000)' });
    expect(res.status).toBe(201);
    expect(Object.keys(res.body)).not.toContain('$where');
  });

  it('a "__proto__" key does not pollute Object.prototype', async () => {
    const res = await request(app)
      .post(`${API}/reservations`)
      .set('Authorization', OWNER)
      .set('Content-Type', 'application/json')
      .send(`{"__proto__": {"polluted": true}, "resourceId": "${resourceId}", "userId": "student-1", "startTime": "${slot.startTime}", "endTime": "${slot.endTime}"}`);
    expect(res.status).toBe(201);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('query keys with operators are ignored: ?type[$ne]=ROOM does not change the filter', async () => {
    const res = await request(app).get(`${API}/resources?type[$ne]=ROOM`).expect(200);
    expect(res.body).toHaveLength(1);
  });

  it('HTTP parameter pollution (?type=ROOM&type=LAB) is rejected -> 400', async () => {
    await request(app).get(`${API}/resources?type=ROOM&type=LAB`).expect(400);
  });

  it('bodies over 10 kB are rejected -> 400, not processed', async () => {
    const res = await request(app)
      .post(`${API}/reservations`)
      .set('Authorization', OWNER)
      .send({ resourceId, userId: 'student-1', ...slot, padding: 'x'.repeat(11_000) });
    expect(res.status).toBe(400);
  });
});

describe('A05 security misconfiguration: response headers', () => {
  it('hides the framework and sets defensive headers', async () => {
    const res = await request(app).get(`${API}/resources`);
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['cache-control']).toBe('no-store');
  });
});

describe('POST /auth/dev-login (development only)', () => {
  it('issues a token that works for the user it names, and only for that user', async () => {
    const res = await request(app).post(`${API}/auth/dev-login`).send({ userId: 'user-456' }).expect(200);
    expect(res.body).toMatchObject({ tokenType: 'Bearer', userId: 'user-456', role: 'STUDENT', expiresIn: 3600 });
    const auth = `Bearer ${res.body.token as string}`;
    await request(app).get(`${API}/reservations/user/user-456`).set('Authorization', auth).expect(200);
    await request(app).get(`${API}/reservations/user/student-1`).set('Authorization', auth).expect(403);
  });

  it('can issue a STAFF token', async () => {
    const res = await request(app).post(`${API}/auth/dev-login`).send({ userId: 'staff-1', role: 'STAFF' }).expect(200);
    expect(res.body.role).toBe('STAFF');
  });

  it.each<[string, Record<string, unknown>]>([
    ['missing userId', {}],
    ['userId with illegal characters', { userId: 'a b/c' }],
    ['unknown role', { userId: 'u1', role: 'ROOT' }],
    ['unknown field', { userId: 'u1', isAdmin: true }],
  ])('rejects %s -> 400', async (_label, payload) => {
    await request(app).post(`${API}/auth/dev-login`).send(payload).expect(400);
  });

  it('does not exist when dev login is disabled (the production setting) -> 404', async () => {
    const production = createApp({ authDevLogin: false });
    await request(production).post(`${API}/auth/dev-login`).send({ userId: 'user-456' }).expect(404);
  });
});
