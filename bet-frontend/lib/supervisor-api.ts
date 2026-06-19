/**
 * Supervisor API: cabs/drivers/timeslots/cab-slots with restricted updates.
 * Use with token from useAuth().token (supervisor role).
 */

import { api } from './api-client';
import type { Cab, Driver, Timeslot } from './dummy-data';
import type { CabSlotWithCapacity } from './admin-api';

// --- Backend response types ---
type CabResponse = { id: number; cab_number: string; capacity: number; cab_type?: string | null; driver_id?: number | null; is_active: boolean };
type DriverResponse = { id: number; name: string; phone_number: string; is_active: boolean };
type TimeSlotResponse = { id: number; label?: string | null; slot_time: string; direction: string; is_active?: boolean };
type CabSlotResponse = { id: number; cab_id: number; time_slot_id: number; driver_id: number | null; slot_date: string; slot_time?: string | null; current_capacity: number; max_capacity: number; status: string };

function mapCab(b: CabResponse): Cab {
  return {
    id: String(b.id),
    cabNumber: b.cab_number,
    model: b.cab_type ?? '',
    capacity: b.capacity,
    driverId: b.driver_id != null ? String(b.driver_id) : null,
    active: b.is_active,
  };
}

function mapDriver(b: DriverResponse): Driver {
  return {
    id: String(b.id),
    name: b.name,
    phone: b.phone_number,
    active: b.is_active,
  };
}

function mapTimeslot(ts: TimeSlotResponse): Timeslot {
  const route = ts.direction === 'metro_to_office' ? 'To Office' : 'From Office';
  const [h, m] = (ts.slot_time || '00:00').split(':').map(Number);
  const d = new Date();
  d.setHours(h ?? 0, m ?? 0, 0, 0);
  return {
    id: String(ts.id),
    label: ts.label ?? '',
    startTime: d.toISOString(),
    active: ts.is_active !== false,
    route,
  };
}

function mapCabSlot(cs: CabSlotResponse, timeSlotId: string): CabSlotWithCapacity {
  return {
    id: String(cs.id),
    timeslotId: timeSlotId,
    cabId: String(cs.cab_id),
    driverId: cs.driver_id != null ? String(cs.driver_id) : null,
    active: cs.status === 'active',
    currentCapacity: cs.current_capacity,
  };
}

// --- Types ---
export type SeatStatusCabSlot = {
  cab_slot_id: number;
  cab_id: number;
  current_capacity: number;
  max_capacity: number;
};

export type SeatStatusResponse = {
  total_filled: number;
  total_seats: number;
  cab_slots: SeatStatusCabSlot[];
};

// --- Lists ---
export async function supervisorListCabs(token: string): Promise<Cab[]> {
  const list = await api.get<CabResponse[]>('/supervisor/cabs', { token });
  return list.map(mapCab);
}

export async function supervisorListDrivers(token: string): Promise<Driver[]> {
  const list = await api.get<DriverResponse[]>('/supervisor/drivers', { token });
  return list.map(mapDriver);
}

export async function supervisorListTimeslots(token: string): Promise<Timeslot[]> {
  const list = await api.get<TimeSlotResponse[]>('/supervisor/timeslots', { token });
  return list.map(mapTimeslot);
}

export async function supervisorGetCabSlots(
  token: string,
  slot_date: string,
  time_slot_id: number
): Promise<CabSlotWithCapacity[]> {
  const list = await api.get<CabSlotResponse[]>(
    `/supervisor/cab_slots?slot_date=${encodeURIComponent(slot_date)}&time_slot_id=${time_slot_id}`,
    { token }
  );
  return list.map((cs) => mapCabSlot(cs, String(time_slot_id)));
}

export type AssignCabsPayload = {
  cab_id: number;
  driver_id: number;
  time_slot_id: number;
  slot_date: string;
};

export async function supervisorAssignCabs(
  token: string,
  data: AssignCabsPayload
): Promise<unknown | null> {
  try {
    const res = await api.post('/supervisor/assign_cabs', data, { token });
    return res;
  } catch {
    return null;
  }
}

export async function supervisorUpdateCab(
  token: string,
  cab_id: number,
  data: { driver_id?: number | null; is_active?: boolean }
): Promise<Cab> {
  const res = await api.put<CabResponse>(
    '/supervisor/cab/update',
    { cab_id, driver_id: data.driver_id ?? undefined, is_active: data.is_active },
    { token }
  );
  return mapCab(res);
}

export async function supervisorAvailabilityDriver(
  token: string,
  driver_id: number,
  is_available: boolean
): Promise<boolean> {
  try {
    await api.put('/supervisor/availability/driver', { driver_id, is_available }, { token });
    return true;
  } catch {
    return false;
  }
}

export async function supervisorAvailabilityCab(
  token: string,
  cab_id: number,
  is_available: boolean
): Promise<boolean> {
  try {
    await api.put('/supervisor/availability/cab', { cab_id, is_available }, { token });
    return true;
  } catch {
    return false;
  }
}

export async function supervisorUpdateDriver(
  token: string,
  driver_id: number,
  is_active: boolean
): Promise<Driver> {
  const res = await api.put<DriverResponse>(
    '/supervisor/driver/update',
    { driver_id, is_active },
    { token }
  );
  return mapDriver(res);
}

export async function supervisorUpdateTimeslot(
  token: string,
  timeslot_id: number,
  data: { label?: string; slot_time?: string }
): Promise<Timeslot> {
  const res = await api.put<TimeSlotResponse>(
    '/supervisor/timeslot/update',
    { timeslot_id, ...data },
    { token }
  );
  return mapTimeslot(res);
}

export async function supervisorUpdateCabSlot(
  token: string,
  cab_slot_id: number,
  data: { driver_id?: number | null; status?: 'active' | 'cancelled' }
): Promise<CabSlotWithCapacity> {
  const res = await api.put<CabSlotResponse>(
    '/supervisor/cab_slot/update',
    { cab_slot_id, driver_id: data.driver_id ?? undefined, status: data.status },
    { token }
  );
  return mapCabSlot(res, String(res.time_slot_id));
}

export async function supervisorGetSeatStatus(
  token: string,
  slot_date: string,
  time_slot_id: number
): Promise<SeatStatusResponse> {
  return api.get<SeatStatusResponse>(
    `/supervisor/seat_status?slot_date=${encodeURIComponent(slot_date)}&time_slot_id=${time_slot_id}`,
    { token }
  );
}
