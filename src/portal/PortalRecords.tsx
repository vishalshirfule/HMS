// A patient's own records in the portal: appointments, OPD visits and prescriptions, lab reports, bills and payment.
import {useState} from 'react';
import {Card} from '@astryxdesign/core/Card';
import {Grid} from '@astryxdesign/core/Grid';
import {VStack} from '@astryxdesign/core/VStack';
import {HStack} from '@astryxdesign/core/HStack';
import {StackItem} from '@astryxdesign/core/Stack';
import {Heading} from '@astryxdesign/core/Heading';
import {Text} from '@astryxdesign/core/Text';
import {Button} from '@astryxdesign/core/Button';
import {Banner} from '@astryxdesign/core/Banner';
import {Token} from '@astryxdesign/core/Token';
import {Table} from '@astryxdesign/core/Table';
import {List, ListItem} from '@astryxdesign/core/List';
import {EmptyState} from '@astryxdesign/core/EmptyState';
import {Divider} from '@astryxdesign/core/Divider';
import {Dialog, DialogHeader} from '@astryxdesign/core/Dialog';
import {AlertDialog} from '@astryxdesign/core/AlertDialog';
import {MetadataList, MetadataListItem} from '@astryxdesign/core/MetadataList';
import {useToast} from '@astryxdesign/core/Toast';
import type {Appointment, Bill, LabOrder, Visit} from '../lib/types';
import {ageSex, billDue, billGross, billPaid, fmtDay, fmtDayYear, fmtTime, inr, lineTotal, today} from '../lib/util';
import {fmt12} from '../lib/slots.js';
import {portal, type PatientRecord} from './api';
import {apptColor, DocField, DOSE_TEXT, doctorById, doctorName, drugName, flagOf, fmtVal, Letterhead, testName, usePortal} from './common';

// ---------- Appointments ----------

export const upcomingOf = (rec: PatientRecord) =>
  rec.appts.filter(a => a.status === 'Booked' && a.date >= today()).sort((a, b) => (a.date + a.slot).localeCompare(b.date + b.slot));

export function AppointmentsTab({rec, onChanged, onBook}: {rec: PatientRecord; onChanged: () => void; onBook: () => void}) {
  const {me, fail} = usePortal();
  const showToast = useToast();
  const [toCancel, setToCancel] = useState<Appointment | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState('');
  const upcoming = upcomingOf(rec);
  const upIds = new Set(upcoming.map(a => a.id));
  const past = rec.appts.filter(a => !upIds.has(a.id));

  const describe = (a: Appointment) => {
    const d = doctorById(me.doctors, a.doc);
    return (
      <VStack gap={0.5}>
        <Text color="secondary">{d ? `${d.name} · ${d.dept} · ${d.room}` : doctorName(me.doctors, a.doc)}</Text>
        <Text type="supporting" color="secondary">{`${a.complaint} · Booking ID ${a.id}`}</Text>
      </VStack>
    );
  };

  const cancel = async () => {
    if (!toCancel) return;
    setIsBusy(true);
    setError('');
    try {
      await portal.cancel(rec.patient.id, toCancel.id);
      showToast({body: `Appointment on ${fmtDay(toCancel.date)} at ${fmt12(toCancel.slot)} cancelled`});
      setToCancel(null);
      onChanged();
    } catch (e) {
      setError(fail(e));
      setToCancel(null);
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <VStack gap={6}>
      {error ? <Banner status="error" title={error} collapsible={false} /> : null}
      <VStack gap={2}>
        <HStack gap={2} vAlign="center" hAlign="between" wrap="wrap">
          <Heading level={2}>Upcoming</Heading>
          <Button label="Book appointment" variant="primary" onClick={onBook} />
        </HStack>
        {upcoming.length ? (
          <Card padding={0}>
            <List hasDividers>
              {upcoming.map(a => (
                <ListItem
                  key={a.id}
                  align="start"
                  label={<Text weight="semibold">{`${fmtDayYear(a.date)} · ${fmt12(a.slot)}`}</Text>}
                  description={describe(a)}
                  endContent={<Button label="Cancel" variant="ghost" onClick={() => setToCancel(a)} />}
                />
              ))}
            </List>
          </Card>
        ) : (
          <EmptyState title="No upcoming appointments" description="Book an OPD appointment with one of our doctors." isCompact actions={<Button label="Book appointment" onClick={onBook} />} />
        )}
        {upcoming.length ? (
          <Text type="supporting" color="secondary">
            Please arrive 15 minutes early and pay the consultation fee at reception.
          </Text>
        ) : null}
      </VStack>

      <VStack gap={2}>
        <Heading level={2}>Past and cancelled</Heading>
        {past.length ? (
          <Card padding={0}>
            <List hasDividers>
              {past.map(a => (
                <ListItem
                  key={a.id}
                  align="start"
                  label={`${fmtDayYear(a.date)} · ${fmt12(a.slot)}`}
                  description={describe(a)}
                  endContent={<Token label={a.status === 'Booked' ? 'Missed' : a.status} size="sm" color={a.status === 'Booked' ? 'orange' : apptColor(a.status)} />}
                />
              ))}
            </List>
          </Card>
        ) : (
          <Text color="secondary">No past appointments.</Text>
        )}
      </VStack>

      <AlertDialog
        isOpen={!!toCancel}
        onOpenChange={o => !o && !isBusy && setToCancel(null)}
        title="Cancel this appointment?"
        description={
          toCancel
            ? `${doctorName(me.doctors, toCancel.doc)} on ${fmtDayYear(toCancel.date)} at ${fmt12(toCancel.slot)}. The time will be freed for other patients.`
            : ''
        }
        cancelLabel="Keep it"
        actionLabel="Cancel appointment"
        actionVariant="destructive"
        isActionLoading={isBusy}
        onAction={cancel}
      />
    </VStack>
  );
}

// ---------- Visits and prescriptions ----------

const hasConsult = (v: Visit) => !!(v.dx || v.rx?.length);

export function VisitsTab({rec}: {rec: PatientRecord}) {
  const {me} = usePortal();
  const [open, setOpen] = useState<Visit | null>(null);
  if (!rec.visits.length) return <EmptyState title="No OPD visits yet" description="Your consultations and prescriptions will appear here after a visit." />;
  return (
    <VStack gap={2}>
      <Heading level={2}>OPD visits</Heading>
      <Card padding={0}>
        <List hasDividers>
          {rec.visits.map(v => (
            <ListItem
              key={v.id}
              align="start"
              label={<Text weight="semibold">{`${fmtDayYear(v.day)} · ${doctorName(me.doctors, v.doc)}`}</Text>}
              description={
                <VStack gap={0.5}>
                  <Text color="secondary">{v.dx ? `Diagnosis: ${v.dx}` : `Complaint: ${v.complaint}`}</Text>
                  {v.followUp ? <Text type="supporting" color="secondary">{`Follow-up on ${fmtDayYear(v.followUp)}`}</Text> : null}
                  {!hasConsult(v) ? (
                    <Text type="supporting" color="secondary">
                      Consultation not completed yet
                    </Text>
                  ) : null}
                </VStack>
              }
              endContent={hasConsult(v) ? <Button label="View prescription" onClick={() => setOpen(v)} /> : <Token label={v.status} size="sm" color="orange" />}
            />
          ))}
        </List>
      </Card>
      {open ? <PrescriptionDialog rec={rec} visit={open} onClose={() => setOpen(null)} /> : null}
    </VStack>
  );
}

export function PrescriptionDialog({rec, visit: v, onClose}: {rec: PatientRecord; visit: Visit; onClose: () => void}) {
  const {me} = usePortal();
  const p = rec.patient;
  const doc = doctorById(me.doctors, v.doc);
  const close = (o: boolean) => !o && onClose();
  const vit = v.vitals;
  const lines = (v.rx ?? []).map((l, i) => ({id: String(i), n: i + 1, name: drugName(rec, l.drug), dose: l.dose, how: DOSE_TEXT[l.dose] ?? '', days: l.days}));
  return (
    <Dialog isOpen onOpenChange={close} width={720} maxHeight="90dvh">
      <VStack gap={4}>
        <DialogHeader title="Prescription" subtitle={`${p.name} · ${fmtDayYear(v.day)}`} onOpenChange={close} />
        <Card padding={5}>
          <VStack gap={4}>
            <Letterhead hosp={me.hosp} docTitle="OPD prescription" />
            <Divider />
            <HStack gap={4} wrap="wrap" vAlign="start">
              <StackItem size="fill">
                <VStack gap={0.5}>
                  <Text weight="semibold">{doc?.name ?? 'Hospital doctor'}</Text>
                  <Text type="supporting" color="secondary">
                    {doc ? `${doc.dept} · ${doc.room}` : ''}
                  </Text>
                </VStack>
              </StackItem>
              <Text hasTabularNumbers>{fmtDayYear(v.day)}</Text>
            </HStack>
            <Grid columns={{minWidth: 160}} gap={3}>
              <DocField label="Patient">{p.name}</DocField>
              <DocField label="UHID">{p.id}</DocField>
              <DocField label="Age / sex">{ageSex(p)}</DocField>
            </Grid>
            {vit ? (
              <DocField label="Vitals">{`BP ${vit.bp} mmHg · Pulse ${vit.pulse || '—'} bpm · Temp ${vit.temp}°F · SpO2 ${vit.spo2 || '—'}% · Weight ${vit.wt || '—'} kg`}</DocField>
            ) : null}
            <Grid columns={{minWidth: 220}} gap={3}>
              <DocField label="Complaint">{v.complaint}</DocField>
              <DocField label="Diagnosis">{v.dx ?? '—'}</DocField>
            </Grid>
            <VStack gap={2}>
              <Text type="large" weight="semibold">
                Rx
              </Text>
              <Table
                idKey="id"
                density="compact"
                data={lines}
                emptyState={<Text color="secondary">No medicines prescribed</Text>}
                columns={[
                  {key: 'n', header: '#'},
                  {key: 'name', header: 'Medicine'},
                  {key: 'dose', header: 'Dose', renderCell: l => (l.how ? `${l.dose} · ${l.how}` : l.dose)},
                  {key: 'days', header: 'Days', renderCell: l => `${l.days} days`},
                ]}
              />
            </VStack>
            <DocField label="Advice">{v.advice || '—'}</DocField>
            <HStack gap={4} wrap="wrap" vAlign="end">
              <StackItem size="fill">
                <DocField label="Follow-up">{v.followUp ? fmtDayYear(v.followUp) : 'As needed'}</DocField>
              </StackItem>
              <VStack gap={0.5}>
                <Text weight="medium">{doc?.name ?? ''}</Text>
                <Text type="supporting" color="secondary">
                  Digitally signed
                </Text>
              </VStack>
            </HStack>
          </VStack>
        </Card>
        <Text type="supporting" color="secondary">
          Take medicines only as prescribed. For any doubt, call the reception desk.
        </Text>
        <HStack hAlign="end">
          <Button label="Close" onClick={onClose} />
        </HStack>
      </VStack>
    </Dialog>
  );
}

// ---------- Lab reports ----------

const labColor = (s: LabOrder['status']): 'orange' | 'blue' | 'purple' | 'green' =>
  s === 'Ordered' ? 'orange' : s === 'Sample collected' ? 'blue' : s === 'Result entered' ? 'purple' : 'green';

export function ReportsTab({rec}: {rec: PatientRecord}) {
  const {me} = usePortal();
  const [open, setOpen] = useState<LabOrder | null>(null);
  if (!rec.labs.length) return <EmptyState title="No lab tests yet" description="Tests ordered by your doctor will appear here, with the report once the lab verifies it." />;
  return (
    <VStack gap={2}>
      <Heading level={2}>Lab reports</Heading>
      <Card padding={0}>
        <List hasDividers>
          {rec.labs.map(o => {
            const isReady = o.status === 'Verified';
            return (
              <ListItem
                key={o.id}
                align="start"
                label={<Text weight="semibold">{testName(rec, o)}</Text>}
                description={
                  <VStack gap={0.5}>
                    <Text color="secondary">{`${fmtDayYear(o.day)} · Ordered by ${doctorName(me.doctors, o.doc)}`}</Text>
                    {!isReady ? (
                      <Text type="supporting" color="secondary">
                        Report will appear here once the lab verifies it
                      </Text>
                    ) : null}
                  </VStack>
                }
                endContent={isReady ? <Button label="View report" onClick={() => setOpen(o)} /> : <Token label={o.status} size="sm" color={labColor(o.status)} />}
              />
            );
          })}
        </List>
      </Card>
      {open ? <ReportDialog rec={rec} order={open} onClose={() => setOpen(null)} /> : null}
    </VStack>
  );
}

export function ReportDialog({rec, order: o, onClose}: {rec: PatientRecord; order: LabOrder; onClose: () => void}) {
  const {me} = usePortal();
  const p = rec.patient;
  const test = rec.tests.find(t => t.code === o.test);
  const close = (x: boolean) => !x && onClose();
  const rows = (test?.p ?? []).map(([n, unit, lo, hi]) => {
    const v = o.res?.[n];
    return {id: n, n, v, unit, range: `${fmtVal(lo)}–${fmtVal(hi)}`, flag: flagOf(v, lo, hi)};
  });
  const abnormal = rows.filter(r => r.flag).length;
  return (
    <Dialog isOpen onOpenChange={close} width={680} maxHeight="90dvh">
      <VStack gap={4}>
        <DialogHeader title="Lab report" subtitle={`${testName(rec, o)} · ${fmtDayYear(o.day)}`} onOpenChange={close} />
        <Card padding={5}>
          <VStack gap={4}>
            <Letterhead hosp={me.hosp} docTitle="Department of Laboratory Medicine" />
            <Divider />
            <MetadataList columns="multi">
              <MetadataListItem label="Patient">{p.name}</MetadataListItem>
              <MetadataListItem label="UHID">{p.id}</MetadataListItem>
              <MetadataListItem label="Age / sex">{ageSex(p)}</MetadataListItem>
              <MetadataListItem label="Ordered by">{doctorName(me.doctors, o.doc)}</MetadataListItem>
              <MetadataListItem label="Date">{fmtDayYear(o.day)}</MetadataListItem>
              <MetadataListItem label="Lab no.">{o.id}</MetadataListItem>
            </MetadataList>
            <VStack gap={2}>
              <Heading level={3}>{test?.name ?? o.test}</Heading>
              <Table
                idKey="id"
                density="compact"
                data={rows}
                emptyState={<Text color="secondary">No results recorded</Text>}
                columns={[
                  {key: 'n', header: 'Parameter'},
                  {
                    key: 'v',
                    header: 'Result',
                    align: 'end',
                    renderCell: r => (
                      <Text hasTabularNumbers weight={r.flag ? 'semibold' : undefined}>
                        {r.v === undefined ? '—' : fmtVal(r.v)}
                      </Text>
                    ),
                  },
                  {key: 'unit', header: 'Unit'},
                  {key: 'range', header: 'Reference range'},
                  {key: 'flag', header: 'Flag', align: 'center', renderCell: r => (r.flag ? <Token label={r.flag === 'H' ? 'H · high' : 'L · low'} size="sm" color="red" /> : '')},
                ]}
              />
            </VStack>
            <Text type="label">{`Verified by Lab in-charge${o.verT ? ` · ${fmtDay(o.day)} ${fmtTime(o.verT)}` : ''}`}</Text>
          </VStack>
        </Card>
        {abnormal ? (
          <Banner
            status="warning"
            title={`${abnormal} result${abnormal > 1 ? 's are' : ' is'} outside the normal range`}
            description="Please show this report to your doctor. Do not change medicines on your own."
            collapsible={false}
          />
        ) : null}
        <HStack hAlign="end">
          <Button label="Close" onClick={onClose} />
        </HStack>
      </VStack>
    </Dialog>
  );
}

// ---------- Bills ----------

const billState = (b: Bill): {label: string; color: 'green' | 'red' | 'blue'} =>
  billDue(b) > 0 ? {label: 'Due', color: 'red'} : b.cover > 0 ? {label: 'Covered by insurer', color: 'blue'} : {label: 'Paid', color: 'green'};

export function BillsTab({rec, onChanged}: {rec: PatientRecord; onChanged: () => void}) {
  const [view, setView] = useState<Bill | null>(null);
  const [toPay, setToPay] = useState<Bill | null>(null);
  const totalDue = rec.bills.reduce((s, b) => s + billDue(b), 0);
  if (!rec.bills.length) return <EmptyState title="No bills yet" description="Bills for consultations, tests, medicines and stays will appear here." />;
  // Keep the open bill in step with refreshed data.
  const viewNow = view ? rec.bills.find(b => b.id === view.id) ?? view : null;
  return (
    <VStack gap={4}>
      <HStack gap={2} vAlign="center" hAlign="between" wrap="wrap">
        <Heading level={2}>Bills</Heading>
        {totalDue > 0 ? <Token label={`Total due ${inr(totalDue)}`} color="red" /> : <Token label="Nothing due" color="green" />}
      </HStack>
      <Table
        idKey="id"
        data={rec.bills}
        columns={[
          {key: 'id', header: 'Bill no.', renderCell: b => <Button label={b.id} variant="ghost" size="sm" onClick={() => setView(b)} />},
          {key: 'day', header: 'Date', renderCell: b => fmtDay(b.day)},
          {key: 'kind', header: 'Type'},
          {key: 'amt', header: 'Amount', align: 'end', renderCell: b => <Text hasTabularNumbers>{inr(billGross(b))}</Text>},
          {key: 'paid', header: 'Paid', align: 'end', renderCell: b => <Text hasTabularNumbers>{inr(billPaid(b))}</Text>},
          {key: 'due', header: 'Due', align: 'end', renderCell: b => <Text hasTabularNumbers weight={billDue(b) ? 'semibold' : undefined}>{billDue(b) ? inr(billDue(b)) : '—'}</Text>},
          {key: 'status', header: 'Status', renderCell: b => <Token label={billState(b).label} size="sm" color={billState(b).color} />},
          {
            key: 'act',
            header: '',
            align: 'end',
            renderCell: b => (billDue(b) > 0 ? <Button label={`Pay ${inr(billDue(b))}`} variant="primary" size="sm" onClick={() => setToPay(b)} /> : <Button label="View" variant="ghost" size="sm" onClick={() => setView(b)} />),
          },
        ]}
      />
      <Text type="supporting" color="secondary">
        Scroll the table sideways on a small screen. For bill questions, please ask at the billing counter.
      </Text>
      {viewNow ? (
        <BillDialog
          rec={rec}
          bill={viewNow}
          onClose={() => setView(null)}
          onPay={() => {
            setView(null);
            setToPay(viewNow);
          }}
        />
      ) : null}
      {toPay ? (
        <PayDialog
          rec={rec}
          bill={toPay}
          onClose={() => setToPay(null)}
          onPaid={() => {
            setToPay(null);
            onChanged();
          }}
        />
      ) : null}
    </VStack>
  );
}

function BillDialog({rec, bill: b, onClose, onPay}: {rec: PatientRecord; bill: Bill; onClose: () => void; onPay: () => void}) {
  const {me} = usePortal();
  const close = (o: boolean) => !o && onClose();
  const due = billDue(b);
  const rows = b.items.map((x, i) => ({id: String(i), ...x, amt: lineTotal(x.q, x.r, x.g)}));
  const Total = ({label, value, isStrong}: {label: string; value: string; isStrong?: boolean}) => (
    <HStack gap={2} hAlign="between">
      <Text color={isStrong ? undefined : 'secondary'} weight={isStrong ? 'semibold' : undefined}>
        {label}
      </Text>
      <Text hasTabularNumbers weight={isStrong ? 'semibold' : undefined}>
        {value}
      </Text>
    </HStack>
  );
  return (
    <Dialog isOpen onOpenChange={close} width={680} maxHeight="90dvh">
      <VStack gap={4}>
        <DialogHeader title={`Bill ${b.id}`} subtitle={`${b.kind} · ${fmtDayYear(b.day)} · ${rec.patient.name}`} onOpenChange={close} endContent={<Token label={billState(b).label} size="sm" color={billState(b).color} />} />
        <Card padding={5}>
          <VStack gap={4}>
            <Letterhead hosp={me.hosp} docTitle={`${b.kind} bill`} />
            <Divider />
            <Table
              idKey="id"
              density="compact"
              data={rows}
              columns={[
                {key: 'd', header: 'Description'},
                {key: 'q', header: 'Qty', align: 'end'},
                {key: 'r', header: 'Rate', align: 'end', renderCell: x => inr(x.r)},
                {key: 'amt', header: 'Amount', align: 'end', renderCell: x => <Text hasTabularNumbers>{inr(x.amt)}</Text>},
              ]}
            />
            <VStack gap={1}>
              {b.items.some(x => x.g) ? (
                <Text type="supporting" color="secondary">
                  Amounts include GST where applicable.
                </Text>
              ) : null}
              {b.disc ? <Total label="Discount" value={`− ${inr(b.disc)}`} /> : null}
              <Total label="Bill total" value={inr(billGross(b))} isStrong />
              {b.cover ? <Total label="Covered by insurer / scheme" value={`− ${inr(b.cover)}`} /> : null}
              <Total label="Paid" value={inr(billPaid(b))} />
              <Total label="Due" value={due ? inr(due) : '—'} isStrong />
            </VStack>
            {b.pays.length ? (
              <VStack gap={1}>
                <Text type="label" color="secondary">
                  Payments
                </Text>
                {b.pays.map((p, i) => (
                  <Text key={i} type="supporting" color="secondary">{`${fmtDay(p.day)} · ${p.m} · ${inr(p.a)}`}</Text>
                ))}
              </VStack>
            ) : null}
          </VStack>
        </Card>
        <HStack gap={2} hAlign="end" wrap="wrap">
          <Button label="Close" variant="ghost" onClick={onClose} />
          {due > 0 ? <Button label={`Pay ${inr(due)}`} variant="primary" onClick={onPay} /> : null}
        </HStack>
      </VStack>
    </Dialog>
  );
}

function PayDialog({rec, bill: b, onClose, onPaid}: {rec: PatientRecord; bill: Bill; onClose: () => void; onPaid: () => void}) {
  const {fail} = usePortal();
  const showToast = useToast();
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState('');
  const due = billDue(b);
  const close = (o: boolean) => !o && !isBusy && onClose();

  const pay = async () => {
    setIsBusy(true);
    setError('');
    try {
      await portal.pay(rec.patient.id, b.id);
      showToast({body: `${inr(due)} paid for bill ${b.id} (simulated UPI payment)`});
      onPaid();
    } catch (e) {
      setError(fail(e));
      setIsBusy(false);
    }
  };

  return (
    <Dialog isOpen onOpenChange={close} width={460} purpose="form">
      <VStack gap={4}>
        <DialogHeader title={`Pay ${inr(due)}`} subtitle={`Bill ${b.id} · ${b.kind} · ${fmtDayYear(b.day)}`} onOpenChange={close} />
        <Banner status="info" title="UPI payment (simulated) — no money moves in this demo" description="In the live system this would open your UPI app to approve the payment." collapsible={false} />
        <MetadataList>
          <MetadataListItem label="Patient">{`${rec.patient.name} · ${rec.patient.id}`}</MetadataListItem>
          <MetadataListItem label="Amount">{inr(due)}</MetadataListItem>
          <MetadataListItem label="Pay to">Hospital billing (UPI)</MetadataListItem>
        </MetadataList>
        {error ? <Banner status="error" title={error} collapsible={false} /> : null}
        <HStack gap={2} hAlign="end" wrap="wrap">
          <Button label="Cancel" variant="ghost" onClick={onClose} isDisabled={isBusy} />
          <Button label={isBusy ? 'Paying…' : `Pay ${inr(due)} by UPI`} variant="primary" onClick={pay} isDisabled={isBusy} />
        </HStack>
      </VStack>
    </Dialog>
  );
}
