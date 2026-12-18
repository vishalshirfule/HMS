// Pharmacy-only helpers: expiry status, prescription quantities and bill lines.
import type {BillItem, Drug} from '../../lib/types';
import {daysBetween, today} from '../../lib/util';

/** Forms dispensed as a single unit regardless of dose (a bottle, a vial, a bag). */
const UNIT_FORMS = ['Syrup', 'Inj', 'Vial', 'IV'];

/** Rupees with paise, for MRPs: ₹19.60 */
export const inr2 = (n: number) => '₹' + (n || 0).toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2});

export const daysToExpiry = (d: Drug) => daysBetween(today(), d.exp);
export const isExpired = (d: Drug) => daysToExpiry(d) < 0;
export const isNearExpiry = (d: Drug) => {
  const n = daysToExpiry(d);
  return n >= 0 && n <= 90;
};
export const isLow = (d: Drug) => d.stock < d.reorder;

/** Units to dispense: '1-0-1' × 5 days → 10; 'SOS' → 6; syrups, injections and IV fluids → 1. */
export function rxQty(dose: string, days: number, form: string) {
  if (UNIT_FORMS.includes(form)) return 1;
  if (/sos/i.test(dose)) return 6;
  const perDay = dose
    .split(/[-–]/)
    .map(x => parseFloat(x.replace('½', '.5')))
    .reduce((s, x) => s + (Number.isFinite(x) ? x : 0), 0);
  return Math.max(1, Math.ceil((perDay || 1) * Math.max(1, days || 1)));
}

/** A pharmacy bill line: MRP is GST-inclusive, so the rate is MRP less GST. */
export const drugBillItem = (d: Drug, q: number): BillItem => ({
  d: `${d.name} (${d.batch})`,
  q,
  r: Math.round((d.mrp / (1 + d.gst / 100)) * 100) / 100,
  g: d.gst,
});
