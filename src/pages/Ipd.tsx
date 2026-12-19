// Wards & IPD: live bed board by ward, admissions with pre-auth, the IPD case drawer, and discharge.
import {useMemo, useState} from 'react';
import {Grid} from '@astryxdesign/core/Grid';
import {Card} from '@astryxdesign/core/Card';
import {ClickableCard} from '@astryxdesign/core/ClickableCard';
import {Table} from '@astryxdesign/core/Table';
import {Toolbar} from '@astryxdesign/core/Toolbar';
import {SegmentedControl, SegmentedControlItem} from '@astryxdesign/core/SegmentedControl';
import {ProgressBar} from '@astryxdesign/core/ProgressBar';
import {Button} from '@astryxdesign/core/Button';
import {Heading} from '@astryxdesign/core/Heading';
import {Text} from '@astryxdesign/core/Text';
import {Token} from '@astryxdesign/core/Token';
import {EmptyState} from '@astryxdesign/core/EmptyState';
import {HStack} from '@astryxdesign/core/HStack';
import {VStack} from '@astryxdesign/core/VStack';
import {StackItem} from '@astryxdesign/core/Stack';
import {PatientLink} from '../components/PatientLink';
import {useStore} from '../store';
import {Page, Panel, Stat} from '../components/Page';
import type {Admission, Ward} from '../lib/types';
import {bedIds, claimOf, doctorOf, fmtTime, inr, occupiedBeds, patientOf, payerColor, roomGst, stayDays, today} from '../lib/util';
import {drSurname} from './opd/common';
import {dayOfStay, packageOf, stageColor} from './ipd/common';
import {AdmitDialog} from './ipd/AdmitDialog';
import {CaseDrawer} from './ipd/CaseDrawer';
import {DischargeSummaryDialog} from './ipd/DischargeSummaryDialog';

export default function Ipd() {
  const {S, openPatient, role} = useStore();
  // Admission takes the deposit, so nursing does not admit.
  const canAdmit = role !== 'Nurse';
  const [show, setShow] = useState('all');
  const [admit, setAdmit] = useState<{key: number; bed?: string} | null>(null);
  const [caseId, setCaseId] = useState<string | null>(null);
  const [summaryId, setSummaryId] = useState<string | null>(null);

  const day = today();
  const occ = useMemo(() => occupiedBeds(S), [S]);
  const beds = useMemo(() => bedIds(S), [S]);
  const inpatients = [...occ.values()];
  const icu = S.wards.filter(w => w.icu);
  const icuN = icu.reduce((s, w) => s + w.n, 0);
  const icuOcc = inpatients.filter(a => icu.some(w => a.bed.startsWith(w.id + '-'))).length;
  const admittedToday = S.adms.filter(a => a.adm === day);
  const awaitingApproval = inpatients.filter(a => claimOf(S, a.claim)?.stage === 'Discharge approval');
  const expected = inpatients.filter(a => {
    if (claimOf(S, a.claim)?.stage === 'Discharge approval') return true;
    // Fixed-length packages only: per-day packages (medical, paediatric) have no set length of stay.
    const pk = packageOf(S, a);
    return !!pk && !/per day/i.test(pk.name) && stayDays(a) >= pk.days;
  });
  const dischargedToday = S.adms.filter(a => a.status === 'Discharged' && a.dis === day);

  const openAdmit = (bed?: string) => canAdmit && setAdmit({key: Date.now(), bed});

  return (
    <Page
      title="Wards & IPD"
      subtitle={`${S.wards.length} wards · ${beds.length} beds · tap a bed to open the case${canAdmit ? ' or admit' : ''}`}
      actions={canAdmit ? <Button label="Admit patient" variant="primary" onClick={() => openAdmit()} isDisabled={occ.size >= beds.length} /> : undefined}>
      <Grid columns={{minWidth: 180}} gap={4}>
        <Stat
          label="Beds occupied"
          value={`${occ.size}/${beds.length}`}
          note={`${Math.round((occ.size / Math.max(1, beds.length)) * 100)}% occupancy · ${beds.length - occ.size} free`}
        />
        <Stat
          label="Admissions today"
          value={admittedToday.length}
          note={`${admittedToday.filter(a => claimOf(S, a.claim)?.stage === 'Pre-auth sent').length} pre-auth awaiting insurer`}
        />
        <Stat label="Expected discharges" value={expected.length} note={`${awaitingApproval.length} awaiting approval · ${expected.length - awaitingApproval.length} at package length`} />
        <Stat label="ICU occupancy" value={`${icuOcc}/${icuN}`} note={icuN - icuOcc ? `${icuN - icuOcc} ICU beds free` : 'ICU full: plan step-down'} />
      </Grid>

      <Toolbar
        label="Bed board filters"
        startContent={
          <Text color="secondary">
            {dischargedToday.length ? `${dischargedToday.length} discharged today` : 'No discharges yet today'}
          </Text>
        }
        endContent={
          <SegmentedControl label="Show beds" value={show} onChange={setShow}>
            <SegmentedControlItem value="all" label="All beds" />
            <SegmentedControlItem value="occupied" label="Occupied" />
            <SegmentedControlItem value="free" label="Available" />
          </SegmentedControl>
        }
      />

      {S.wards.map(w => (
        <WardSection
          key={w.id}
          ward={w}
          beds={beds.filter(b => b.startsWith(w.id + '-')).filter(b => show === 'all' || (show === 'free' ? !occ.has(b) : occ.has(b)))}
          occ={occ}
          onOpenCase={setCaseId}
          onAdmit={openAdmit}
        />
      ))}

      <Panel title="Discharged today">
        <Table
          idKey="id"
          data={dischargedToday}
          emptyState={<EmptyState title="No discharges yet today" description="Discharge a patient from the case drawer to see the summary here." isCompact />}
          columns={[
            {
              key: 'pid',
              header: 'Patient',
              renderCell: a => <PatientLink id={a.pid} name={patientOf(S, a.pid).name} />,
            },
            {key: 'id', header: 'IP no.'},
            {key: 'bed', header: 'Bed'},
            {key: 'dx', header: 'Diagnosis', renderCell: a => a.summary?.finalDx || a.dx},
            {key: 'payer', header: 'Payer', renderCell: a => <Token label={a.payer} size="sm" color={payerColor(a.payer)} />},
            {key: 'claim', header: 'Claim', renderCell: a => {
              const c = claimOf(S, a.claim);
              return c ? <Token label={c.stage} size="sm" color={stageColor(c.stage)} /> : <Text color="secondary">—</Text>;
            }},
            {key: 'act', header: '', align: 'end', renderCell: a => <Button label="Summary" size="sm" onClick={() => setSummaryId(a.id)} />},
          ]}
        />
      </Panel>

      {admit ? (
        <AdmitDialog
          key={admit.key}
          initialBed={admit.bed}
          onClose={() => setAdmit(null)}
          onAdmitted={ip => {
            setAdmit(null);
            setCaseId(ip);
          }}
        />
      ) : null}
      <CaseDrawer
        admId={caseId}
        onClose={() => setCaseId(null)}
        onDischarged={id => {
          setCaseId(null);
          setSummaryId(id);
        }}
      />
      {summaryId ? <DischargeSummaryDialog key={summaryId} admId={summaryId} onClose={() => setSummaryId(null)} /> : null}
    </Page>
  );
}

function WardSection({ward, beds, occ, onOpenCase, onAdmit}: {
  ward: Ward; beds: string[]; occ: Map<string, Admission>; onOpenCase: (id: string) => void; onAdmit: (bed: string) => void;
}) {
  const used = [...occ.keys()].filter(b => b.startsWith(ward.id + '-')).length;
  const gst = roomGst(ward);
  return (
    <Card>
      <VStack gap={4}>
        <HStack gap={3} vAlign="center" wrap="wrap">
          <StackItem size="fill">
            <VStack gap={0.5}>
              <Heading level={2}>{ward.name}</Heading>
              <Text type="supporting" color="secondary">
                {`${inr(ward.rate)} per day${gst ? ` + ${gst}% GST` : ''}${ward.icu ? ' · monitored beds' : ''}`}
              </Text>
            </VStack>
          </StackItem>
          <VStack gap={1} hAlign="end">
            <Text weight="medium" hasTabularNumbers>{`${used} of ${ward.n} occupied`}</Text>
            <ProgressBar
              label={`${ward.name} occupancy`}
              isLabelHidden
              value={used}
              max={ward.n}
              variant={used >= ward.n ? 'error' : used / ward.n > 0.8 ? 'warning' : 'accent'}
            />
          </VStack>
        </HStack>
        {beds.length ? (
          <Grid columns={{minWidth: 150}} gap={3}>
            {beds.map(b => (
              <BedTile key={b} bed={b} adm={occ.get(b)} onOpenCase={onOpenCase} onAdmit={onAdmit} />
            ))}
          </Grid>
        ) : (
          <Text color="secondary">No beds match this filter in this ward.</Text>
        )}
      </VStack>
    </Card>
  );
}

function BedTile({bed, adm, onOpenCase, onAdmit}: {bed: string; adm?: Admission; onOpenCase: (id: string) => void; onAdmit: (bed: string) => void}) {
  const {S, role} = useStore();
  if (!adm && role === 'Nurse')
    return (
      <Card variant="muted" padding={3} height="100%">
        <VStack gap={1}>
          <Text weight="semibold" hasTabularNumbers>
            {bed}
          </Text>
          <Text type="supporting" color="secondary">
            Available
          </Text>
        </VStack>
      </Card>
    );
  if (!adm)
    return (
      <ClickableCard label={`Bed ${bed}, available. Admit a patient`} variant="muted" padding={3} height="100%" onClick={() => onAdmit(bed)}>
        <VStack gap={1}>
          <Text weight="semibold" hasTabularNumbers>
            {bed}
          </Text>
          <Text type="supporting" color="secondary">
            Available
          </Text>
          <Text type="supporting" color="accent">
            Admit here
          </Text>
        </VStack>
      </ClickableCard>
    );
  const p = patientOf(S, adm.pid);
  const claim = claimOf(S, adm.claim);
  return (
    <ClickableCard label={`Bed ${bed}, ${p.name}. Open IPD case`} padding={3} height="100%" onClick={() => onOpenCase(adm.id)}>
      <VStack gap={1.5}>
        <HStack gap={2} vAlign="center">
          <StackItem size="fill">
            <Text weight="semibold" hasTabularNumbers>
              {bed}
            </Text>
          </StackItem>
          <Token label={adm.payer} size="sm" color={payerColor(adm.payer)} />
        </HStack>
        <Text weight="medium" maxLines={1}>
          {p.name}
        </Text>
        <Text type="supporting" color="secondary" maxLines={1}>
          {`Day ${dayOfStay(adm)} · ${drSurname(doctorOf(S, adm.doc)?.name)}`}
        </Text>
        {claim ? (
          <HStack>
            <Token label={claim.stage} size="sm" color={stageColor(claim.stage)} />
          </HStack>
        ) : adm.adm === today() ? (
          <Text type="supporting" color="secondary">{`Admitted ${fmtTime(adm.admT)}`}</Text>
        ) : null}
      </VStack>
    </ClickableCard>
  );
}
