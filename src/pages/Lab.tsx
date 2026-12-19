// Laboratory: the sample-to-report worklist (collect, enter results, verify, report) and new lab orders.
import {useMemo, useState} from 'react';
import {Table, pixel} from '@astryxdesign/core/Table';
import {Toolbar} from '@astryxdesign/core/Toolbar';
import {TextInput} from '@astryxdesign/core/TextInput';
import {SegmentedControl, SegmentedControlItem} from '@astryxdesign/core/SegmentedControl';
import {Button} from '@astryxdesign/core/Button';
import {Token} from '@astryxdesign/core/Token';
import {Text} from '@astryxdesign/core/Text';
import {Grid} from '@astryxdesign/core/Grid';
import {HStack} from '@astryxdesign/core/HStack';
import {EmptyState} from '@astryxdesign/core/EmptyState';
import {MagnifyingGlassIcon} from '@heroicons/react/24/outline';
import {PatientLink} from '../components/PatientLink';
import {useStore} from '../store';
import {Page, Stat} from '../components/Page';
import type {LabOrder} from '../lib/types';
import {billDue, doctorOf, fmtDay, fmtTime, inr, patientOf, sinceText, today, ymd} from '../lib/util';
import {InvoiceDialog} from './billing/InvoiceDialog';
import {isAbnormal, statusColor, STATUSES, type LabOrderWithSample} from './lab/helpers';
import {NewOrderDialog, ReportDialog, ResultsDialog} from './lab/LabDialogs';

export default function Lab() {
  const {S, update, openPatient, now} = useStore();
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const [resultsFor, setResultsFor] = useState<string | null>(null);
  const [reportFor, setReportFor] = useState<string | null>(null);
  const [isNewOpen, setIsNewOpen] = useState(false);
  const [payBill, setPayBill] = useState<string | null>(null);
  /** What is still unpaid on an OPD order's lab bill (IPD orders go on the ward bill). */
  const unpaid = (o: LabOrder) => {
    if (o.src !== 'OPD' || !o.bill) return 0;
    const b = S.bills.find(x => x.id === o.bill);
    return b ? billDue(b) : 0;
  };

  const testOf = (code: string) => S.tests.find(t => t.code === code);
  const count = (s: LabOrder['status']) => S.labs.filter(o => o.status === s).length;
  const ordered = S.labs.filter(o => o.status === 'Ordered');
  const oldestOrdered = ordered.length ? Math.min(...ordered.map(o => o.t)) : 0;
  const verifiedToday = S.labs.filter(o => o.status === 'Verified' && o.verT && ymd(new Date(o.verT)) === today()).length;
  const todays = S.labs.filter(o => o.day === today());
  const abnormalToday = todays.filter(o => isAbnormal(o, testOf(o.test))).length;

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return S.labs
      .filter(o => filter === 'all' || o.status === filter)
      .filter(o => {
        if (!s) return true;
        const p = patientOf(S, o.pid);
        return [o.id, p.name, p.id, S.tests.find(t => t.code === o.test)?.name || o.test].some(x => x.toLowerCase().includes(s));
      })
      .sort((a, b) => b.t - a.t);
  }, [S, filter, q]);

  const collect = (o: LabOrder) =>
    update(`Sample collected for ${o.id} · ${testOf(o.test)?.name || o.test}`, d => {
      const x = d.labs.find(y => y.id === o.id) as LabOrderWithSample | undefined;
      if (!x) return;
      x.status = 'Sample collected';
      x.colT = Date.now();
    });

  const action = (o: LabOrder) =>
    o.status === 'Ordered' && unpaid(o) > 0 ? (
      // OPD tests are paid before the sample is drawn.
      <Button label={`Collect ${inr(unpaid(o))} first`} size="sm" variant="primary" onClick={() => setPayBill(o.bill ?? null)} />
    ) : o.status === 'Ordered' ? (
      <Button label="Collect sample" size="sm" onClick={() => collect(o)} />
    ) : o.status === 'Sample collected' ? (
      <Button label="Enter results" size="sm" variant="primary" onClick={() => setResultsFor(o.id)} />
    ) : o.status === 'Result entered' ? (
      <Button label="Verify" size="sm" variant="primary" onClick={() => setReportFor(o.id)} />
    ) : (
      <Button label="View report" size="sm" variant="ghost" onClick={() => setReportFor(o.id)} />
    );

  return (
    <Page
      title="Laboratory"
      subtitle="Sample collection, result entry and verified reports"
      actions={<Button label="New lab order" variant="primary" onClick={() => setIsNewOpen(true)} />}>
      <Grid columns={{minWidth: 170}} gap={4}>
        <Stat
          label="Pending samples"
          value={ordered.length}
          note={ordered.length ? `Oldest ordered ${sinceText(oldestOrdered, now)} ago` : 'All samples collected'}
          tone={ordered.length ? 'accent' : undefined}
        />
        <Stat label="In process" value={count('Sample collected')} note="Sample collected" />
        <Stat label="Awaiting verification" value={count('Result entered')} note="Results entered" />
        <Stat label="Verified today" value={verifiedToday} note={`${todays.length} orders today`} />
        <Stat label="Abnormal today" value={abnormalToday} note="At least one value out of range" />
      </Grid>

      <Toolbar
        label="Worklist filters"
        startContent={
          <TextInput
            label="Search worklist"
            isLabelHidden
            startIcon={MagnifyingGlassIcon}
            placeholder="Lab no, patient or test"
            value={q}
            onChange={setQ}
            hasClear
            width={260}
          />
        }
        endContent={
          <SegmentedControl label="Filter by status" value={filter} onChange={setFilter}>
            <SegmentedControlItem value="all" label="All" />
            {STATUSES.map(s => (
              <SegmentedControlItem key={s} value={s} label={s} />
            ))}
          </SegmentedControl>
        }
      />

      <Table
        idKey="id"
        data={rows}
        hasHover
        density="compact"
        emptyState={
          <EmptyState
            title={filter === 'all' && !q ? 'No lab orders yet' : 'Nothing in this list'}
            description={filter === 'all' && !q ? 'New orders from OPD and wards appear here.' : 'Try another status or search.'}
            isCompact
          />
        }
        columns={[
          {key: 'id', header: 'Lab no', renderCell: o => <Text hasTabularNumbers>{o.id}</Text>},
          {
            key: 't',
            header: 'Time',
            renderCell: o => <Text hasTabularNumbers>{o.day === today() ? fmtTime(o.t) : `${fmtDay(o.day)}, ${fmtTime(o.t)}`}</Text>,
          },
          {
            key: 'pid',
            header: 'Patient',
            renderCell: o => <PatientLink id={o.pid} name={patientOf(S, o.pid).name} />,
          },
          {
            key: 'test',
            header: 'Test',
            renderCell: o => (
              <HStack gap={2} vAlign="center" wrap="wrap">
                <Text>{testOf(o.test)?.name || o.test}</Text>
                {isAbnormal(o, testOf(o.test)) ? <Token label="Abnormal" size="sm" color="red" /> : null}
              </HStack>
            ),
          },
          {key: 'src', header: 'Source', renderCell: o => <Token label={o.src} size="sm" color={o.src === 'IPD' ? 'purple' : 'gray'} />},
          {key: 'doc', header: 'Ordered by', renderCell: o => doctorOf(S, o.doc)?.name || '—'},
          {key: 'status', header: 'Status', renderCell: o => <Token label={o.status} size="sm" color={statusColor(o.status)} />},
          {key: 'act', header: '', align: 'end', width: pixel(160), renderCell: o => action(o)},
        ]}
      />

      {resultsFor ? <ResultsDialog orderId={resultsFor} onClose={() => setResultsFor(null)} /> : null}
      {reportFor ? (
        <ReportDialog
          orderId={reportFor}
          onClose={() => setReportFor(null)}
          onEdit={() => {
            setResultsFor(reportFor);
            setReportFor(null);
          }}
        />
      ) : null}
      {isNewOpen ? <NewOrderDialog onClose={() => setIsNewOpen(false)} /> : null}
      <InvoiceDialog billId={payBill} onClose={() => setPayBill(null)} />
    </Page>
  );
}
