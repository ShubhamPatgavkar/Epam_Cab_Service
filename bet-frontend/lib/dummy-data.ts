// =====================================================
// DUMMY DATA FILE - Edit this file to test different scenarios
// =====================================================

export type UserRole = 'employee' | 'supervisor' | 'admin';

export interface User {
  id: string;
  empId: string;
  email: string;
  password?: string;
  name: string;
  role: UserRole;
  phone?: string;
  active: boolean;
}

export interface BookingSettings {
  bookingWindowOpenMinutes: number; // How many minutes before timeslot booking opens
  bookingWindowCloseMinutes: number; // How many minutes before timeslot booking closes
  cancellationWindowMinutes: number; // How many minutes before timeslot cancellation is disabled
  bookingExpirationMinutes: number; // How many minutes after timeslot to hide tickets
  emailNotificationMinutes: number; // Pre-departure email notice lead time
  smsNotificationMinutes: number; // Minutes before trip to send driver SMS with passenger names
}

export interface Cab {
  id: string;
  cabNumber: string;
  model: string;
  capacity: number;
  driverId: string | null;
  active: boolean;
}

export interface Driver {
  id: string;
  name: string;
  phone: string;
  active: boolean;
}

export interface Supervisor {
  id: string;
  empId: string;
  name: string;
  email: string;
  password: string;
  active: boolean;
}

export interface Timeslot {
  id: string;
  label: string;
  startTime: string; // ISO string
  active: boolean;
  route: 'To Office' | 'From Office';
}

export interface Booking {
  id: string;
  employeeId: string;
  employeeName: string;
  timeslotId: string;
  timeslotStartTime: string;
  status: 'CONFIRMED' | 'CANCELLED';
  assignedCabId: string;
  assignedCabNumber: string;
  createdAt: string;
  /** From API: metro_to_office | office_to_metro for hasBookingForRouteToday */
  direction?: 'metro_to_office' | 'office_to_metro';
  /** From API: YYYY-MM-DD for today check */
  slot_date?: string;
  ticket_number?: string;
}

export interface DriverMessage {
  id: string;
  driverId: string;
  phone: string;
  timeslot: string;
  cabNumber: string;
  passengers: { employeeId: string; employeeName: string }[];
  timestamp: string;
  message: string;
}

export interface CabOccupancy {
  cabId: string;
  timeslotId: string;
  bookedSeats: number;
}

export interface CabSlot {
  id: string;
  timeslotId: string;
  cabId: string;
  driverId: string | null;
  active: boolean;
}

