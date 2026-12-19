// Shared, read-only helpers for every page. Page-specific helpers belong in the page file.
import type {Admission, Bill, Claim, HospitalState, Patient, Payment, Ward} from './types';

const pad = (n: number) => String(n).padStart(2, '0');
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** Today's local date, 'YYYY-MM-DD'. */
export const today = () => ymd(new Date());
export const parseDay = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const addDays = (s: string, n: number) => {
  const d = parseDay(s);
  d.setDate(d.getDate() + n);
  return ymd(d);
};
/** Whole days from a to b (b later = positive). */
export const daysBetween = (a: string, b: string) => Math.round((parseDay(b).getTime() - parseDay(a).getTime()) / 864e5);

export const fmtDay = (s?: string) => (s ? parseDay(s).toLocaleDateString('en-IN', {day: 'numeric', month: 'short'}) : '—');
export const fmtDayYear = (s?: string) => (s ? parseDay(s).toLocaleDateString('en-IN', {day: 'numeric', month: 'short', year: 'numeric'}) : '—');
export const fmtTime = (ms?: number) => (ms ? new Date(ms).toLocaleTimeString('en-IN', {hour: 'numeric', minute: '2-digit'}) : '—');
/** "42 min" / "3 h 05 min" since a time. */
export const sinceText = (ms: number, now = Date.now()) => {
  const m = Math.max(0, Math.round((now - ms) / 60000));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${pad(m % 60)} min`;
};

/** Indian rupee format: ₹1,23,456 */
export const inr = (n: number) => '₹' + Math.round(n || 0).toLocaleString('en-IN');
/** Compact: ₹1.2 L, ₹3.4 Cr */
export const inrShort = (n: number) =>
  n >= 1e7 ? `₹${(n / 1e7).toFixed(1)} Cr` : n >= 1e5 ? `₹${(n / 1e5).toFixed(1)} L` : inr(n);
export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

// Billing
export const lineTotal = (q: number, r: number, g: number) => q * r * (1 + g / 100);
export const billGross = (b: Bill) => sum(b.items.map(x => lineTotal(x.q, x.r, x.g))) - (b.disc || 0);
export const billTaxable = (b: Bill) => sum(b.items.map(x => x.q * x.r));
export const billGst = (b: Bill) => sum(b.items.map(x => (x.q * x.r * x.g) / 100));
export const billPaid = (b: Bill) => sum(b.pays.map(p => p.a));
/** What the patient still owes (insurer/PM-JAY cover excluded). */
export const billDue = (b: Bill) => Math.max(0, Math.round(billGross(b) - (b.cover || 0) - billPaid(b)));
/** What the hospital owes back to the patient: payments (usually deposits) above what they owe. */
export const billRefund = (b: Bill) => Math.max(0, Math.round(billPaid(b) - (billGross(b) - (b.cover || 0))));
export const billStatus = (b: Bill) => (billDue(b) > 0 ? 'Due' : billRefund(b) > 0 ? 'Refund due' : b.cover > 0 ? 'Claim cover' : 'Paid');

/** GST on room rent: 5% for non-ICU rooms above ₹5,000 a day, else exempt. */
export const roomGst = (w: Ward) => (!w.icu && w.rate > 5000 ? 5 : 0);
export const wardOfBed = (S: HospitalState, bed: string) => S.wards.find(w => w.id === bed.split('-')[0]);
/** Single-sex general wards: the male ward (GM) takes men, the female ward (GF) takes women. */
export const bedFitsSex = (bed: string, sex: 'M' | 'F') => !(bed.startsWith('GM-') && sex === 'F') && !(bed.startsWith('GF-') && sex === 'M');
export const bedIds = (S: HospitalState) => S.wards.flatMap(w => Array.from({length: w.n}, (_, i) => `${w.id}-${pad(i + 1)}`));
export const occupiedBeds = (S: HospitalState) => new Map(S.adms.filter(a => a.status === 'Admitted').map(a => [a.bed, a]));
/** Days of stay, counting the admission day (admitted today = day 1). */
export const stayDays = (a: Admission, end = today()) => Math.max(1, daysBetween(a.adm, a.dis || end) + 1);

/** Running bill lines for an admission: room rent plus every charge. */
export const admissionLines = (S: HospitalState, a: Admission) => {
  const w = wardOfBed(S, a.bed);
  const days = stayDays(a);
  // The rate fixed at admission/transfer; older records without one use the ward's current rate.
  const rate = a.rate ?? w?.rate ?? 0;
  const lines = w ? [{d: `${w.name} room rent × ${days} days`, q: days, r: rate, g: roomGst({...w, rate})}] : [];
  // One line per tariff code; daily items at one rate keep qty x rate, varying amounts collapse to one total.
  const grouped = new Map<string, {d: string; q: number; total: number; rates: Set<number>}>();
  for (const c of a.charges) {
    const g = grouped.get(c.code) || {d: c.d, q: 0, total: 0, rates: new Set<number>()};
    g.q += c.q;
    g.total += c.q * c.r;
    g.rates.add(c.r);
    grouped.set(c.code, g);
  }
  const charges = [...grouped.values()].map(g =>
    g.rates.size === 1 ? {d: g.d, q: g.q, r: [...g.rates][0], g: 0} : {d: g.d, q: 1, r: g.total, g: 0},
  );
  return [...lines, ...charges];
};

/** Every payment received: bill payments plus IPD deposits. */
export const allPayments = (S: HospitalState): Payment[] => [
  ...S.bills.flatMap(b => b.pays),
  ...S.adms.flatMap(a => a.deps),
];

// Lookups
export const patientOf = (S: HospitalState, id: string): Patient =>
  S.patients.find(p => p.id === id) || ({id, name: 'Unknown patient', sex: 'M', age: 0, phone: '', area: '', payer: 'Cash', reg: ''} as Patient);
export const doctorOf = (S: HospitalState, id: string) => S.doctors.find(d => d.id === id);
export const claimOf = (S: HospitalState, id?: string): Claim | undefined => (id ? S.claims.find(c => c.id === id) : undefined);
export const ageSex = (p: Patient) => `${p.age} y · ${p.sex}`;
export const payerLabel = (p: Patient) => (p.payer === 'Insurance' ? p.ins || 'Insurance' : p.payer);

/** Badge/Token colour for each payer. */
export const payerColor = (p: string): 'teal' | 'blue' | 'gray' =>
  p === 'PM-JAY' ? 'teal' : p === 'Insurance' ? 'blue' : 'gray';
