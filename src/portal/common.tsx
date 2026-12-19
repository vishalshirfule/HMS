// Shared pieces for the patient portal: session context, error text, lookups and the document letterhead.
import {createContext, useContext, type ReactNode} from 'react';
import {Heading} from '@astryxdesign/core/Heading';
import {Text} from '@astryxdesign/core/Text';
import {HStack} from '@astryxdesign/core/HStack';
import {VStack} from '@astryxdesign/core/VStack';
import {StackItem} from '@astryxdesign/core/Stack';
import {ApiError} from '../lib/api';
import type {Appointment, LabOrder} from '../lib/types';
import type {Branding, PatientRecord, PortalDoctor, PortalMe} from './api';

/** What every signed-in portal screen needs. */
export type PortalSession = {
  me: PortalMe;
  /** Call with any caught error: a 401 sends the patient back to sign in. Returns the text to show. */
  fail: (e: unknown) => string;
};

export const PortalContext = createContext<PortalSession | null>(null);

export function usePortal(): PortalSession {
  const s = useContext(PortalContext);
  if (!s) throw new Error('usePortal must be used inside the signed-in portal');
  return s;
}

/** Plain-English text for an API error. */
export function errorText(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.status === 0) return 'Cannot reach the hospital server. Check your internet connection and try again.';
    if (e.status === 401) return 'Your session has ended. Please sign in again.';
    return e.message || 'Something went wrong. Please try again.';
  }
  return e instanceof Error ? e.message : 'Something went wrong. Please try again.';
}

export const isUnauthorised = (e: unknown) => e instanceof ApiError && e.status === 401;

export const firstName = (name: string) => name.trim().split(/\s+/)[0] || name;

export const doctorById = (doctors: PortalDoctor[], id: string) => doctors.find(d => d.id === id);
export const doctorName = (doctors: PortalDoctor[], id: string) => doctorById(doctors, id)?.name || 'Hospital doctor';

/** The record may later carry medicine names; until then the prescription shows the medicine code. */
type RecordWithDrugs = PatientRecord & {drugs?: {id: string; name: string; form?: string}[]};
export const drugName = (rec: PatientRecord, id: string) => {
  const d = (rec as RecordWithDrugs).drugs?.find(x => x.id === id);
  return d ? (d.form ? `${d.form}. ${d.name}` : d.name) : id;
};

export const DOSE_TEXT: Record<string, string> = {
  '1-0-1': 'Morning and night',
  '1-1-1': 'Three times a day',
  '1-0-0': 'Once in the morning',
  '0-0-1': 'Once at night',
  SOS: 'Only when needed',
};

export const testName = (rec: PatientRecord, o: LabOrder) => rec.tests.find(t => t.code === o.test)?.name || o.test;

/** 'H' above range, 'L' below, '' within. */
export const flagOf = (v: number | undefined, lo: number, hi: number) =>
  v === undefined || v === null || !Number.isFinite(v) ? '' : v > hi ? 'H' : v < lo ? 'L' : '';
export const fmtVal = (v: number) => v.toLocaleString('en-IN', {maximumFractionDigits: 2});

export const apptColor = (s: Appointment['status']): 'blue' | 'green' | 'gray' =>
  s === 'Booked' ? 'blue' : s === 'Checked in' ? 'green' : 'gray';

/** "Mon 21 Dec" */
export const dayLabel = (ymd: string) => {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return `${dt.toLocaleDateString('en-IN', {weekday: 'short'})} ${dt.toLocaleDateString('en-IN', {day: 'numeric', month: 'short'})}`;
};

/** Hospital letterhead at the top of a prescription or report. */
export function Letterhead({hosp, docTitle}: {hosp: Branding; docTitle: string}) {
  return (
    <VStack gap={3}>
      <HStack gap={4} wrap="wrap" vAlign="start">
        <StackItem size="fill">
          <VStack gap={0.5}>
            <Heading level={3}>{hosp.name}</Heading>
            <Text type="supporting" color="secondary">
              {[hosp.tag, hosp.addr].filter(Boolean).join(' · ')}
            </Text>
          </VStack>
        </StackItem>
        <VStack gap={0.5}>
          {hosp.phone ? (
            <Text type="supporting" color="secondary">
              {`Phone ${hosp.phone}`}
            </Text>
          ) : null}
          {hosp.hfr ? (
            <Text type="supporting" color="secondary">
              {`ABDM facility ID ${hosp.hfr}`}
            </Text>
          ) : null}
        </VStack>
      </HStack>
      <Text type="label" weight="semibold">
        {docTitle}
      </Text>
    </VStack>
  );
}

/** A small caption above a value, for document bodies. */
export function DocField({label, children}: {label: string; children: ReactNode}) {
  return (
    <VStack gap={0.5}>
      <Text type="label" color="secondary">
        {label}
      </Text>
      <Text>{children}</Text>
    </VStack>
  );
}
