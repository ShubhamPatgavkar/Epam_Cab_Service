/**
 * Client-side booking helpers. Accept BookingSettings so they work with API-fetched config.
 */
import type { Booking, BookingSettings, Timeslot } from '@/lib/dummy-data';

export function isBookingExpired(booking: Booking, settings: BookingSettings): boolean {
  if (!settings.bookingExpirationMinutes || settings.bookingExpirationMinutes <= 0) return false;
  const expirationTime =
    new Date(booking.timeslotStartTime).getTime() +
    settings.bookingExpirationMinutes * 60 * 1000;
  return Date.now() > expirationTime;
}

export function canCancelBooking(booking: Booking, settings: BookingSettings): boolean {
  if (booking.status !== 'CONFIRMED') return false;
  const minutesUntilSlot =
    (new Date(booking.timeslotStartTime).getTime() - Date.now()) / (60 * 1000);
  return minutesUntilSlot > settings.cancellationWindowMinutes;
}

/** Today in YYYY-MM-DD for comparison with booking slot_date or timeslotStartTime. */
function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Check if the given list of bookings includes a confirmed booking for today for the given route.
 * Route is 'To Office' | 'From Office'; API bookings use direction metro_to_office | office_to_metro.
 */
export function hasBookingForRouteToday(
  bookings: Booking[],
  route: 'To Office' | 'From Office',
  today?: string
): boolean {
  const todayDate = today ?? todayStr();
  const direction = route === 'To Office' ? 'metro_to_office' : 'office_to_metro';
  return bookings.some((b) => {
    if (b.status !== 'CONFIRMED') return false;
    const slotDate = b.slot_date ?? new Date(b.timeslotStartTime).toISOString().slice(0, 10);
    if (slotDate !== todayDate) return false;
    const bookingDirection = b.direction ?? (route === 'To Office' ? 'metro_to_office' : 'office_to_metro');
    return bookingDirection === direction;
  });
}

export function isTimeslotBookable(
  timeslot: { startTime: string; active?: boolean },
  settings: BookingSettings
): { bookable: boolean; reason?: string } {
  if (timeslot.active === false) {
    return { bookable: false, reason: 'Timeslot disabled' };
  }
  const now = Date.now();
  const slotTime = new Date(timeslot.startTime).getTime();
  const openTime = slotTime - settings.bookingWindowOpenMinutes * 60 * 1000;
  const closeTime = slotTime - settings.bookingWindowCloseMinutes * 60 * 1000;

  if (now < openTime) return { bookable: false, reason: 'Booking not yet open' };
  if (now > closeTime) return { bookable: false, reason: 'Booking closed' };
  if (now > slotTime) return { bookable: false, reason: 'Timeslot has passed' };
  return { bookable: true };
}
