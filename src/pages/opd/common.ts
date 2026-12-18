// Small OPD helpers shared by the queue and its dialogs.
import type {Visit} from '../../lib/types';

export const DOSES = ['1-0-1', '1-1-1', '1-0-0', '0-0-1', 'SOS'];
export const DOSE_TEXT: Record<string, string> = {
  '1-0-1': 'Morning and night',
  '1-1-1': 'Three times a day',
  '1-0-0': 'Once in the morning',
  '0-0-1': 'Once at night',
  SOS: 'Only when needed',
};
export const FOLLOW_UPS = ['none', '3', '7', '15', '30'];

/** "Dr. Kulkarni" from "Dr. Meera Kulkarni". */
export const drSurname = (name?: string) => (name ? `Dr. ${name.split(' ').slice(-1)[0]}` : '—');

export const visitColor = (s: Visit['status']) => (s === 'Waiting' ? 'orange' : s === 'In consultation' ? 'blue' : 'green');

/** Tablets to dispense for a dose pattern over n days (SOS: up to 1 a day). */
export const doseQty = (dose: string, days: number) =>
  dose === 'SOS' ? days : dose.split('-').reduce((s, x) => s + Number(x || 0), 0) * days;
