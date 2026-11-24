import { expect, type Locator, type Page } from '@playwright/test';

/**
 * Page object for the CampusHub UI. Every locator is user-facing (role, label, visible text),
 * so tests survive styling and markup changes as long as the UI stays accessible.
 */

/** "2:30 PM" -> "14:30", the value format of <input type="time">. */
export function to24h(time12: string): string {
  const match = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(time12.trim());
  if (!match) throw new Error(`Expected a time like "10:00 AM", got "${time12}"`);
  const [, h, m, period] = match;
  const hour = (Number(h) % 12) + (period!.toUpperCase() === 'PM' ? 12 : 0);
  return `${String(hour).padStart(2, '0')}:${m}`;
}

/**
 * Matches a time as the browser renders it. Newer engines put a narrow no-break space (U+202F)
 * before AM/PM, so match any whitespace instead of a literal space.
 */
function timeSource(time12: string): string {
  return time12.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s*');
}

/** Matches "10:00 AM – 11:00 AM" (en dash or hyphen, any spacing). */
export function timeRangePattern(start: string, end: string): RegExp {
  return new RegExp(`${timeSource(start)}\\s*[–-]\\s*${timeSource(end)}`);
}

/** Tomorrow as YYYY-MM-DD in UTC (the browser runs in UTC too; see playwright.config.ts). */
export function tomorrowDate(): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

export class CampusHubPage {
  readonly directory: Locator;
  readonly myBookings: Locator;

  constructor(readonly page: Page) {
    this.directory = page.getByRole('region', { name: 'Rooms, labs, and equipment' });
    this.myBookings = page.getByRole('region', { name: 'My bookings' });
  }

  /** Opens the home page and switches the active student. */
  async open(student: string): Promise<void> {
    await this.page.goto('/');
    await expect(this.directory.getByRole('heading', { name: 'Rooms, labs, and equipment' })).toBeVisible();
    await this.page.getByLabel('Student ID').fill(student);
    await this.page.getByRole('button', { name: 'Switch' }).click();
    await expect(this.myBookings.getByText(`Active bookings for ${student}`)).toBeVisible();
    await expect(this.myBookings.getByRole('status')).toHaveCount(0); // "Loading your bookings…" is gone
  }

  async filterByType(label: string): Promise<void> {
    const filter = this.directory.getByRole('group', { name: 'Filter by type' }).getByRole('button', { name: label, exact: true });
    await filter.click();
    await expect(filter).toHaveAttribute('aria-pressed', 'true');
    await expect(this.directory.getByRole('status')).toHaveCount(0); // "Loading resources…" is gone
  }

  resourceButton(name: string): Locator {
    return this.directory.getByRole('button', { name: `Book ${name}`, exact: true });
  }

  /** The booking panel: a region named by its heading, the resource name. */
  bookingPanel(resourceName: string): Locator {
    return this.page.getByRole('region', { name: resourceName, exact: true });
  }

  async select(resourceName: string): Promise<void> {
    await this.resourceButton(resourceName).click();
    await expect(this.bookingPanel(resourceName).getByRole('heading', { name: resourceName })).toBeVisible();
  }

  async submitReservation(resourceName: string, date: string, start: string, end: string): Promise<void> {
    const panel = this.bookingPanel(resourceName);
    await panel.getByLabel('Date').fill(date);
    await panel.getByLabel('Start time').fill(to24h(start));
    await panel.getByLabel('End time').fill(to24h(end));
    await panel.getByRole('button', { name: 'Book this time' }).click();
  }

  /** Individual bookings in "My bookings" (inner list items, not the per-day groups). */
  bookingItems(): Locator {
    return this.myBookings.getByRole('listitem').filter({ hasNot: this.page.getByRole('listitem') });
  }

  bookingItem(resourceName: string): Locator {
    return this.bookingItems().filter({ hasText: resourceName });
  }

  async cancelBooking(resourceName: string): Promise<void> {
    const item = this.bookingItem(resourceName);
    await item.getByRole('button', { name: `Cancel reservation for ${resourceName}` }).click();
    await item.getByRole('button', { name: 'Cancel booking' }).click();
  }
}
