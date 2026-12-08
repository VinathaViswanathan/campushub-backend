import { expect, test } from '@playwright/test';
import { CampusHubPage, timeRangePattern } from '../support/campushub.page';

/**
 * Live production check (Lab 11): creates a reservation through the PUBLIC web app, confirms it in
 * "My bookings", then cancels it so the live data stays clean.
 *   LIVE_URL=https://<web-app> LIVE_API_URL=https://<api>/api/v1 npm run test:live
 */

/** A random future one-hour slot, so repeated runs never collide with earlier bookings. */
function randomFutureSlot(): { date: string; start: string; end: string } {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + 30 + Math.floor(Math.random() * 300));
  const hour = 8 + Math.floor(Math.random() * 9); // 8 AM .. 4 PM start
  const label = (h: number): string => `${((h + 11) % 12) + 1}:00 ${h < 12 ? 'AM' : 'PM'}`;
  return { date: date.toISOString().slice(0, 10), start: label(hour), end: label(hour + 1) };
}

test('Live: the API health check reports a connected database', async ({ request }) => {
  const apiUrl = process.env.LIVE_API_URL;
  test.skip(!apiUrl, 'Set LIVE_API_URL to check the API health endpoint too.');
  const response = await request.get(`${apiUrl}/health`);
  expect(response.status()).toBe(200);
  expect(await response.json()).toMatchObject({ status: 'ok', database: 'connected' });
});

test('Live: a visitor reserves a study room on the public site and sees it in My bookings', async ({ page }) => {
  const app = new CampusHubPage(page);
  const student = `live-${Date.now()}`;
  const slot = randomFutureSlot();

  await test.step('Given the live CampusHub web app is reachable', async () => {
    const response = await page.goto('/');
    expect(response?.ok()).toBe(true);
  });
  await test.step(`And I sign in as a new student "${student}"`, async () => {
    await app.open(student);
  });
  await test.step(`When I reserve "Study Room 302" on ${slot.date} from ${slot.start} to ${slot.end}`, async () => {
    await app.filterByType('Study rooms');
    await app.select('Study Room 302');
    await app.submitReservation('Study Room 302', slot.date, slot.start, slot.end);
  });
  await test.step('Then the live API confirms the booking', async () => {
    const confirmation = app.bookingPanel('Study Room 302').getByRole('status');
    await expect(confirmation).toContainText('Booked for');
    await expect(confirmation).toContainText(timeRangePattern(slot.start, slot.end));
  });
  await test.step('And it appears in "My bookings" as Pending', async () => {
    const booking = app.bookingItem('Study Room 302');
    await expect(booking).toHaveCount(1);
    await expect(booking).toContainText('Pending');
  });
  await test.step('Finally I cancel it so the live data stays clean', async () => {
    await app.cancelBooking('Study Room 302');
    await expect(app.myBookings).toContainText('You have no active reservations');
  });
});
