/**
 * Bookings API: current_booking, make_booking, cancel_booking.
 * Use with token from useAuth().token when not using mock.
 */

import { api } from './api-client';
import type { Booking } from './dummy-data';

export type BackendBookingWithDetails = {
  id: number;
  employee_id: number;
  cab_slot_id: number;
  status: string;
  booked_at: string;
  cancelled_at: string | null;
  slot_date?: string | null;
  slot_time?: string | null;
  direction?: string | null;
  cab_number?: string | null;
  time_slot_id?: number | null;
  ticket_number?: string | null;
};

function mapStatus(s: string): 'CONFIRMED' | 'CANCELLED' {
  if (s === 'cancelled') return 'CANCELLED';
  return 'CONFIRMED';
}

/** Build timeslotStartTime ISO string from slot_date + slot_time (local date + time, no UTC shift). */
function buildTimeslotStartTime(slot_date?: string | null, slot_time?: string | null): string {
  if (slot_date && slot_time) {
    const [h, m, sec] = slot_time.split(':').map(Number);
    const [y, mo, day] = slot_date.split('-').map(Number);
    const d = new Date(y, mo - 1, day, Number.isNaN(h) ? 0 : h, Number.isNaN(m) ? 0 : m, Number.isNaN(sec) ? 0 : sec, 0);
    return d.toISOString();
  }
  return new Date().toISOString();
}

export function mapBackendBookingToFrontend(
  b: BackendBookingWithDetails,
  employeeName?: string
): Booking {
  return {
    id: String(b.id),
    employeeId: String(b.employee_id),
    employeeName: employeeName ?? '',
    timeslotId: b.time_slot_id != null ? String(b.time_slot_id) : '',
    timeslotStartTime: buildTimeslotStartTime(b.slot_date, b.slot_time),
    status: mapStatus(b.status),
    assignedCabId: String(b.cab_slot_id),
    assignedCabNumber: b.cab_number ?? '',
    createdAt: typeof b.booked_at === 'string' ? b.booked_at : new Date(b.booked_at).toISOString(),
    direction: b.direction === 'metro_to_office' || b.direction === 'office_to_metro' ? b.direction : undefined,
    slot_date: b.slot_date ?? undefined,
    ticket_number: b.ticket_number ?? undefined,
  };
}

export async function getCurrentBookings(
  token: string,
  employeeName?: string
): Promise<Booking[]> {
  const list = await api.get<BackendBookingWithDetails[]>('/user/current_booking', { token });
  // console.log('current booking : ', list);
  return list.map((b) => mapBackendBookingToFrontend(b, employeeName));
}

export type MakeBookingPayload = {
  time_slot_id: number;
  slot_date: string; // YYYY-MM-DD
  direction: 'metro_to_office' | 'office_to_metro';
};

export async function makeBooking(
  token: string,
  payload: MakeBookingPayload
): Promise<{ success: true; booking?: Booking } | { success: false; error: string }> {
  try {
    const res = await api.post<{
      id: number;
      employee_id: number;
      cab_slot_id: number;
      status: string;
      booked_at: string;
    }>('/user/make_booking', payload, { token });
    const booking: Booking = {
      id: String(res.id),
      employeeId: String(res.employee_id),
      employeeName: '',
      timeslotId: String(payload.time_slot_id),
      timeslotStartTime: buildTimeslotStartTime(payload.slot_date, ''),
      status: mapStatus(res.status),
      assignedCabId: String(res.cab_slot_id),
      assignedCabNumber: '',
      createdAt: typeof res.booked_at === 'string' ? res.booked_at : new Date(res.booked_at).toISOString(),
    };
    return { success: true, booking };
  } catch (err: unknown) {
    const e = err as Error & { status?: number };
    return { success: false, error: e.message || 'Booking failed' };
  }
}

export async function cancelBooking(
  token: string,
  bookingId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    await api.post('/user/cancel_booking', { booking_id: Number(bookingId) }, { token });
    return { success: true };
  } catch (err: unknown) {
    const e = err as Error & { status?: number };
    return { success: false, error: e.message || 'Cancel failed' };
  }
}

/** Route label to backend direction */
export function routeToDirection(route: 'To Office' | 'From Office'): 'metro_to_office' | 'office_to_metro' {
  return route === 'To Office' ? 'metro_to_office' : 'office_to_metro';
}

/** Today in YYYY-MM-DD */
export function todaySlotDate(): string {
  const d = new Date();
  return d.toISOString().slice(0, 10);
}
