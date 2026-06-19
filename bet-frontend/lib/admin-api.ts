/**
 * Admin API: cabs, drivers, supervisors, timeslots, booking settings.
 * Use with token from useAuth().token (admin role for write; any auth for read).
 */

import { api } from './api-client';
import type { Cab, Driver, Supervisor, Timeslot, BookingSettings, CabSlot } from './dummy-data';

// Backend booking settings (snake_case)
type BookingSettingsResponse = {
  booking_window_open_minutes: number;
  booking_window_close_minutes: number;
  cancellation_minutes: number;
  booking_expiration_minutes: number;
  email_notification_minutes?: number;
  sms_notification_minutes: number;
};

function mapBookingSettings(r: BookingSettingsResponse): BookingSettings {
  return {
    bookingWindowOpenMinutes: r.booking_window_open_minutes,
    bookingWindowCloseMinutes: r.booking_window_close_minutes,
    cancellationWindowMinutes: r.cancellation_minutes,
    bookingExpirationMinutes: r.booking_expiration_minutes,
    emailNotificationMinutes: r.email_notification_minutes ?? 5,
    smsNotificationMinutes: r.sms_notification_minutes ?? 15,
  };
}

// --- Backend response types ---
type CabResponse = { id: number; cab_number: string; capacity: number; cab_type?: string | null; driver_id?: number | null; is_active: boolean };
type DriverResponse = { id: number; name: string; phone_number: string; is_active: boolean };
type UserResponse = { id: number; email: string; name: string; employee_id?: string | null; role: string; is_active: boolean };
type TimeSlotResponse = { id: number; label?: string | null; slot_time: string; direction: string; is_active?: boolean };
type CabSlotResponse = { id: number; cab_id: number; time_slot_id: number; driver_id: number | null; slot_date: string; slot_time?: string | null; current_capacity: number; max_capacity: number; status: string; locked_for_client?: string | null };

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

function mapSupervisor(u: UserResponse): Supervisor {
  return {
    id: String(u.id),
    empId: u.employee_id ?? '',
    name: u.name,
    email: u.email,
    password: '',
    active: u.is_active,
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

/** CabSlot with optional booking count from API (current_capacity). */
export type CabSlotWithCapacity = CabSlot & { currentCapacity?: number; maxCapacity?: number; lockedForClient?: string | null };

function mapCabSlot(cs: CabSlotResponse, timeSlotId: string): CabSlotWithCapacity {
  return {
    id: String(cs.id),
    timeslotId: timeSlotId,
    cabId: String(cs.cab_id),
    driverId: cs.driver_id != null ? String(cs.driver_id) : null,
    active: cs.status === 'active',
    currentCapacity: cs.current_capacity,
    maxCapacity: cs.max_capacity,
    lockedForClient: cs.locked_for_client ?? null,
  };
}

// --- Cabs ---
export async function adminListCabs(token: string): Promise<Cab[]> {
  const list = await api.get<CabResponse[]>('/admin/cab/get_all', { token });
  return list.map(mapCab);
}

export async function adminCreateCab(
  token: string,
  data: { cab_number: string; capacity: number; cab_type: string }
): Promise<Cab> {
  const res = await api.post<CabResponse>('/admin/cab/make', data, { token });
  return mapCab(res);
}

export async function adminUpdateCab(
  token: string,
  cabId: string,
  data: { cab_number?: string; capacity?: number; cab_type?: string; driver_id?: number | null; is_active?: boolean }
): Promise<Cab> {
  const res = await api.put<CabResponse>('/admin/cab/update', { cab_id: Number(cabId), ...data }, { token });
  return mapCab(res);
}

export async function adminDeleteCab(token: string, cabId: string): Promise<void> {
  await api.deleteWithBody('/admin/cab/delete', { cab_id: Number(cabId) }, { token });
}

// --- Drivers ---
export async function adminListDrivers(token: string): Promise<Driver[]> {
  const list = await api.get<DriverResponse[]>('/admin/driver/get_all', { token });
  return list.map(mapDriver);
}

export async function adminCreateDriver(
  token: string,
  data: { name: string; phone_number: string }
): Promise<Driver> {
  const res = await api.post<DriverResponse>('/admin/driver/make', data, { token });
  return mapDriver(res);
}

export async function adminUpdateDriver(
  token: string,
  driverId: string,
  data: { name: string; phone_number: string; is_active?: boolean }
): Promise<Driver> {
  const res = await api.put<DriverResponse>(
    '/admin/driver/update',
    { driver_id: Number(driverId), ...data },
    { token }
  );
  return mapDriver(res);
}

export async function adminDeleteDriver(token: string, driverId: string): Promise<void> {
  await api.deleteWithBody('/admin/driver/delete', { driver_id: Number(driverId) }, { token });
}

// --- Booking settings (admin + any user for read) ---
/** Get booking settings (any authenticated user; used by admin form and employee policy text). */
export async function getBookingSettings(token: string): Promise<BookingSettings> {
  const res = await api.get<BookingSettingsResponse>('/user/booking-settings', { token });
  return mapBookingSettings(res);
}

/** Get booking settings (admin endpoint; same shape). */
export async function adminGetBookingSettings(token: string): Promise<BookingSettings> {
  const res = await api.get<BookingSettingsResponse>('/admin/settings/booking', { token });
  return mapBookingSettings(res);
}

/** Update booking settings (admin only). */
export async function adminUpdateBookingSettings(
  token: string,
  data: BookingSettings
): Promise<BookingSettings> {
  const res = await api.put<BookingSettingsResponse>(
    '/admin/settings/booking',
    {
      booking_window_open_minutes: data.bookingWindowOpenMinutes,
      booking_window_close_minutes: data.bookingWindowCloseMinutes,
      cancellation_minutes: data.cancellationWindowMinutes,
      booking_expiration_minutes: data.bookingExpirationMinutes,
      email_notification_minutes: data.emailNotificationMinutes,
      sms_notification_minutes: data.smsNotificationMinutes,
    },
    { token }
  );
  return mapBookingSettings(res);
}

// --- Supervisors (from get_users/supervisor) ---
export async function adminListSupervisors(token: string): Promise<Supervisor[]> {
  const list = await api.get<UserResponse[]>('/admin/get_users/supervisor', { token });
  return list.map(mapSupervisor);
}

export async function adminCreateSupervisor(
  token: string,
  data: { email: string; name: string; employee_id?: string | null }
): Promise<Supervisor> {
  const res = await api.post<UserResponse>(
    '/admin/supervisor/make',
    { ...data, employee_id: data.employee_id ?? undefined },
    { token }
  );
  return mapSupervisor(res);
}

export async function adminUpdateSupervisor(
  token: string,
  supervisorId: string,
  data: { email: string; name: string; employee_id?: string | null; is_active?: boolean }
): Promise<Supervisor> {
  const res = await api.put<UserResponse>(
    '/admin/supervisor/edit',
    { supervisor_id: Number(supervisorId), ...data, employee_id: data.employee_id ?? undefined },
    { token }
  );
  return mapSupervisor(res);
}

export async function adminDeleteSupervisor(token: string, supervisorId: string): Promise<void> {
  await api.deleteWithBody('/admin/supervisor/delete', { supervisor_id: Number(supervisorId) }, { token });
}

// --- Cab slots (manage cab slot page) ---
export async function adminGetCabSlots(
  token: string,
  slot_date: string,
  time_slot_id: number
): Promise<CabSlotWithCapacity[]> {
  const list = await api.get<CabSlotResponse[]>(
    `/admin/cab_slots?slot_date=${encodeURIComponent(slot_date)}&time_slot_id=${time_slot_id}`,
    { token }
  );
  return list.map((cs) => mapCabSlot(cs, String(time_slot_id)));
}

export async function adminAssignCabSlot(
  token: string,
  data: { cab_id: number; driver_id: number | null; time_slot_id: number; slot_date: string }
): Promise<CabSlotWithCapacity> {
  const res = await api.post<CabSlotResponse>('/admin/cab_slots/assign', {
    ...data,
    driver_id: data.driver_id ?? null,
  }, { token });
  return mapCabSlot(res, String(data.time_slot_id));
}

export async function adminUpdateCabSlot(
  token: string,
  cab_slot_id: number,
  data: { driver_id?: number | null; status?: 'active' | 'cancelled' }
): Promise<CabSlotWithCapacity> {
  const res = await api.put<CabSlotResponse>('/admin/cab_slots/update', {
    cab_slot_id,
    driver_id: data.driver_id ?? undefined,
    status: data.status,
  }, { token });
  return mapCabSlot(res, String(res.time_slot_id));
}

export async function adminDeleteCabSlot(token: string, cab_slot_id: number): Promise<void> {
  await api.deleteWithBody('/admin/cab_slots/delete', { cab_slot_id }, { token });
}

// --- Book client (priority cab lock) ---
export async function adminBookClient(
  token: string,
  data: { cab_slot_id: number; client_name: string }
): Promise<CabSlotWithCapacity> {
  const res = await api.post<CabSlotResponse>('/admin/book_client', data, { token });
  return mapCabSlot(res, String(res.time_slot_id));
}

// --- Timeslots ---
export async function adminListTimeslots(token: string): Promise<Timeslot[]> {
  const list = await api.get<TimeSlotResponse[]>('/admin/ts/get_all', { token });
  return list.map(mapTimeslot);
}

export async function adminCreateTimeslot(
  token: string,
  data: { label: string; slot_time: string; direction: string }
): Promise<Timeslot> {
  const res = await api.post<TimeSlotResponse>('/admin/ts/make', data, { token });
  return mapTimeslot(res);
}

export async function adminUpdateTimeslot(
  token: string,
  timeslotId: string,
  data: { label?: string; slot_time?: string; direction?: string; is_active?: boolean }
): Promise<Timeslot> {
  const res = await api.put<TimeSlotResponse>('/admin/ts/update', { timeslot_id: Number(timeslotId), ...data }, { token });
  return mapTimeslot(res);
}

export async function adminDeleteTimeslot(token: string, timeslotId: string): Promise<void> {
  await api.deleteWithBody('/admin/ts/delete', { timeslot_id: Number(timeslotId) }, { token });
}
