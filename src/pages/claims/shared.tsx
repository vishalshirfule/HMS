// Claim helpers: stage order and colours, IRDAI clocks, log formatting and the FHIR claim bundle.
import {Token} from '@astryxdesign/core/Token';
import {Text} from '@astryxdesign/core/Text';
import type {Admission, Claim, ClaimStage, HospitalState} from '../../lib/types';
import {daysBetween, inr, patientOf, sinceText, today} from '../../lib/util';

export const STAGES: ClaimStage[] = ['Pre-auth sent', 'Pre-auth approved', 'Query raised', 'Discharge approval', 'Claim submitted', 'Settled'];

export const REASONS = [
  'Proportionate room-rent deduction',
  'Non-payable consumables',
  'Stay beyond package days',
  'Investigation not covered',
  'Pharmacy above package limit',
];

/** What the desk can do about each kind of deduction. */
export const REASON_TIPS: Record<string, string> = {
  'Proportionate room-rent deduction': 'Match the room category to the policy room-rent limit at admission.',
  'Non-payable consumables': 'Bill consumables inside the package or collect them from the patient at discharge.',
  'Stay beyond package days': 'Send an enhancement with case notes before the package days run out.',
  'Investigation not covered': 'Attach reports that tie each test to the diagnosis.',
  'Pharmacy above package limit': 'Request an enhancement as soon as pharmacy crosses the package limit.',
};

type Color = 'blue' | 'cyan' | 'orange' | 'purple' | 'yellow' | 'green' | 'red';
export const stageColor = (s: ClaimStage): Color =>
  (
    {
      'Pre-auth sent': 'blue',
      'Pre-auth approved': 'cyan',
      'Query raised': 'orange',
      'Discharge approval': 'purple',
      'Claim submitted': 'yellow',
      Settled: 'green',
      Rejected: 'red',
    } as const
  )[s];

export const isOpen = (c: Claim) => c.stage !== 'Settled' && c.stage !== 'Rejected';
export const claimValue = (c: Claim) => c.approved || c.est;

export const admOf = (S: HospitalState, c: Claim): Admission | undefined => S.adms.find(a => a.id === c.ip);
export const pkgOf = (S: HospitalState, c: Claim) => S.packages.find(p => p.code === c.pkg);

/** IRDAI clocks: 1 hour for a cashless pre-auth decision, 3 hours for discharge approval. */
export function irdaiClock(c: Claim, now: number) {
  // IRDAI's 1-hour cashless and 3-hour discharge limits bind health insurers, not PM-JAY (which follows NHA/state timelines).
  if (c.scheme === 'PM-JAY') return null;
  const start = c.stage === 'Pre-auth sent' ? c.preT : c.stage === 'Discharge approval' ? c.disT : undefined;
  if (!start) return null;
  const limit = c.stage === 'Pre-auth sent' ? 60 : 180;
  const mins = Math.max(0, Math.round((now - start) / 60000));
  return {mins, limit, isOver: mins > limit, text: sinceText(start, now), limitText: c.stage === 'Pre-auth sent' ? '1 h' : '3 h'};
}

export function ClockCell({c, adm, now}: {c: Claim; adm?: Admission; now: number}) {
  const k = irdaiClock(c, now);
  if (k)
    return k.isOver ? (
      <Token label={`${k.text} · over ${k.limitText}`} size="sm" color="red" />
    ) : (
      <Text hasTabularNumbers>
        {k.text}{' '}
        <Text type="supporting" color="secondary">
          of {k.limitText}
        </Text>
      </Text>
    );
  if (c.stage === 'Settled' && c.sub && c.setDay)
    return (
      <Text type="supporting" color="secondary">
        Settled in {daysBetween(c.sub, c.setDay)} d
      </Text>
    );
  const from = c.sub || adm?.adm;
  if (!from) return <Text color="secondary">—</Text>;
  const n = daysBetween(from, today());
  return (
    <Text hasTabularNumbers>
      {n} d{' '}
      <Text type="supporting" color="secondary">
        {c.sub ? 'since submission' : 'since admission'}
      </Text>
    </Text>
  );
}

/** Older log lines carry bare rupee numbers; show them as ₹. */
export const prettyLog = (txt: string) => txt.replace(/\b(estimate|for|Settled|deducted|to) (\d{3,})\b/g, (_, w, n) => `${w} ${inr(Number(n))}`);

/** A plausible FHIR R4 Claim resource for the claim, as NHCX would carry it. */
export function fhirClaim(S: HospitalState, c: Claim) {
  const p = patientOf(S, c.pid);
  const a = admOf(S, c);
  const pk = pkgOf(S, c);
  const isPreauth = c.stage === 'Pre-auth sent' || c.stage === 'Pre-auth approved' || (c.stage === 'Query raised' && !c.approved);
  const amount = claimValue(c);
  const resource = {
    resourceType: 'Claim',
    id: c.id,
    meta: {profile: ['https://nrces.in/ndhm/fhir/r4/StructureDefinition/Claim']},
    identifier: [{system: `https://facility.abdm.gov.in/${S.hosp.hfr}/claims`, value: c.id}],
    status: 'active',
    type: {coding: [{system: 'http://terminology.hl7.org/CodeSystem/claim-type', code: 'institutional', display: 'Institutional'}]},
    use: isPreauth ? 'preauthorization' : 'claim',
    patient: {
      reference: `Patient/${p.id}`,
      display: p.name,
      ...(p.abha ? {identifier: {system: 'https://healthid.abdm.gov.in', value: p.abha}} : {}),
    },
    created: new Date(c.preT || Date.now()).toISOString(),
    insurer: {display: c.payer},
    provider: {identifier: {system: 'https://facility.abdm.gov.in', value: S.hosp.hfr}, display: S.hosp.name},
    priority: {coding: [{system: 'http://terminology.hl7.org/CodeSystem/processpriority', code: 'normal'}]},
    insurance: [{sequence: 1, focal: true, identifier: {value: c.member}, coverage: {display: `${c.payer} · ${c.tpa}`}}],
    ...(a ? {diagnosis: [{sequence: 1, diagnosisCodeableConcept: {text: a.dx}}], supportingInfo: [{sequence: 1, category: {text: 'admission'}, timingPeriod: {start: a.adm, ...(a.dis ? {end: a.dis} : {})}}]} : {}),
    item: [
      {
        sequence: 1,
        productOrService: {coding: [{system: c.scheme === 'PM-JAY' ? 'https://pmjay.gov.in/hbp' : 'https://irdai.gov.in/packages', code: c.pkg, display: pk?.name || c.pkg}]},
        unitPrice: {value: amount, currency: 'INR'},
        net: {value: amount, currency: 'INR'},
      },
    ],
    total: {value: amount, currency: 'INR'},
  };
  return JSON.stringify(resource, null, 2);
}
