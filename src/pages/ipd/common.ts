// Helpers shared by the ward board, admission dialog and IPD case drawer.
import type {Admission, ClaimStage, HospitalState} from '../../lib/types';
import {admissionLines, claimOf, daysBetween, lineTotal, sum, today} from '../../lib/util';

export const NURSES = ['Sr. Sushma', 'Sr. Rinku', 'Br. Akash', 'Sr. Teresa'];

/** Claim document checklist, in the order the claims desk uses. */
export const DOC_KEYS = [
  'ID proof / ABHA', 'Policy card or PM-JAY e-card', 'Signed pre-auth form', 'Doctor notes & diagnosis', 'Investigation reports',
  'Cost estimate', 'Discharge summary', 'Final bill & receipts', 'Implant sticker / invoice',
];

export const CONDITIONS = ['Improved, stable', 'Stable', 'Referred to higher centre', 'Discharged against medical advice'];

export const stageColor = (s?: ClaimStage): 'orange' | 'green' | 'red' | 'purple' | 'blue' | 'teal' | 'gray' =>
  s === 'Pre-auth sent' ? 'orange'
  : s === 'Pre-auth approved' ? 'green'
  : s === 'Query raised' || s === 'Rejected' ? 'red'
  : s === 'Discharge approval' ? 'purple'
  : s === 'Claim submitted' ? 'blue'
  : s === 'Settled' ? 'teal'
  : 'gray';

/** Day of stay as the ward counts it: admission day is day 1. */
export const dayOfStay = (a: Admission) => daysBetween(a.adm, a.dis || today()) + 1;

/** Running bill of an admission, with what the payer covers and what the patient still owes. */
export function runningBill(S: HospitalState, a: Admission) {
  const lines = admissionLines(S, a);
  const gross = Math.round(sum(lines.map(l => lineTotal(l.q, l.r, l.g))));
  const gst = Math.round(sum(lines.map(l => (l.q * l.r * l.g) / 100)));
  const deps = sum(a.deps.map(d => d.a));
  const claim = claimOf(S, a.claim);
  // PM-JAY pays the package rate; anything above it cannot be charged to the patient, so the hospital absorbs it.
  const pkg = claim ? claim.approved || claim.est : gross;
  const cover = a.payer === 'PM-JAY' ? Math.min(gross, pkg) : a.payer === 'Insurance' && claim ? Math.min(gross, claim.approved || claim.est) : 0;
  const writeOff = a.payer === 'PM-JAY' ? Math.max(0, gross - pkg) : 0;
  const balance = Math.round(gross - cover - writeOff - deps);
  return {lines, gross, gst, deps, claim, cover, writeOff, balance};
}

/** The package an admission's claim is booked under, if any. */
export const packageOf = (S: HospitalState, a: Admission) => {
  const c = claimOf(S, a.claim);
  return c ? S.packages.find(p => p.code === c.pkg) : undefined;
};
