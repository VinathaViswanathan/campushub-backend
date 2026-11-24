# Lab 9 — BDD & Playwright E2E Report

Agent used: Claude (claude.ai, sandboxed shell). The suite was run in the sandbox with Playwright
1.63 and Chromium against the real Express API and the real React UI; Firefox and WebKit run on the
student's machine.

## Design

| Decision | Why |
|---|---|
| Gherkin in `e2e/scenarios/reservation.feature`; each step is a `test.step` with identical text | Reports read like the acceptance criteria; a failure names the exact Gherkin step |
| Page object `e2e/support/campushub.page.ts` with role/label/text locators only | One place for selectors; tests survive styling and markup changes |
| Real API on an in-memory MongoDB, started by Playwright's `webServer` | Full-stack tests with no Docker, no shared dev database, identical data every run |
| Test-only control server: `POST /reset` before every test, `workers: 1` | Scenarios are independent and order does not matter |
| Conflicting bookings arranged through the API as a second student | "Given ... already reserved by another student" without UI clicks |
| `locale: 'en-US'`, `timezoneId: 'UTC'` | "10:00 AM" and dates render the same on every machine and in CI |
| Time assertions use a whitespace-tolerant regex | Newer browsers render "10:00 AM" with a narrow no-break space (U+202F) |
| Ports 3100/3101/5174 | Never collides with, or reuses, a normal dev server (3000/5173) |

## Scenarios (8 tests per browser)

1. Successful study room reservation: confirmation shown, booking listed as Pending
2. Conflict alert on an exact double-booking; nothing created (checked in UI and API)
3. Scenario Outline: partial overlap rejected; back-to-back before and after accepted
4. End time before start time: validation message, no request sent
5. Unavailable resource is disabled and cannot open the booking panel
6. Cancelling a booking frees the slot for rebooking

## Resilience incident: ambiguous locator

- **Initial output:** `page.getByRole('region', { name: 'Booking' })` failed with
  `strict mode violation ... resolved to 2 elements`.
- **Root cause:** accessible-name matching is case-insensitive substring by default, so "Booking"
  matched both the empty booking placeholder and the "My bookings" region.
- **Fix:** `exact: true`. Playwright's strict mode refused to guess, which turned a latent
  wrong-element bug into an immediate failure.

## Verification

| Check | Result |
|---|---|
| Full suite, Chromium | 8 / 8 passed |
| Every test repeated 3 times (`--repeat-each=3`) | 24 / 24 passed, no flakiness |
| Mutation: reintroduce the Lab 8 bug (`$lte`/`$gte`) | Exactly the 2 back-to-back examples fail, so the suite catches the regression |
| Type-check against real Playwright types; lint core rules | Clean |
