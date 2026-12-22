// @ts-check
// OPD hours and appointment slots, shared by the browser and the server.

/** @typedef {{days: number[], from: string, to: string, slot: number}} OpdHours  days: 0 = Sunday … 6 = Saturday; slot in minutes */

/** Hours for doctors that have none set (by their position in the list). */
export const DEFAULT_HOURS = /** @type {OpdHours[]} */ ([
  {days: [1, 2, 3, 4, 5, 6], from: '10:00', to: '13:00', slot: 15},
  {days: [1, 2, 3, 4, 5, 6], from: '11:00', to: '14:00', slot: 15},
  {days: [1, 2, 3, 4, 5, 6], from: '09:30', to: '13:30', slot: 10},
  {days: [1, 3, 5], from: '16:00', to: '19:00', slot: 15},
  {days: [1, 2, 3, 4, 5, 6], from: '17:00', to: '20:00', slot: 15},
]);

export const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** How far ahead patients may book. */
export const BOOKING_DAYS = 14;

/**
 * @param {{id: string, opd?: OpdHours}} doc
 * @param {{id: string}[]} doctors
 * @returns {OpdHours}
 */
export function hoursOf(doc, doctors) {
  if (doc.opd) return doc.opd;
  const i = Math.max(0, doctors.findIndex(d => d.id === doc.id));
  return DEFAULT_HOURS[i % DEFAULT_HOURS.length];
}

/** "Mon–Sat · 10:00–13:00" */
export function hoursText(/** @type {OpdHours} */ h) {
  const d = [...h.days].sort((a, b) => a - b);
  const run = d.length > 2 && d.every((x, i) => i === 0 || x === d[i - 1] + 1);
  const days = run ? `${DAY_NAMES[d[0]]}–${DAY_NAMES[d[d.length - 1]]}` : d.map(x => DAY_NAMES[x]).join(', ');
  return `${days} · ${fmt12(h.from)}–${fmt12(h.to)}`;
}

const toMin = (/** @type {string} */ hm) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));
const toHm = (/** @type {number} */ m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/** "14:30" → "2:30 pm" */
export function fmt12(/** @type {string} */ hm) {
  const m = toMin(hm);
  const h = Math.floor(m / 60);
  return `${((h + 11) % 12) + 1}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

/**
 * Slots for one doctor on one date. A slot is free when no active booking holds it and, for today,
 * it starts at least 30 minutes from now. `state` says why a slot is not free: booked, or past (too soon today).
 * @param {OpdHours} hours
 * @param {string} date  YYYY-MM-DD (local)
 * @param {{doc: string, date: string, slot: string, status: string}[]} appts
 * @param {string} docId
 * @param {Date} [now]
 * @returns {{slot: string, free: boolean, state: 'free' | 'booked' | 'past'}[]}
 */
export function slotsFor(hours, date, appts, docId, now = new Date()) {
  const [y, mo, d] = date.split('-').map(Number);
  const weekday = new Date(y, mo - 1, d).getDay();
  if (!hours.days.includes(weekday)) return [];
  const taken = new Set(appts.filter(a => a.doc === docId && a.date === date && a.status !== 'Cancelled').map(a => a.slot));
  const pad = (/** @type {number} */ n) => String(n).padStart(2, '0');
  const isToday = date === `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const out = [];
  for (let m = toMin(hours.from); m + hours.slot <= toMin(hours.to); m += hours.slot) {
    const slot = toHm(m);
    const state = /** @type {'free' | 'booked' | 'past'} */ (isToday && m < nowMin + 30 ? 'past' : taken.has(slot) ? 'booked' : 'free');
    out.push({slot, free: state === 'free', state});
  }
  return out;
}

/** YYYY-MM-DD for a local date, n days after `from`. */
export function ymdPlus(/** @type {Date} */ from, /** @type {number} */ n) {
  const x = new Date(from.getFullYear(), from.getMonth(), from.getDate() + n);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
}

/**
 * Free-slot counts for the booking window, one entry per calendar day (OPD days and closed days alike),
 * and the first free slot overall.
 * @param {OpdHours} hours
 * @param {{doc: string, date: string, slot: string, status: string}[]} appts
 * @param {string} docId
 * @param {Date} [now]
 */
export function availabilityFor(hours, appts, docId, now = new Date()) {
  /** @type {{date: string, isOpd: boolean, total: number, free: number, booked: number, first: string | null}[]} */
  const days = [];
  /** @type {{date: string, slot: string} | null} */
  let next = null;
  for (let i = 0; i < BOOKING_DAYS; i++) {
    const date = ymdPlus(now, i);
    const slots = slotsFor(hours, date, appts, docId, now);
    const free = slots.filter(s => s.free);
    const booked = slots.filter(s => s.state === 'booked').length;
    days.push({date, isOpd: slots.length > 0, total: slots.length, free: free.length, booked, first: free[0]?.slot ?? null});
    if (!next && free.length) next = {date, slot: free[0].slot};
  }
  return {days, next};
}

/** Morning before 12, afternoon 12–5 pm, evening from 5 pm. */
export function partOfDay(/** @type {string} */ hm) {
  const h = Number(hm.slice(0, 2));
  return h < 12 ? 'Morning' : h < 17 ? 'Afternoon' : 'Evening';
}

/** Last 10 digits of a phone number, or '' when it has fewer. */
export const phone10 = (/** @type {string} */ s) => {
  const d = String(s || '').replace(/\D/g, '');
  return d.length >= 10 ? d.slice(-10) : '';
};
