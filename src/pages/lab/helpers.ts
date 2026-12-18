// Laboratory-only helpers: status colours, reference ranges and abnormal flags.
import type {LabOrder, LabTest} from '../../lib/types';

export type LabStatus = LabOrder['status'];
/** Sample collection time; kept on the order record by this page only. */
export type LabOrderWithSample = LabOrder & {colT?: number};

export const STATUSES: LabStatus[] = ['Ordered', 'Sample collected', 'Result entered', 'Verified'];

export const statusColor = (s: LabStatus): 'orange' | 'blue' | 'purple' | 'green' =>
  s === 'Ordered' ? 'orange' : s === 'Sample collected' ? 'blue' : s === 'Result entered' ? 'purple' : 'green';

/** 'H' above range, 'L' below, '' within. */
export const flagOf = (v: number | undefined | null, lo: number, hi: number) =>
  v === undefined || v === null || !Number.isFinite(v) ? '' : v > hi ? 'H' : v < lo ? 'L' : '';

/** Numbers as a lab prints them: 7,450 or 1.8 */
export const fmtVal = (v: number) => v.toLocaleString('en-IN', {maximumFractionDigits: 2});
export const fmtRange = (lo: number, hi: number, unit: string) => `${fmtVal(lo)}–${fmtVal(hi)} ${unit}`;

export const isAbnormal = (o: LabOrder, t?: LabTest) =>
  !!(o.res && t && t.p.some(([n, , lo, hi]) => flagOf(o.res?.[n], lo, hi)));
