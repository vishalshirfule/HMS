// Billing: today's takings and dues, every bill with filters, GST-aware invoices and new bills.
import {useMemo, useState} from 'react';
import {Table} from '@astryxdesign/core/Table';
import {TextInput} from '@astryxdesign/core/TextInput';
import {Selector} from '@astryxdesign/core/Selector';
import {SegmentedControl, SegmentedControlItem} from '@astryxdesign/core/SegmentedControl';
import {Button} from '@astryxdesign/core/Button';
import {Token} from '@astryxdesign/core/Token';
import {Text} from '@astryxdesign/core/Text';
import {Grid} from '@astryxdesign/core/Grid';
import {Card} from '@astryxdesign/core/Card';
import {HStack} from '@astryxdesign/core/HStack';
import {VStack} from '@astryxdesign/core/VStack';
import {StackItem} from '@astryxdesign/core/Stack';
import {ProgressBar} from '@astryxdesign/core/ProgressBar';
import {EmptyState} from '@astryxdesign/core/EmptyState';
import {PatientLink} from '../components/PatientLink';
import {MagnifyingGlassIcon} from '@heroicons/react/24/outline';
import {useStore} from '../store';
import {Page, Stat} from '../components/Page';
import {addDays, allPayments, billDue, billGross, billGst, billPaid, billRefund, billStatus, fmtDay, fmtTime, inr, sum, today} from '../lib/util';
import {BillStatusToken, KINDS, MODES, kindColor} from './billing/shared';
import {InvoiceDialog} from './billing/InvoiceDialog';
import {NewBillDialog} from './billing/NewBillDialog';

const PAGE = 25;

export default function Billing() {
  const {S, openPatient} = useStore();
  const [period, setPeriod] = useState('today');
  const [status, setStatus] = useState('all');
  const [kind, setKind] = useState('all');
  const [q, setQ] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [invoiceId, setInvoiceId] = useState<string | null>(null);
  const [isNewOpen, setIsNewOpen] = useState(false);
  const td = today();

  const names = useMemo(() => new Map(S.patients.map(p => [p.id, p.name])), [S.patients]);

  const stats = useMemo(() => {
    const todays = S.bills.filter(b => b.day === td);
    const pays = allPayments(S).filter(p => p.day === td && p.m !== 'Insurance');
    const byMode = MODES.map(m => ({m, a: sum(pays.filter(p => p.m === m).map(p => p.a))}));
    const deposits = sum(S.adms.flatMap(a => a.deps).filter(p => p.day === td).map(p => p.a));
    const dueBills = S.bills.filter(b => billDue(b) > 0);
    const refundBills = S.bills.filter(b => billRefund(b) > 0);
    return {
      billed: sum(todays.map(billGross)),
      gst: sum(todays.map(billGst)),
      count: todays.length,
      collected: sum(pays.map(p => p.a)),
      deposits,
      byMode,
      due: sum(dueBills.map(billDue)),
      dueCount: dueBills.length,
      refund: sum(refundBills.map(billRefund)),
      refundCount: refundBills.length,
      oldestDue: dueBills.reduce((m, b) => (b.day < m ? b.day : m), td),
    };
  }, [S, td]);

  const rows = useMemo(() => {
    const from = period === 'today' ? td : period === '7d' ? addDays(td, -6) : '';
    const s = q.trim().toLowerCase();
    return S.bills
      .filter(
        b =>
          (!from || b.day >= from) &&
          (status === 'all' || billStatus(b) === status) &&
          (kind === 'all' || b.kind === kind) &&
          (!s || [b.id, b.pid, names.get(b.pid)].some(x => x?.toLowerCase().includes(s))),
      )
      .sort((a, b) => b.t - a.t);
  }, [S.bills, names, period, status, kind, q, td]);

  const shown = rows.slice(0, limit);
  const withReset =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      setLimit(PAGE);
    };
  const maxMode = Math.max(1, ...stats.byMode.map(x => x.a));

  return (
    <Page
      title="Billing"
      subtitle={`${S.hosp.name} · GSTIN ${S.hosp.gstin}`}
      actions={<Button label="New bill" variant="primary" onClick={() => setIsNewOpen(true)} />}>
      <Grid columns={{minWidth: 200}} gap={4}>
        <Stat label="Billed today" value={inr(stats.billed)} note={`${stats.count} bills · GST ${inr(stats.gst)}`} />
        <Stat
          label="Collected today"
          value={inr(stats.collected)}
          tone="accent"
          note={stats.deposits ? `Includes ${inr(stats.deposits)} IPD deposits` : 'Bill payments and IPD deposits'}
        />
        <Stat
          label="Outstanding dues"
          value={inr(stats.due)}
          note={
            [stats.dueCount ? `${stats.dueCount} bills · oldest from ${fmtDay(stats.oldestDue)}` : 'Nothing pending', stats.refundCount ? `${inr(stats.refund)} to refund on ${stats.refundCount} bill${stats.refundCount > 1 ? 's' : ''}` : '']
              .filter(Boolean)
              .join(' · ')
          }
        />
        <Card>
          <VStack gap={3}>
            <Text type="label" color="secondary">
              Collected by mode, today
            </Text>
            {stats.byMode.map(x => (
              <VStack key={x.m} gap={1}>
                <HStack gap={2} hAlign="between">
                  <Text type="supporting">{x.m}</Text>
                  <Text type="supporting" hasTabularNumbers weight="medium">
                    {inr(x.a)}
                  </Text>
                </HStack>
                <ProgressBar label={`${x.m} collections`} isLabelHidden value={x.a} max={maxMode} variant={x.m === 'UPI' ? 'accent' : 'neutral'} />
              </VStack>
            ))}
          </VStack>
        </Card>
      </Grid>

      <VStack gap={3}>
        <HStack gap={3} wrap="wrap" vAlign="end">
          <StackItem size="fill">
            <TextInput
              label="Search bills"
              isLabelHidden
              startIcon={MagnifyingGlassIcon}
              placeholder="Patient name, UHID or bill no."
              value={q}
              onChange={withReset(setQ)}
              hasClear
              width="100%"
            />
          </StackItem>
          <SegmentedControl label="Period" value={period} onChange={withReset(setPeriod)}>
            <SegmentedControlItem value="today" label="Today" />
            <SegmentedControlItem value="7d" label="7 days" />
            <SegmentedControlItem value="all" label="All" />
          </SegmentedControl>
          <SegmentedControl label="Payment status" value={status} onChange={withReset(setStatus)}>
            <SegmentedControlItem value="all" label="All" />
            <SegmentedControlItem value="Due" label="Due" />
            <SegmentedControlItem value="Paid" label="Paid" />
            <SegmentedControlItem value="Claim cover" label="Claim cover" />
            <SegmentedControlItem value="Refund due" label="Refund due" />
          </SegmentedControl>
          <Selector
            label="Bill type"
            isLabelHidden
            value={kind}
            onChange={withReset(setKind)}
            options={[{value: 'all', label: 'All types'}, ...KINDS.map(k => ({value: k, label: k}))]}
            width={150}
          />
        </HStack>
        <Text type="supporting" color="secondary">
          {rows.length} {rows.length === 1 ? 'bill' : 'bills'} · {inr(sum(rows.map(billGross)))} billed · {inr(sum(rows.map(billPaid)))} received ·{' '}
          {inr(sum(rows.map(billDue)))} due
        </Text>

        <Table
          idKey="id"
          data={shown}
          hasHover
          emptyState={
            <EmptyState
              title="No bills match"
              description={period === 'today' ? 'Nothing billed today with these filters. Try 7 days or All.' : 'Try another name, UHID or bill number.'}
              isCompact
            />
          }
          columns={[
            {key: 'id', header: 'Bill no.', renderCell: b => <Button label={b.id} variant="ghost" size="sm" onClick={() => setInvoiceId(b.id)} />},
            {
              key: 'day',
              header: 'Date',
              renderCell: b => (
                <VStack gap={0.5}>
                  <Text>{b.day === td ? 'Today' : fmtDay(b.day)}</Text>
                  <Text type="supporting" color="secondary">
                    {fmtTime(b.t)}
                  </Text>
                </VStack>
              ),
            },
            {
              key: 'pid',
              header: 'Patient',
              renderCell: b => (
                <VStack gap={0.5} hAlign="start">
                  <PatientLink id={b.pid} name={names.get(b.pid) || b.pid} />
                  <Text type="supporting" color="secondary">
                    {b.pid}
                  </Text>
                </VStack>
              ),
            },
            {key: 'kind', header: 'Type', renderCell: b => <Token label={b.kind} size="sm" color={kindColor(b.kind)} />},
            {key: 'amount', header: 'Amount', align: 'end', renderCell: b => <Text hasTabularNumbers>{inr(billGross(b))}</Text>},
            {key: 'paid', header: 'Paid', align: 'end', renderCell: b => <Text hasTabularNumbers>{inr(billPaid(b))}</Text>},
            {key: 'status', header: 'Status', renderCell: b => <BillStatusToken bill={b} />},
          ]}
        />
        {rows.length > PAGE ? (
          <HStack gap={3} hAlign="center" vAlign="center">
            <Text type="supporting" color="secondary">
              Showing {shown.length} of {rows.length}
            </Text>
            {shown.length < rows.length ? <Button label="Show more" onClick={() => setLimit(l => l + PAGE * 2)} /> : null}
          </HStack>
        ) : null}
      </VStack>

      <InvoiceDialog billId={invoiceId} onClose={() => setInvoiceId(null)} />
      <NewBillDialog isOpen={isNewOpen} onOpenChange={setIsNewOpen} onSaved={setInvoiceId} />
    </Page>
  );
}
