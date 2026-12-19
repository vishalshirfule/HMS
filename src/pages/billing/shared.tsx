// Billing helpers shared by the bill list, the invoice and the new-bill dialog.
import {Token} from '@astryxdesign/core/Token';
import type {Bill, HospitalState, PayMode} from '../../lib/types';
import {billDue, billGross, billGst, billPaid, billRefund, billStatus, billTaxable, fmtDayYear, fmtTime, inr, lineTotal, patientOf, payerLabel} from '../../lib/util';

export type TokenColor = 'default' | 'red' | 'orange' | 'yellow' | 'green' | 'teal' | 'cyan' | 'blue' | 'purple' | 'pink' | 'gray';

export const KINDS: Bill['kind'][] = ['OPD', 'IPD', 'Lab', 'Pharmacy', 'Procedure'];
export const MODES: PayMode[] = ['Cash', 'UPI', 'Card'];

export const kindColor = (k: Bill['kind']): TokenColor =>
  ({OPD: 'blue', IPD: 'purple', Lab: 'cyan', Pharmacy: 'green', Procedure: 'orange'} as const)[k];

export const modeColor = (m: PayMode): TokenColor => ({Cash: 'gray', UPI: 'purple', Card: 'blue', Insurance: 'teal'} as const)[m];

/** Rupees with paise, for rates and tax lines: ₹1,234.50 */
export const inr2 = (n: number) => '₹' + (n || 0).toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2});

export function BillStatusToken({bill}: {bill: Bill}) {
  const st = billStatus(bill);
  if (st === 'Due') return <Token label={`Due ${inr(billDue(bill))}`} size="sm" color="red" />;
  if (st === 'Refund due') return <Token label={`Refund ${inr(billRefund(bill))}`} size="sm" color="orange" />;
  if (st === 'Claim cover') return <Token label="Claim cover" size="sm" color="teal" />;
  return <Token label="Paid" size="sm" color="green" />;
}

/** Plain-text invoice for copying or messaging. */
export function invoiceText(S: HospitalState, b: Bill) {
  const p = patientOf(S, b.pid);
  const gst = billGst(b);
  const lines = [
    S.hosp.name,
    `${S.hosp.addr} · ${S.hosp.phone}`,
    `GSTIN ${S.hosp.gstin}`,
    '',
    `${gst > 0 ? 'TAX INVOICE' : 'BILL OF SUPPLY'} ${b.id} · ${fmtDayYear(b.day)}, ${fmtTime(b.t)}`,
    `Patient: ${p.name} (${p.id}) · Payer: ${payerLabel(p)}`,
    '',
    ...b.items.map(
      (x, i) => `${i + 1}. ${x.d} · ${x.q} × ${inr2(x.r)}${x.g ? ` + GST ${x.g}%` : ''} = ${inr2(lineTotal(x.q, x.r, x.g))}`,
    ),
    '',
    `Taxable value: ${inr2(billTaxable(b))}`,
    `GST: ${inr2(gst)}`,
    ...(b.disc ? [`Discount: −${inr2(b.disc)}`] : []),
    `Total: ${inr2(billGross(b))}`,
    ...(b.cover ? [`Insurer / PM-JAY cover: −${inr2(b.cover)}`] : []),
    `Paid: ${inr2(billPaid(b))}${b.pays.length ? ` (${b.pays.map(x => `${x.refund ? 'Refund ' : ''}${x.m} ${inr(x.a)}`).join(', ')})` : ''}`,
    billRefund(b) ? `Refund due to patient: ${inr(billRefund(b))}` : `Balance due: ${inr(billDue(b))}`,
  ];
  return lines.join('\n');
}
