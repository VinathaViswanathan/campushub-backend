import { afterEach, describe, expect, it, jest } from '@jest/globals';
import request from 'supertest';
import { createApp } from '../../app';
import * as healthService from '../../services/health.service';

/** Production-deployment behavior: health checks, CORS for the hosted frontend, demo login. */

const API = '/api/v1';
const WEB = 'https://campushub-web.example.com';

afterEach(() => {
  jest.restoreAllMocks();
});

describe('GET /health', () => {
  it('200 when healthy (public, no token)', async () => {
    jest.spyOn(healthService, 'getHealth').mockReturnValue({ status: 'ok', database: 'connected', uptimeSeconds: 5 });
    const res = await request(createApp()).get(`${API}/health`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', database: 'connected', uptimeSeconds: 5 });
  });

  it('503 when the database is disconnected', async () => {
    jest.spyOn(healthService, 'getHealth').mockReturnValue({ status: 'degraded', database: 'disconnected', uptimeSeconds: 5 });
    const res = await request(createApp()).get(`${API}/health`);
    expect(res.status).toBe(503);
    expect(res.body.database).toBe('disconnected');
  });
});

describe('CORS', () => {
  const app = createApp({ clientOrigins: [WEB] });

  it('allows the configured frontend origin', async () => {
    const res = await request(app).get(`${API}/resources`).set('Origin', WEB);
    expect(res.status).toBe(200);
    expect(res.headers['access-control-allow-origin']).toBe(WEB);
    expect(res.headers['access-control-allow-credentials']).toBeUndefined();
    expect(res.headers.vary).toContain('Origin');
  });

  it('answers the preflight for an authenticated booking from the frontend', async () => {
    const res = await request(app)
      .options(`${API}/reservations`)
      .set('Origin', WEB)
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'authorization,content-type');
    expect(res.status).toBe(204);
    expect(res.headers['access-control-allow-origin']).toBe(WEB);
    expect(res.headers['access-control-allow-headers']).toBe('Authorization, Content-Type');
    expect(res.headers['access-control-allow-methods']).toContain('POST');
  });

  it.each(['https://evil.example.com', 'https://campushub-web.example.com.evil.com', 'null'])(
    'sends no CORS headers to an unlisted origin %p',
    async (origin) => {
      const res = await request(app).get(`${API}/resources`).set('Origin', origin);
      expect(res.headers['access-control-allow-origin']).toBeUndefined();
    },
  );

  it('sends no CORS headers when no origins are configured (same-origin deployment)', async () => {
    const res = await request(createApp({ clientOrigins: [] })).get(`${API}/resources`).set('Origin', WEB);
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });
});

describe('dev-login in production demo mode', () => {
  const demo = createApp({ authDevLogin: true, devLoginStudentOnly: true });

  it('issues STUDENT tokens', async () => {
    const res = await request(demo).post(`${API}/auth/dev-login`).send({ userId: 'visitor-1' });
    expect(res.status).toBe(200);
    expect(res.body.role).toBe('STUDENT');
  });

  it.each(['STAFF', 'ADMIN'])('refuses %s tokens -> 403', async (role) => {
    const res = await request(demo).post(`${API}/auth/dev-login`).send({ userId: 'visitor-1', role });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('FORBIDDEN');
  });
});
