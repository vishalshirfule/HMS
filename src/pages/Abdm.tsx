// ABDM (Ayushman Bharat Digital Mission) desk, sandbox simulation: milestones M1–M3, DHIS meter, consents and ABHA creation.
import {useMemo, type ReactNode} from 'react';
import {Grid} from '@astryxdesign/core/Grid';
import {Card} from '@astryxdesign/core/Card';
import {Banner} from '@astryxdesign/core/Banner';
import {Button} from '@astryxdesign/core/Button';
import {Token} from '@astryxdesign/core/Token';
import {Text} from '@astryxdesign/core/Text';
import {Heading} from '@astryxdesign/core/Heading';
import {HStack} from '@astryxdesign/core/HStack';
import {VStack} from '@astryxdesign/core/VStack';
import {StackItem} from '@astryxdesign/core/Stack';
import {Table} from '@astryxdesign/core/Table';
import {ProgressBar} from '@astryxdesign/core/ProgressBar';
import {MetadataList, MetadataListItem} from '@astryxdesign/core/MetadataList';
import {EmptyState} from '@astryxdesign/core/EmptyState';
import {PatientLink} from '../components/PatientLink';
import {useStore} from '../store';
import {Page, Panel} from '../components/Page';
import type {Consent, HospitalState} from '../lib/types';
import {ageSex, fmtDay, fmtTime, inr, parseDay, patientOf, payerColor, payerLabel, sum, today} from '../lib/util';

const THRESHOLD = 100;
type RecordKind = 'op' | 'discharge' | 'lab';
const RATE: Record<RecordKind, number> = {op: 5, discharge: 10, lab: 10};

const STATUS_COLOR: Record<Consent['status'], 'orange' | 'green' | 'red'> = {Requested: 'orange', Granted: 'green', Denied: 'red'};

/** Health records created this month for ABHA-linked patients, each a care context that can be linked and shared. */
function monthRecords(S: HospitalState, month: string) {
  const abha = new Set(S.patients.filter(p => p.abha).map(p => p.id));
  const recs: {kind: RecordKind; t: number}[] = [];
  for (const v of S.visits) if (v.day.startsWith(month) && v.status === 'Completed' && abha.has(v.pid)) recs.push({kind: 'op', t: v.t});
  for (const a of S.adms)
    if (a.dis?.startsWith(month) && abha.has(a.pid)) recs.push({kind: 'discharge', t: parseDay(a.dis).getTime() + 12 * 3600000});
  for (const o of S.labs) if (o.day.startsWith(month) && o.status === 'Verified' && abha.has(o.pid)) recs.push({kind: 'lab', t: o.verT || o.t});
  return recs.sort((a, b) => a.t - b.t);
}

const rand4 = () => String(1000 + Math.floor(Math.random() * 9000));

function Milestone({code, title, description, value, note, children}: {code: string; title: string; description: string; value: string; note: string; children?: ReactNode}) {
  return (
    <Card>
      <VStack gap={3}>
        <HStack gap={2} vAlign="center" wrap="wrap">
          <StackItem size="fill">
            <Text type="label" color="secondary">
              Milestone {code}
            </Text>
          </StackItem>
          <Token label="Integrated (simulated)" size="sm" color="green" />
        </HStack>
        <VStack gap={1}>
          <Heading level={3}>{title}</Heading>
          <Text type="supporting" color="secondary">
            {description}
          </Text>
        </VStack>
        <VStack gap={1}>
          <Text type="display-3" hasTabularNumbers>
            {value}
          </Text>
          <Text type="supporting" color="secondary">
            {note}
          </Text>
        </VStack>
        {children}
      </VStack>
    </Card>
  );
}

export default function Abdm() {
  const {S, update, openPatient} = useStore();
  const t = today();
  const month = t.slice(0, 7);
  const monthName = parseDay(t).toLocaleDateString('en-IN', {month: 'long'});

  const withAbha = S.patients.filter(p => p.abha).length;
  const granted = S.consents.filter(c => c.status === 'Granted').length;
  const pendingConsents = S.consents.filter(c => c.status === 'Requested').length;
  const shared = S.shared + granted;

  const recs = useMemo(() => monthRecords(S, month), [S, month]);
  const counts = {
    op: recs.filter(r => r.kind === 'op').length,
    discharge: recs.filter(r => r.kind === 'discharge').length,
    lab: recs.filter(r => r.kind === 'lab').length,
  };
  const above = recs.slice(THRESHOLD);
  const incentive = sum(above.map(r => RATE[r.kind]));
  const meterMax = Math.max(150, Math.ceil((recs.length + 1) / 50) * 50);
  const toGo = Math.max(0, THRESHOLD - recs.length);

  const noAbha = useMemo(() => S.patients.filter(p => !p.abha).sort((a, b) => (b.reg > a.reg ? 1 : -1)), [S.patients]);
  const consents = useMemo(
    () => [...S.consents].sort((a, b) => (a.status === 'Requested' ? 0 : 1) - (b.status === 'Requested' ? 0 : 1) || b.t - a.t),
    [S.consents],
  );

  function decide(c: Consent, status: 'Granted' | 'Denied') {
    update(`Consent ${status.toLowerCase()} for ${c.hiu} (simulated)`, d => {
      const x = d.consents.find(y => y.id === c.id);
      if (x) x.status = status;
    });
  }

  function createAbha(pid: string) {
    const p = patientOf(S, pid);
    update(`ABHA created for ${p.name} (simulated)`, d => {
      const x = d.patients.find(y => y.id === pid);
      if (!x) return;
      const used = new Set(d.patients.map(y => y.abha).filter(Boolean));
      let abha = '';
      do abha = `91-${rand4()}-${rand4()}-${rand4()}`;
      while (used.has(abha));
      const parts = x.name.toLowerCase().split(/\s+/).map(s => s.replace(/[^a-z]/g, '')).filter(Boolean);
      const base = parts.length > 1 ? `${parts[0]}.${parts[parts.length - 1]}` : parts[0] || 'patient';
      const addrs = new Set(d.patients.map(y => y.abhaAddr).filter(Boolean));
      let addr = `${base}@sbx`;
      for (let n = 1; addrs.has(addr); n++) addr = `${base}${n}@sbx`;
      x.abha = abha;
      x.abhaAddr = addr;
    });
  }

  return (
    <Page title="ABDM" subtitle="Ayushman Bharat Digital Mission: ABHA, care-context linking and consent-based sharing">
      <Banner
        status="info"
        title="Sandbox simulation"
        description="Everything on this screen runs against a simulated ABDM sandbox inside this browser. No ABHA is created and no record is sent to the National Health Authority."
        collapsible={false}
      />

      <Card>
        <HStack gap={6} vAlign="center" wrap="wrap">
          <StackItem size="fill">
            <VStack gap={1}>
              <Heading level={2}>{S.hosp.name}</Heading>
              <Text color="secondary">
                {S.hosp.tag} · {S.hosp.addr}
              </Text>
            </VStack>
          </StackItem>
          <MetadataList columns="multi">
            <MetadataListItem label="HFR ID">
              <Text hasTabularNumbers>{S.hosp.hfr}</Text>
            </MetadataListItem>
            <MetadataListItem label="Role">Health information provider (HIP)</MetadataListItem>
            <MetadataListItem label="Environment">
              <Token label="Sandbox · simulated" size="sm" color="orange" />
            </MetadataListItem>
          </MetadataList>
        </HStack>
      </Card>

      <Grid columns={{minWidth: 260}} gap={4}>
        <Milestone
          code="M1"
          title="ABHA creation and verification"
          description="Create or verify a patient's ABHA number and address at registration."
          value={`${withAbha} / ${S.patients.length}`}
          note={`${Math.round((withAbha / Math.max(1, S.patients.length)) * 100)}% of registered patients have an ABHA`}>
          <ProgressBar label="Patients with ABHA" isLabelHidden value={withAbha} max={Math.max(1, S.patients.length)} variant="success" />
        </Milestone>
        <Milestone
          code="M2"
          title="Care-context linking"
          description="Link OPD visits, discharge summaries and lab reports to the patient's ABHA."
          value={String(recs.length)}
          note={`Linked in ${monthName}: ${counts.op} OPD visits, ${counts.discharge} discharges, ${counts.lab} lab reports`}
        />
        <Milestone
          code="M3"
          title="Consent-based sharing"
          description="Share linked records with other providers when the patient grants consent."
          value={String(shared)}
          note={`Records shared to date${pendingConsents ? ` · ${pendingConsents} consent ${pendingConsents === 1 ? 'request' : 'requests'} waiting` : ''}`}
        />
      </Grid>

      <Panel
        title="Digital Health Incentive Scheme meter"
        actions={<Token label={recs.length >= THRESHOLD ? 'Above threshold' : `${toGo} to threshold`} size="sm" color={recs.length >= THRESHOLD ? 'green' : 'blue'} />}>
        <VStack gap={4}>
          <ProgressBar
            label={`Eligible digital records in ${monthName}`}
            value={recs.length}
            max={meterMax}
            hasValueLabel
            formatValueLabel={v => `${v} records`}
            marks={[{value: THRESHOLD, label: `${THRESHOLD} a month`}]}
            variant={recs.length >= THRESHOLD ? 'success' : 'accent'}
          />
          <Table
            idKey="id"
            density="compact"
            data={[
              {id: 'lab', type: 'Diagnostic reports', count: counts.lab, rate: RATE.lab, above: above.filter(r => r.kind === 'lab').length},
              {id: 'discharge', type: 'Discharge summaries', count: counts.discharge, rate: RATE.discharge, above: above.filter(r => r.kind === 'discharge').length},
              {id: 'op', type: 'Prescriptions and OP records', count: counts.op, rate: RATE.op, above: above.filter(r => r.kind === 'op').length},
            ]}
            columns={[
              {key: 'type', header: 'Record type'},
              {key: 'count', header: `In ${monthName}`, align: 'end', renderCell: r => <Text hasTabularNumbers>{r.count}</Text>},
              {key: 'above', header: `Above ${THRESHOLD}`, align: 'end', renderCell: r => <Text hasTabularNumbers>{r.above}</Text>},
              {key: 'rate', header: 'Indicative rate', align: 'end', renderCell: r => `${inr(r.rate)} each`},
              {key: 'amount', header: 'Indicative incentive', align: 'end', renderCell: r => <Text hasTabularNumbers>{inr(r.above * r.rate)}</Text>},
            ]}
          />
          <HStack gap={4} vAlign="center" wrap="wrap">
            <StackItem size="fill">
              <Text type="supporting" color="secondary">
                Digital Health Incentive Scheme terms last published to Sep 2026; check the current NHA notice before quoting incentives.
              </Text>
            </StackItem>
            <VStack gap={0.5} hAlign="end">
              <Text type="label" color="secondary">
                Indicative incentive this month
              </Text>
              <Text type="large" weight="semibold" hasTabularNumbers>
                {inr(incentive)}
              </Text>
            </VStack>
          </HStack>
        </VStack>
      </Panel>

      <Panel
        title="Consent requests"
        actions={
          <Text type="supporting" color="secondary">
            {pendingConsents ? `${pendingConsents} awaiting a decision` : 'None waiting'}
          </Text>
        }>
        <Table
          idKey="id"
          data={consents}
          hasHover
          density="compact"
          emptyState={<EmptyState title="No consent requests yet" description="Requests from other facilities appear here." isCompact />}
          columns={[
            {key: 'hiu', header: 'Requester (HIU)'},
            {
              key: 'pid',
              header: 'Patient',
              renderCell: c => <PatientLink id={c.pid} name={patientOf(S, c.pid).name} />,
            },
            {key: 'purpose', header: 'Purpose'},
            {key: 'day', header: 'Requested', renderCell: c => `${fmtDay(c.day)}, ${fmtTime(c.t)}`},
            {key: 'status', header: 'Status', renderCell: c => <Token label={c.status} size="sm" color={STATUS_COLOR[c.status]} />},
            {
              key: 'actions',
              header: 'Decision',
              align: 'end',
              renderCell: c =>
                c.status === 'Requested' ? (
                  <HStack gap={2} hAlign="end">
                    <Button label="Grant" size="sm" variant="primary" onClick={() => decide(c, 'Granted')} />
                    <Button label="Deny" size="sm" onClick={() => decide(c, 'Denied')} />
                  </HStack>
                ) : (
                  <Text type="supporting" color="secondary">
                    Decided
                  </Text>
                ),
            },
          ]}
        />
      </Panel>

      <Panel
        title="Patients without ABHA"
        actions={
          <Text type="supporting" color="secondary">
            {noAbha.length} of {S.patients.length} patients
          </Text>
        }>
        <Table
          idKey="id"
          data={noAbha}
          hasHover
          density="compact"
          emptyState={<EmptyState title="Every patient has an ABHA" description="New registrations without one will appear here." isCompact />}
          columns={[
            {
              key: 'name',
              header: 'Patient',
              renderCell: p => <PatientLink id={p.id} name={p.name} />,
            },
            {key: 'id', header: 'UHID'},
            {key: 'age', header: 'Age / sex', renderCell: p => ageSex(p)},
            {key: 'phone', header: 'Mobile'},
            {key: 'payer', header: 'Payer', renderCell: p => <Token label={payerLabel(p)} size="sm" color={payerColor(p.payer)} />},
            {
              key: 'create',
              header: 'ABHA',
              align: 'end',
              renderCell: p => <Button label="Create ABHA (simulated)" size="sm" onClick={() => createAbha(p.id)} />,
            },
          ]}
        />
      </Panel>
    </Page>
  );
}
