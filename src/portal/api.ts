// Patient portal API: the contract between the portal screens and server/portal.js.
// All calls are same-origin with the patient session cookie (separate from staff sessions).
import {api} from '../lib/api';
import type {Appointment, Bill, Doctor, Hospital, LabOrder, LabTest, OpdHours, Patient, Visit} from '../lib/types';

export type Profile = Pick<Patient, 'id' | 'name' | 'age' | 'sex'>;
export type PortalDoctor = Pick<Doctor, 'id' | 'name' | 'dept' | 'fee' | 'room'> & {hours: OpdHours};
export type Branding = Pick<Hospital, 'name' | 'tag' | 'addr' | 'phone' | 'hfr'>;

/** After sign-in: the verified mobile, the patients registered on it, and what the portal needs everywhere. */
export type PortalMe = {phone: string; profiles: Profile[]; doctors: PortalDoctor[]; hosp: Branding};

/** One patient's own records. Lab results (`res`) are present only on Verified orders. */
export type PatientRecord = {
  patient: Patient;
  visits: Visit[]; // newest first
  drugs: {id: string; name: string; form: string}[]; // medicines named in the visits' prescriptions
  labs: LabOrder[]; // newest first
  tests: LabTest[]; // definitions for the tests in `labs`
  bills: Bill[]; // newest first
  appts: Appointment[]; // newest date first
  adms: {id: string; bed: string; doc: string; dx: string; adm: string; dis?: string; status: 'Admitted' | 'Discharged'}[];
};

export type Slot = {slot: string; free: boolean; state: 'free' | 'booked' | 'past'};
/** One day of a doctor's booking window. */
export type AvailDay = {date: string; isOpd: boolean; total: number; free: number; booked: number; first: string | null};
/** A doctor as the public booking page sees them: hours plus the next free time. */
export type PublicDoctor = PortalDoctor & {next: {date: string; slot: string} | null; freeToday: number; isOpdToday: boolean};

export const portal = {
  /** Sends a 6-digit OTP to the mobile. In demo mode the server returns it as `demoOtp` (no SMS is sent). */
  sendOtp: (phone: string) => api<{ok: true; demoOtp?: string; expiresIn: number}>('/portal/otp', {method: 'POST', body: {phone}}),
  verify: (phone: string, otp: string) => api<PortalMe>('/portal/verify', {method: 'POST', body: {phone, otp}}),
  /** 401 when not signed in. */
  me: () => api<PortalMe>('/portal/me'),
  logout: () => api<{ok: true}>('/portal/logout', {method: 'POST'}),
  /** Registers a new patient on the signed-in mobile; returns the new profile list. */
  register: (body: {name: string; age: number; sex: 'M' | 'F'; area: string; abha?: string}) =>
    api<{patient: Patient; profiles: Profile[]}>('/portal/register', {method: 'POST', body}),
  record: (pid: string) => api<PatientRecord>(`/portal/patient/${encodeURIComponent(pid)}`),
  /** Public: doctors with their next free slot, and the hospital's details. */
  demoPhone: () => api<{phone: string}>('/portal/demo').then(r => r.phone),
  doctors: () => api<{doctors: PublicDoctor[]; hosp: Branding; bookingDays: number}>('/portal/doctors'),
  /** Public: free-slot counts for each day of the booking window. */
  availability: (doc: string) => api<{days: AvailDay[]; next: {date: string; slot: string} | null}>(`/portal/availability?doc=${encodeURIComponent(doc)}`),
  /** Public: slots for a doctor on a date (YYYY-MM-DD); empty when the doctor has no OPD that day. */
  slots: (doc: string, date: string) => api<{slots: Slot[]}>(`/portal/slots?doc=${encodeURIComponent(doc)}&date=${date}`),
  book: (body: {pid: string; doc: string; date: string; slot: string; complaint: string}) =>
    api<{appt: Appointment}>('/portal/appointments', {method: 'POST', body}),
  cancel: (pid: string, id: string) => api<{appt: Appointment}>(`/portal/appointments/${encodeURIComponent(id)}/cancel`, {method: 'POST', body: {pid}}),
  /** Pays a bill's full due amount by UPI (simulated; no money moves). */
  pay: (pid: string, bill: string) => api<{bill: Bill}>('/portal/pay', {method: 'POST', body: {pid, bill}}),
};
