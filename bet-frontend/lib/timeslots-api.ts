/**
 * Timeslots and available-slots API for employee book page.
 */

import { api } from './api-client';
import type { Timeslot } from './dummy-data';
import { todaySlotDate } from './bookings-api';

export type BackendTimeSlot = {
  id: number;
  label?: string | null;
  slot_time: string;
  direction: string;
};

export type BackendAvailableSlot = {
  time_slot_id: number;
  slot_time: string;
  direction: string;
  available_cabs: number;
  can_book: boolean;
};

function directionToRoute(direction: string): 'To Office' | 'From Office' {
  return direction === 'metro_to_office' ? 'To Office' : 'From Office';
}

/** Build ISO startTime from slot_time (HH:MM or HH:MM:SS) and today's date */
function slotTimeToISO(slot_time: string): string {
  const [h, m, s] = slot_time.split(':').map(Number);
  const d = new Date();
  d.setHours(isNaN(h) ? 0 : h, isNaN(m) ? 0 : m, isNaN(s) ? 0 : s, 0);
  return d.toISOString();
}

/** Map backend time slot to frontend Timeslot */
export function mapBackendTimeSlotToFrontend(ts: BackendTimeSlot): Timeslot {
  const route = directionToRoute(ts.direction);
  const startTime = slotTimeToISO(ts.slot_time);
  return {
    id: String(ts.id),
    label: ts.label ?? '',
    startTime,
    active: true,
    route,
  };
}

export async function getTimeslots(token: string): Promise<Timeslot[]> {
  const list = await api.get<BackendTimeSlot[]>('/user/timeslots', { token });
  return list.map(mapBackendTimeSlotToFrontend);
}

export async function getAvailableSlots(
  token: string,
  slot_date: string,
  direction: 'metro_to_office' | 'office_to_metro'
): Promise<BackendAvailableSlot[]> {
  const list = await api.get<BackendAvailableSlot[]>(
    `/user/available-slots?slot_date=${encodeURIComponent(slot_date)}&direction=${encodeURIComponent(direction)}`,
    { token }
  );
  return list;
}

/** For book page: get timeslots and available-slots for today and a direction, then build slot info */
export async function getTimeslotsAndAvailability(
  token: string,
  direction: 'metro_to_office' | 'office_to_metro'
): Promise<{ timeslots: Timeslot[]; availableSlots: BackendAvailableSlot[] }> {
  const slot_date = todaySlotDate();
  const [timeslots, availableSlots] = await Promise.all([
    getTimeslots(token),
    getAvailableSlots(token, slot_date, direction),
  ]);
  const filtered = timeslots.filter((t) =>
    direction === 'metro_to_office' ? t.route === 'To Office' : t.route === 'From Office'
  );
  return { timeslots: filtered, availableSlots };
}
