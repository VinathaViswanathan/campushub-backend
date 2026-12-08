import { describe, expect, it } from '@jest/globals';
import { getHealth } from '../health.service';

describe('getHealth', () => {
  it('is ok when Mongoose is connected (readyState 1)', () => {
    expect(getHealth(1)).toEqual({ status: 'ok', database: 'connected', uptimeSeconds: expect.any(Number) });
  });

  it.each([0, 2, 3])('is degraded for readyState %p (disconnected, connecting, disconnecting)', (state) => {
    expect(getHealth(state)).toMatchObject({ status: 'degraded', database: 'disconnected' });
  });

  it('reads the live connection state by default', () => {
    expect(['connected', 'disconnected']).toContain(getHealth().database);
  });
});
