import { expect, test } from '@playwright/test';
import { activeReservations, reserveViaApi, resetData } from './support/api';
import { CampusHubPage, timeRangePattern, to24h, tomorrowDate } from './support/campushub.page';
import { E2E_STUDENT, OTHER_STUDENT } from './support/test-data';

/**
 * Executable acceptance tests for e2e/scenarios/reservation.feature.
 * Each Gherkin step is a test.step with the same wording, so reports read like the feature file.
 */

const CONFLICT_MESSAGE = 'This resource is already reserved for the selected time window';

test.describe('Feature: Campus resource reservation', () => {
  let app: CampusHubPage;
  let tomorrow: string;

  test.beforeEach(async ({ page, request }) => {
    app = new CampusHubPage(page);
    tomorrow = tomorrowDate();

    await test.step('Given the reservation system contains only the sample resources', async () => {
      await resetData(request);
    });
    await test.step(`And I am on the CampusHub home page as student "${E2E_STUDENT}"`, async () => {
      await app.open(E2E_STUDENT);
    });
  });

  test('Scenario: Student successfully reserves an available study room', async () => {
    await test.step('When I filter resources by type "Study rooms"', async () => {
      await app.filterByType('Study rooms');
      await expect(app.resourceButton('Robotics Lab')).toHaveCount(0); // labs are filtered out
    });
    await test.step('And I select "Study Room 302"', async () => {
      await app.select('Study Room 302');
    });
    await test.step('And I submit a reservation for tomorrow from "10:00 AM" to "11:00 AM"', async () => {
      await app.submitReservation('Study Room 302', tomorrow, '10:00 AM', '11:00 AM');
    });
    await test.step('Then I should see a booking confirmation for "10:00 AM" to "11:00 AM"', async () => {
      const confirmation = app.bookingPanel('Study Room 302').getByRole('status');
      await expect(confirmation).toContainText('Booked for');
      await expect(confirmation).toContainText(timeRangePattern('10:00 AM', '11:00 AM'));
    });
    await test.step('And the reservation for "Study Room 302" should appear in "My bookings" as "Pending"', async () => {
      const booking = app.bookingItem('Study Room 302');
      await expect(booking).toHaveCount(1);
      await expect(booking).toContainText(timeRangePattern('10:00 AM', '11:00 AM'));
      await expect(booking).toContainText('Pending');
    });
  });

  test('Scenario: Student receives a conflict alert on double-booking', async ({ request }) => {
    await test.step('Given "Robotics Lab" is already reserved tomorrow from "2:00 PM" to "3:00 PM" by another student', async () => {
      await reserveViaApi(request, { resource: 'Robotics Lab', userId: OTHER_STUDENT, date: tomorrow, start: '2:00 PM', end: '3:00 PM' });
    });
    await test.step('When I select "Robotics Lab"', async () => {
      await app.select('Robotics Lab');
    });
    await test.step('And I submit a reservation for tomorrow from "2:00 PM" to "3:00 PM"', async () => {
      await app.submitReservation('Robotics Lab', tomorrow, '2:00 PM', '3:00 PM');
    });
    await test.step(`Then I should see the conflict alert "${CONFLICT_MESSAGE}"`, async () => {
      const panel = app.bookingPanel('Robotics Lab');
      await expect(panel.getByRole('alert')).toContainText(CONFLICT_MESSAGE);
      // The form recovers: the button is usable again and the chosen times are kept.
      await expect(panel.getByRole('button', { name: 'Book this time' })).toBeEnabled();
      await expect(panel.getByLabel('Start time')).toHaveValue(to24h('2:00 PM'));
    });
    await test.step('And my reservation request should not be created', async () => {
      await expect(app.myBookings).toContainText('You have no active reservations');
      expect(await activeReservations(request, E2E_STUDENT)).toHaveLength(0);
      expect(await activeReservations(request, OTHER_STUDENT)).toHaveLength(1);
    });
  });

  const overlapExamples = [
    { start: '2:30 PM', end: '3:30 PM', outcome: 'rejected', reason: 'overlaps the second half' },
    { start: '1:00 PM', end: '2:00 PM', outcome: 'accepted', reason: 'ends exactly when the other one starts' },
    { start: '3:00 PM', end: '4:00 PM', outcome: 'accepted', reason: 'starts exactly when the other one ends' },
  ] as const;

  for (const example of overlapExamples) {
    test(`Scenario Outline: Overlap rules around an existing 2:00 PM to 3:00 PM booking (${example.start} to ${example.end}: ${example.outcome}, ${example.reason})`, async ({ request }) => {
      await test.step('Given "Robotics Lab" is already reserved tomorrow from "2:00 PM" to "3:00 PM" by another student', async () => {
        await reserveViaApi(request, { resource: 'Robotics Lab', userId: OTHER_STUDENT, date: tomorrow, start: '2:00 PM', end: '3:00 PM' });
      });
      await test.step('When I select "Robotics Lab"', async () => {
        await app.select('Robotics Lab');
      });
      await test.step(`And I submit a reservation for tomorrow from "${example.start}" to "${example.end}"`, async () => {
        await app.submitReservation('Robotics Lab', tomorrow, example.start, example.end);
      });
      await test.step(`Then the booking should be ${example.outcome}`, async () => {
        const panel = app.bookingPanel('Robotics Lab');
        if (example.outcome === 'rejected') {
          await expect(panel.getByRole('alert')).toContainText(CONFLICT_MESSAGE);
          await expect(app.bookingItems()).toHaveCount(0);
        } else {
          await expect(panel.getByRole('status')).toContainText('Booked for');
          await expect(app.bookingItem('Robotics Lab')).toContainText(timeRangePattern(example.start, example.end));
        }
      });
    });
  }

  test('Scenario: Student cannot submit a booking that ends before it starts', async ({ page }) => {
    let reservationRequests = 0;
    page.on('request', (req) => {
      if (req.method() === 'POST' && req.url().includes('/api/v1/reservations')) reservationRequests += 1;
    });

    await test.step('When I select "Study Room 302"', async () => {
      await app.select('Study Room 302');
    });
    await test.step('And I submit a reservation for tomorrow from "11:00 AM" to "10:00 AM"', async () => {
      await app.submitReservation('Study Room 302', tomorrow, '11:00 AM', '10:00 AM');
    });
    await test.step('Then I should see the validation message "End time must be after the start time."', async () => {
      await expect(app.bookingPanel('Study Room 302').getByText('End time must be after the start time.')).toBeVisible();
      await expect(app.bookingPanel('Study Room 302').getByLabel('End time')).toHaveAttribute('aria-invalid', 'true');
    });
    await test.step('And no reservation request should be sent to the server', async () => {
      expect(reservationRequests).toBe(0);
      await expect(app.bookingItems()).toHaveCount(0);
    });
  });

  test('Scenario: An unavailable resource cannot be booked', async ({ page }) => {
    const unavailable = app.directory.getByRole('button', { name: 'Chemistry Lab 2 is not available' });

    await test.step('When I filter resources by type "Labs"', async () => {
      await app.filterByType('Labs');
    });
    await test.step('Then "Chemistry Lab 2" should be shown as "Not available"', async () => {
      await expect(unavailable).toBeVisible();
      await expect(unavailable).toContainText('Not available');
    });
    await test.step('And I should not be able to select "Chemistry Lab 2"', async () => {
      await expect(unavailable).toBeDisabled();
      await expect(app.resourceButton('Chemistry Lab 2')).toHaveCount(0);
      await unavailable.click({ force: true }); // even a forced click must not open the booking panel
      await expect(page.getByRole('region', { name: 'Booking', exact: true })).toContainText('Choose what to book');
      await expect(app.bookingPanel('Chemistry Lab 2')).toHaveCount(0);
    });
  });

  test('Scenario: Cancelling a booking frees the time slot', async () => {
    await test.step('Given I have reserved "Projector #3" for tomorrow from "9:00 AM" to "10:00 AM"', async () => {
      await app.select('Projector #3');
      await app.submitReservation('Projector #3', tomorrow, '9:00 AM', '10:00 AM');
      await expect(app.bookingPanel('Projector #3').getByRole('status')).toContainText('Booked for');
      await expect(app.bookingItem('Projector #3')).toHaveCount(1);
    });
    await test.step('When I cancel the reservation for "Projector #3" in "My bookings"', async () => {
      await app.cancelBooking('Projector #3');
    });
    await test.step('Then "My bookings" should show that I have no active reservations', async () => {
      await expect(app.myBookings).toContainText('You have no active reservations');
    });
    await test.step('And I can reserve "Projector #3" for tomorrow from "9:00 AM" to "10:00 AM" again', async () => {
      await app.submitReservation('Projector #3', tomorrow, '9:00 AM', '10:00 AM');
      await expect(app.bookingPanel('Projector #3').getByRole('status')).toContainText('Booked for');
      await expect(app.bookingItem('Projector #3')).toHaveCount(1);
    });
  });

  // Regression test for the Lab 11 deployment incident: a wrong VITE_API_BASE_URL made the static
  // host answer API calls with index.html (HTTP 200), and the app crashed to a black screen.
  test('Scenario: A misconfigured API address shows an error instead of a blank page', async ({ page }) => {
    await test.step('Given the API address points at a server that answers with a web page instead of data', async () => {
      await page.route('**/api/v1/resources**', (route) =>
        route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>CampusHub</title>' }),
      );
    });
    await test.step('When I reload the CampusHub home page', async () => {
      await page.reload();
    });
    await test.step('Then I should see the error "The server sent an unexpected response"', async () => {
      await expect(page.getByRole('alert').first()).toContainText('The server sent an unexpected response');
    });
    await test.step('And the page should stay usable with its heading and filters visible', async () => {
      await expect(app.directory.getByRole('heading', { name: 'Rooms, labs, and equipment' })).toBeVisible();
      await expect(app.directory.getByRole('group', { name: 'Filter by type' })).toBeVisible();
    });
  });
});
