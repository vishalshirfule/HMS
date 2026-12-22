// Home for one patient: overview, booking and records in tabs. Reloads the record after every change.
import {useCallback, useEffect, useState} from 'react';
import {Card} from '@astryxdesign/core/Card';
import {ClickableCard} from '@astryxdesign/core/ClickableCard';
import {Icon} from '@astryxdesign/core/Icon';
import {BanknotesIcon, BeakerIcon, CalendarDaysIcon, DocumentTextIcon} from '@heroicons/react/24/outline';
import {Grid} from '@astryxdesign/core/Grid';
import {VStack} from '@astryxdesign/core/VStack';
import {HStack} from '@astryxdesign/core/HStack';
import {Heading} from '@astryxdesign/core/Heading';
import {Text} from '@astryxdesign/core/Text';
import {Button} from '@astryxdesign/core/Button';
import {Banner} from '@astryxdesign/core/Banner';
import {Token} from '@astryxdesign/core/Token';
import {List, ListItem} from '@astryxdesign/core/List';
import {Spinner} from '@astryxdesign/core/Spinner';
import {Center} from '@astryxdesign/core/Center';
import {TabList, Tab} from '@astryxdesign/core/TabList';
import {MetadataList, MetadataListItem} from '@astryxdesign/core/MetadataList';
import {billDue, fmtDay, fmtDayYear, inr} from '../lib/util';
import {fmt12} from '../lib/slots.js';
import {portal, type PatientRecord} from './api';
import {doctorById, doctorName, firstName, testName, usePortal} from './common';
import {AppointmentsTab, BillsTab, ReportDialog, ReportsTab, upcomingOf, VisitsTab} from './PortalRecords';

const QUICK: [typeof CalendarDaysIcon, string, TabKey | 'book'][] = [
  [CalendarDaysIcon, 'Book appointment', 'book'],
  [DocumentTextIcon, 'Prescriptions', 'visits'],
  [BeakerIcon, 'Lab reports', 'reports'],
  [BanknotesIcon, 'Bills', 'bills'],
];

type TabKey = 'overview' | 'appts' | 'visits' | 'reports' | 'bills';

export function PortalHome({pid, newUhid, onDismissNew, onBook}: {pid: string; newUhid?: string; onDismissNew: () => void; onBook: () => void}) {
  const {fail} = usePortal();
  const [rec, setRec] = useState<PatientRecord | null>(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<TabKey>('overview');

  const load = useCallback(() => {
    setError('');
    portal
      .record(pid)
      .then(setRec)
      .catch(e => setError(fail(e)));
  }, [pid, fail]);

  useEffect(() => {
    setRec(null);
    setTab('overview');
    load();
  }, [load]);

  const current = rec && rec.patient.id === pid ? rec : null;

  if (!current) {
    return error ? (
      <Banner status="error" title="Could not load your records" description={error} collapsible={false} endContent={<Button label="Try again" size="sm" onClick={load} />} />
    ) : (
      <Center padding={10}>
        <Spinner size="lg" label="Loading your records…" />
      </Center>
    );
  }

  const go = (t: TabKey) => setTab(t);

  return (
    <VStack gap={5}>
      {error ? <Banner status="error" title={error} collapsible={false} endContent={<Button label="Try again" size="sm" onClick={load} />} /> : null}
      <TabList value={tab} onChange={v => setTab(v as TabKey)} hasDivider overflow="scroll">
        <Tab value="overview" label="Overview" />
        <Tab value="appts" label="Appointments" />
        <Tab value="visits" label="Visits" />
        <Tab value="reports" label="Reports" />
        <Tab value="bills" label="Bills" />
      </TabList>

      {tab === 'overview' ? <Overview rec={current} go={go} onBook={onBook} newUhid={newUhid} onDismissNew={onDismissNew} /> : null}
      {tab === 'appts' ? <AppointmentsTab rec={current} onChanged={load} onBook={onBook} /> : null}
      {tab === 'visits' ? <VisitsTab rec={current} /> : null}
      {tab === 'reports' ? <ReportsTab rec={current} /> : null}
      {tab === 'bills' ? <BillsTab rec={current} onChanged={load} /> : null}
    </VStack>
  );
}

function Overview({rec, go, onBook, newUhid, onDismissNew}: {rec: PatientRecord; go: (t: TabKey) => void; onBook: () => void; newUhid?: string; onDismissNew: () => void}) {
  const {me} = usePortal();
  const [isReportOpen, setIsReportOpen] = useState(false);
  const p = rec.patient;
  const next = upcomingOf(rec)[0];
  const nextDoc = next ? doctorById(me.doctors, next.doc) : undefined;
  const dues = rec.bills.filter(b => billDue(b) > 0);
  const totalDue = dues.reduce((s, b) => s + billDue(b), 0);
  const report = rec.labs.find(o => o.status === 'Verified');
  const pendingLabs = rec.labs.filter(o => o.status !== 'Verified').length;
  const admitted = rec.adms.find(a => a.status === 'Admitted');

  return (
    <VStack gap={5}>
      {newUhid === p.id ? (
        <Banner
          status="success"
          title={`Registered. Your hospital ID (UHID) is ${p.id}.`}
          description="Note it down and bring this mobile phone to your first visit. You can book an appointment now."
          isDismissable
          onDismiss={onDismissNew}
          collapsible={false}
        />
      ) : null}

      <VStack gap={1}>
        <Heading level={1}>{`Namaste, ${firstName(p.name)}`}</Heading>
        <Text color="secondary">{`UHID ${p.id} · ${p.age} y · ${p.sex === 'F' ? 'Female' : 'Male'}${p.abha ? ` · ABHA ${p.abha}` : p.abhaAddr ? ` · ABHA ${p.abhaAddr}` : ''}`}</Text>
      </VStack>

      {admitted ? (
        <Banner
          status="info"
          title={`Currently admitted · bed ${admitted.bed}`}
          description={`Admitted on ${fmtDayYear(admitted.adm)} under ${doctorName(me.doctors, admitted.doc)}. Ask the nursing station or billing desk for the running bill.`}
          collapsible={false}
        />
      ) : null}

      <Grid columns={{minWidth: 150, max: 4}} gap={2}>
        {QUICK.map(([icon, label, key]) => (
          <ClickableCard key={label} label={label} padding={3} variant={key === 'book' ? 'teal' : 'default'} onClick={() => (key === 'book' ? onBook() : go(key))}>
            <VStack gap={1}>
              <Icon icon={icon} size="md" color={key === 'book' ? undefined : 'teal'} />
              <Text weight="semibold">{label}</Text>
            </VStack>
          </ClickableCard>
        ))}
      </Grid>

      <Grid columns={{minWidth: 280}} gap={4}>
        {/* Next appointment */}
        <Card padding={5} variant={next ? 'teal' : 'default'}>
          <VStack gap={3}>
            <Text type="label" color="secondary">
              Next appointment
            </Text>
            {next ? (
              <>
                <VStack gap={0.5}>
                  <Text type="large" weight="semibold">{`${fmtDayYear(next.date)} · ${fmt12(next.slot)}`}</Text>
                  <Text>{nextDoc ? `${nextDoc.name}, ${nextDoc.dept}` : doctorName(me.doctors, next.doc)}</Text>
                  <Text color="secondary">{`${nextDoc?.room ?? ''}${nextDoc?.room ? ' · ' : ''}Booking ID ${next.id}`}</Text>
                </VStack>
                <Text type="supporting" color="secondary">
                  Please arrive 15 minutes early and pay the consultation fee at reception.
                </Text>
                <HStack>
                  <Button label="All appointments" onClick={() => go('appts')} />
                </HStack>
              </>
            ) : (
              <>
                <Text color="secondary">No upcoming appointment. Book a time with one of our doctors in under a minute.</Text>
                <HStack>
                  <Button label="Book appointment" variant="primary" onClick={onBook} />
                </HStack>
              </>
            )}
          </VStack>
        </Card>

        {/* Dues */}
        <Card padding={5}>
          <VStack gap={3}>
            <Text type="label" color="secondary">
              Bills
            </Text>
            {totalDue > 0 ? (
              <>
                <VStack gap={0.5}>
                  <Text type="large" weight="semibold" hasTabularNumbers>{`${inr(totalDue)} due`}</Text>
                  <Text color="secondary">{`On ${dues.length} bill${dues.length > 1 ? 's' : ''}`}</Text>
                </VStack>
                <HStack>
                  <Button label="View and pay" variant="primary" onClick={() => go('bills')} />
                </HStack>
              </>
            ) : (
              <>
                <HStack gap={2} vAlign="center">
                  <Text type="large" weight="semibold">
                    Nothing due
                  </Text>
                  <Token label="All clear" size="sm" color="green" />
                </HStack>
                <HStack>
                  <Button label="See bills" onClick={() => go('bills')} />
                </HStack>
              </>
            )}
          </VStack>
        </Card>

        {/* Latest report */}
        <Card padding={5}>
          <VStack gap={3}>
            <Text type="label" color="secondary">
              Latest lab report
            </Text>
            {report ? (
              <>
                <VStack gap={0.5}>
                  <Text type="large" weight="semibold">
                    {testName(rec, report)}
                  </Text>
                  <Text color="secondary">{`${fmtDay(report.day)} · ordered by ${doctorName(me.doctors, report.doc)}`}</Text>
                </VStack>
                <HStack gap={2} wrap="wrap">
                  <Button label="View report" variant="primary" onClick={() => setIsReportOpen(true)} />
                  <Button label="All reports" variant="ghost" onClick={() => go('reports')} />
                </HStack>
              </>
            ) : (
              <Text color="secondary">No verified reports yet.</Text>
            )}
            {pendingLabs ? <Text type="supporting" color="secondary">{`${pendingLabs} test${pendingLabs > 1 ? 's' : ''} waiting for the lab`}</Text> : null}
          </VStack>
        </Card>

        {/* Patient summary */}
        <Card padding={5}>
          <VStack gap={3}>
            <Text type="label" color="secondary">
              Your details
            </Text>
            <MetadataList>
              <MetadataListItem label="Name">{p.name}</MetadataListItem>
              <MetadataListItem label="UHID">{p.id}</MetadataListItem>
              <MetadataListItem label="Age / sex">{`${p.age} y · ${p.sex === 'F' ? 'Female' : 'Male'}`}</MetadataListItem>
              <MetadataListItem label="Mobile">{me.phone}</MetadataListItem>
              {p.abha ? <MetadataListItem label="ABHA number">{p.abha}</MetadataListItem> : null}
              {p.abhaAddr ? <MetadataListItem label="ABHA address">{p.abhaAddr}</MetadataListItem> : null}
            </MetadataList>
            <Text type="supporting" color="secondary">
              To correct any detail, please ask at the reception desk.
            </Text>
          </VStack>
        </Card>
      </Grid>

      {rec.adms.length ? (
        <VStack gap={2}>
          <Heading level={2}>Hospital stays</Heading>
          <Card padding={1}>
            <List hasDividers>
              {rec.adms.map(a => (
                <ListItem
                  key={a.id}
                  itemKey={a.id}
                  label={<Text weight="semibold">{`${fmtDayYear(a.adm)}${a.dis ? ` – ${fmtDayYear(a.dis)}` : ''}`}</Text>}
                  description={<Text type="supporting" color="secondary">{`${doctorName(me.doctors, a.doc)} · Bed ${a.bed} · ${a.id}`}</Text>}
                  endContent={<Token label={a.status} size="sm" color={a.status === 'Admitted' ? 'purple' : 'gray'} />}
                />
              ))}
            </List>
          </Card>
        </VStack>
      ) : null}

      {isReportOpen && report ? <ReportDialog rec={rec} order={report} onClose={() => setIsReportOpen(false)} /> : null}
    </VStack>
  );
}
