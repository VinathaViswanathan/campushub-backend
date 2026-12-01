import { expect, type APIRequestContext } from '@playwright/test';
import type { AccessToken, Reservation, Resource } from '../../shared/api-types';
import { to24h } from './campushub.page';
import { E2E_PORTS } from './test-data';

/**
 * Direct API helpers for arranging and checking state. `request` uses the Playwright baseURL
 * (the React dev server), so /api/v1 calls go through the same Vite proxy as the browser.
 */

export async function resetData(request: APIRequestContext): Promise<void> {
  const response = await request.post(`http://localhost:${E2E_PORTS.control}/reset`);
  expect(response.status(), 'E2E data reset').toBe(204);
}

/** Signs in as a user through the dev-login endpoint and returns an Authorization header. */
async function authHeaderFor(request: APIRequestContext, userId: string): Promise<Record<string, string>> {
  const response = await request.post('/api/v1/auth/dev-login', { data: { userId } });
  expect(response.status(), `sign in as ${userId}`).toBe(200);
  return { Authorization: `Bearer ${((await response.json()) as AccessToken).token}` };
}

async function resourceIdByName(request: APIRequestContext, name: string): Promise<string> {
  const response = await request.get('/api/v1/resources');
  expect(response.ok()).toBe(true);
  const resource = ((await response.json()) as Resource[]).find((r) => r.name === name);
  if (!resource) throw new Error(`No resource named "${name}" in the E2E data`);
  return resource.id;
}

/** Books a slot via the API as `userId`, signed in as that user (dates are UTC, matching the browser). */
export async function reserveViaApi(
  request: APIRequestContext,
  booking: { resource: string; userId: string; date: string; start: string; end: string },
): Promise<Reservation> {
  const response = await request.post('/api/v1/reservations', {
    headers: await authHeaderFor(request, booking.userId),
    data: {
      resourceId: await resourceIdByName(request, booking.resource),
      userId: booking.userId,
      startTime: `${booking.date}T${to24h(booking.start)}:00Z`,
      endTime: `${booking.date}T${to24h(booking.end)}:00Z`,
    },
  });
  expect(response.status(), `arrange: book ${booking.resource} via API`).toBe(201);
  return (await response.json()) as Reservation;
}

export async function activeReservations(request: APIRequestContext, userId: string): Promise<Reservation[]> {
  const response = await request.get(`/api/v1/reservations/user/${encodeURIComponent(userId)}`, {
    headers: await authHeaderFor(request, userId),
  });
  expect(response.ok()).toBe(true);
  return (await response.json()) as Reservation[];
}
