// Management reports for a chosen range: collections, billing, GST, doctor-wise OPD, pharmacy sales and claims.
import {useMemo, useState} from 'react';
import {Grid} from '@astryxdesign/core/Grid';
import {Button} from '@astryxdesign/core/Button';
import {Text} from '@astryxdesign/core/Text';
import {VStack} from '@astryxdesign/core/VStack';
import {Table, pixel} from '@astryxdesign/core/Table';
import {ProgressBar} from '@astryxdesign/core/ProgressBar';
import {SegmentedControl, SegmentedControlItem} from '@astryxdesign/core/SegmentedControl';
import {EmptyState} from '@astryxdesign/core/EmptyState';
import {useStore} from '../store';
import {Page, Panel, Stat} from '../components/Page';
import type {Bill, Claim, PayMode} from '../lib/types';
import {
  addDays, allPayments, billDue, billGross, billGst, billPaid, billTaxable, daysBetween, fmtDay, inr, lineTotal, patientOf, sum, today,
} from '../lib/util';

type Range = 'today' | '7d' | '30d';
const RANGE_DAYS: Record<Range, number> = {today: 1, '7d': 7, '30d': 30};
const MODES: PayMode[] = ['Cash', 'UPI', 'Card', 'Insurance'];
const KINDS: Bill['kind'][] = ['OPD', 'IPD', 'Pharmacy', 'Lab', 'Procedure'];

const money = (n: number) => <Text hasTabularNumbers>{inr(n)}</Text>;
const num = (n: number) => <Text hasTabularNumbers>{n.toLocaleString('en-IN')}</Text>;
/** Bold total row cell. */
const strong = (s: string) => (
  <Text weight="semibold" hasTabularNumbers>
    {s}
  </Text>
);
const pctText = (a: number, b: number) => (b ? `${((a / b) * 100).toFixed(1)}%` : '—');
const csvCell = (v: string | number) => {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
/** Drug lines are stored as "Name (BATCH)": report by drug, not by batch. */
const drugName = (d: string) => d.replace(/\s*\([^)]*\)\s*$/, '');

export default function Reports() {
  const {S, notify} = useStore();
  const [range, setRange] = useState<Range>('7d');
  const t = today();
  const from = addDays(t, 1 - RANGE_DAYS[range]);
  const inRange = (d?: string) => !!d && d >= from && d <= t;
  const rangeText = range === 'today' ? `Today, ${fmtDay(t)}` : `${fmtDay(from)} – ${fmtDay(t)}`;

  const bills = useMemo(() => S.bills.filter(b => b.day >= from && b.day <= t).sort((a, b) => a.t - b.t), [S.bills, from, t]);

  const totals = useMemo(
    () => ({
      billed: sum(bills.map(billGross)),
      gst: sum(bills.map(billGst)),
      due: sum(bills.map(billDue)),
      cover: sum(bills.map(b => b.cover || 0)),
    }),
    [bills],
  );

  const byMode = useMemo(() => {
    const pays = allPayments(S).filter(p => p.day >= from && p.day <= t);
    const total = sum(pays.map(p => p.a));
    const rows = MODES.map(m => {
      const ps = pays.filter(p => p.m === m);
      return {id: m, mode: m as string, count: ps.length, amount: sum(ps.map(p => p.a)), total: false};
    }).filter(r => r.mode !== 'Insurance' || r.count > 0);
    return {total, count: pays.length, rows: [...rows, {id: 'total', mode: 'Total', count: pays.length, amount: total, total: true}]};
  }, [S, from, t]);

  const byKind = useMemo(() => {
    const rows = KINDS.map(k => {
      const bs = bills.filter(b => b.kind === k);
      return {
        id: k,
        kind: k as string,
        count: bs.length,
        taxable: sum(bs.map(billTaxable)),
        gst: sum(bs.map(billGst)),
        gross: sum(bs.map(billGross)),
        paid: sum(bs.map(billPaid)),
        due: sum(bs.map(billDue)),
        total: false,
      };
    }).filter(r => r.count > 0);
    const tot = {
      id: 'total',
      kind: 'Total',
      count: sum(rows.map(r => r.count)),
      taxable: sum(rows.map(r => r.taxable)),
      gst: sum(rows.map(r => r.gst)),
      gross: sum(rows.map(r => r.gross)),
      paid: sum(rows.map(r => r.paid)),
      due: sum(rows.map(r => r.due)),
      total: true,
    };
    return rows.length ? [...rows, tot] : [];
  }, [bills]);

  const gst = useMemo(() => {
    const m = new Map<number, {lines: number; taxable: number; gst: number}>();
    for (const b of bills)
      for (const x of b.items) {
        const r = m.get(x.g) || {lines: 0, taxable: 0, gst: 0};
        r.lines += 1;
        r.taxable += x.q * x.r;
        r.gst += (x.q * x.r * x.g) / 100;
        m.set(x.g, r);
      }
    const rows = [...m.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([rate, r]) => ({id: String(rate), label: rate ? `${rate}%` : 'Nil / exempt (0%)', ...r, total: false}));
    const tot = {
      id: 'total',
      label: 'Total',
      lines: sum(rows.map(r => r.lines)),
      taxable: sum(rows.map(r => r.taxable)),
      gst: sum(rows.map(r => r.gst)),
      total: true,
    };
    return rows.length ? [...rows, tot] : [];
  }, [bills]);

  const doctors = useMemo(
    () =>
      S.doctors
        .map(d => {
          const lines = bills.flatMap(b => b.items.filter(x => x.doc === d.id));
          const count = sum(lines.map(x => x.q));
          const fees = sum(lines.map(x => x.q * x.r));
          return {
            id: d.id,
            name: d.name,
            dept: d.dept,
            count,
            followUps: sum(lines.filter(x => x.r < d.fee).map(x => x.q)),
            fees,
            avg: count ? fees / count : 0,
          };
        })
        .filter(r => r.count > 0)
        .sort((a, b) => b.fees - a.fees),
    [S.doctors, bills],
  );

  const pharmacy = useMemo(() => {
    const m = new Map<string, {qty: number; value: number}>();
    for (const b of bills.filter(b => b.kind === 'Pharmacy'))
      for (const x of b.items) {
        const k = drugName(x.d);
        const r = m.get(k) || {qty: 0, value: 0};
        r.qty += x.q;
        r.value += lineTotal(x.q, x.r, x.g);
        m.set(k, r);
      }
    const all = [...m.entries()].map(([name, r]) => ({id: name, name, ...r})).sort((a, b) => b.value - a.value);
    return {top: all.slice(0, 10).map((r, i) => ({...r, rank: i + 1})), total: sum(all.map(r => r.value)), items: all.length};
  }, [bills]);

  const claims = useMemo(() => {
    const row = (id: string, label: string, cs: Claim[]) => {
      const submitted = cs.filter(c => inRange(c.sub));
      const settled = cs.filter(c => c.stage === 'Settled' && inRange(c.setDay));
      const ded = sum(settled.map(c => c.ded || 0));
      const settledAmt = sum(settled.map(c => c.settled || 0));
      const tat = settled.filter(c => c.sub && c.setDay).map(c => daysBetween(c.sub!, c.setDay!));
      return {
        id,
        label,
        submitted: submitted.length,
        claimed: sum(submitted.map(c => c.est)),
        approved: sum(submitted.map(c => c.approved)),
        settledCount: settled.length,
        settled: settledAmt,
        ded,
        rate: pctText(ded, settledAmt + ded),
        tat: tat.length ? `${(sum(tat) / tat.length).toFixed(1)} days` : '—',
        total: id === 'all',
      };
    };
    const rows = [
      row('pmjay', 'PM-JAY', S.claims.filter(c => c.scheme === 'PM-JAY')),
      row('ins', 'Private insurance', S.claims.filter(c => c.scheme === 'Insurance')),
      row('all', 'All claims', S.claims),
    ];
    return rows;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [S.claims, from, t]);
  const claimsAll = claims[claims.length - 1];

  async function copyCsv() {
    const header = ['Bill', 'Date', 'Patient', 'UHID', 'Type', 'Taxable', 'GST', 'Total', 'Paid', 'Due'];
    const lines = bills.map(b =>
      [
        b.id,
        b.day,
        patientOf(S, b.pid).name,
        b.pid,
        b.kind,
        billTaxable(b).toFixed(2),
        billGst(b).toFixed(2),
        billGross(b).toFixed(2),
        billPaid(b).toFixed(2),
        billDue(b).toFixed(2),
      ]
        .map(csvCell)
        .join(','),
    );
    try {
      await navigator.clipboard.writeText([header.join(','), ...lines].join('\n'));
      notify(`Copied ${bills.length} ${bills.length === 1 ? 'bill' : 'bills'} as CSV`);
    } catch {
      notify('Could not copy to the clipboard. Allow clipboard access and try again.');
    }
  }

  return (
    <Page
      title="Reports"
      subtitle={`${rangeText} · ${S.hosp.name}, GSTIN ${S.hosp.gstin}`}
      actions={
        <>
          <SegmentedControl label="Report range" value={range} onChange={v => setRange(v as Range)}>
            <SegmentedControlItem value="today" label="Today" />
            <SegmentedControlItem value="7d" label="7 days" />
            <SegmentedControlItem value="30d" label="30 days" />
          </SegmentedControl>
          <Button label="Copy CSV" onClick={copyCsv} isDisabled={!bills.length} tooltip="Copy the bills in this range for Excel or Tally" />
        </>
      }>
      <Grid columns={{minWidth: 180}} gap={4}>
        <Stat label="Billed" value={inr(totals.billed)} note={`${bills.length} bills`} />
        <Stat label="Collected" value={inr(byMode.total)} tone="accent" note="Bill payments and IPD deposits" />
        <Stat label="GST on bills" value={inr(totals.gst)} note={`On ${inr(sum(bills.map(billTaxable)))} taxable value`} />
        <Stat label="Patient dues" value={inr(totals.due)} note={totals.cover ? `${inr(totals.cover)} billed to insurers` : 'Unpaid by patients'} />
      </Grid>

      <Grid columns={{minWidth: 400}} gap={4}>
        <Panel title="Collection by payment mode">
          <Table
            idKey="id"
            data={byMode.count ? byMode.rows : []}
            density="compact"
            emptyState={<EmptyState title="No payments in this range" isCompact />}
            columns={[
              {key: 'mode', header: 'Mode', renderCell: r => (r.total ? strong(r.mode) : r.mode)},
              {key: 'count', header: 'Receipts', align: 'end', renderCell: r => (r.total ? strong(String(r.count)) : num(r.count))},
              {key: 'amount', header: 'Amount', align: 'end', renderCell: r => (r.total ? strong(inr(r.amount)) : money(r.amount))},
              {
                key: 'share',
                header: 'Share',
                width: pixel(150),
                renderCell: r =>
                  r.total ? null : (
                    <ProgressBar label={`${r.mode} share`} isLabelHidden value={r.amount} max={byMode.total || 1} hasValueLabel />
                  ),
              },
            ]}
          />
        </Panel>

        <Panel title="GST summary">
          <VStack gap={2}>
            <Table
              idKey="id"
              data={gst}
              density="compact"
              emptyState={<EmptyState title="No billed items in this range" isCompact />}
              columns={[
                {key: 'label', header: 'GST rate', renderCell: r => (r.total ? strong(r.label) : r.label)},
                {key: 'lines', header: 'Lines', align: 'end', renderCell: r => (r.total ? strong(String(r.lines)) : num(r.lines))},
                {key: 'taxable', header: 'Taxable value', align: 'end', renderCell: r => (r.total ? strong(inr(r.taxable)) : money(r.taxable))},
                {key: 'cgst', header: 'CGST', align: 'end', renderCell: r => (r.total ? strong(inr(r.gst / 2)) : money(r.gst / 2))},
                {key: 'sgst', header: 'SGST', align: 'end', renderCell: r => (r.total ? strong(inr(r.gst / 2)) : money(r.gst / 2))},
                {key: 'gst', header: 'Total GST', align: 'end', renderCell: r => (r.total ? strong(inr(r.gst)) : money(r.gst))},
              ]}
            />
            <Text type="supporting" color="secondary">
              Intra-state supply, so GST splits equally into CGST and SGST. Healthcare services are exempt; GST applies to medicines and
              to non-ICU rooms above ₹5,000 a day. Values are before bill-level discounts.
            </Text>
          </VStack>
        </Panel>
      </Grid>

      <Panel title="Billing by department">
        <Table
          idKey="id"
          data={byKind}
          density="compact"
          emptyState={<EmptyState title="No bills in this range" isCompact />}
          columns={[
            {key: 'kind', header: 'Department', renderCell: r => (r.total ? strong(r.kind) : r.kind)},
            {key: 'count', header: 'Bills', align: 'end', renderCell: r => (r.total ? strong(String(r.count)) : num(r.count))},
            {key: 'taxable', header: 'Taxable', align: 'end', renderCell: r => (r.total ? strong(inr(r.taxable)) : money(r.taxable))},
            {key: 'gst', header: 'GST', align: 'end', renderCell: r => (r.total ? strong(inr(r.gst)) : money(r.gst))},
            {key: 'gross', header: 'Billed', align: 'end', renderCell: r => (r.total ? strong(inr(r.gross)) : money(r.gross))},
            {key: 'paid', header: 'Collected', align: 'end', renderCell: r => (r.total ? strong(inr(r.paid)) : money(r.paid))},
            {key: 'due', header: 'Patient due', align: 'end', renderCell: r => (r.total ? strong(inr(r.due)) : money(r.due))},
            {
              key: 'share',
              header: 'Share of billing',
              width: pixel(150),
              renderCell: r =>
                r.total ? null : <ProgressBar label={`${r.kind} share`} isLabelHidden value={r.gross} max={totals.billed || 1} hasValueLabel />,
            },
          ]}
        />
      </Panel>

      <Grid columns={{minWidth: 400}} gap={4}>
        <Panel title="Doctor-wise OPD">
          <Table
            idKey="id"
            data={doctors}
            density="compact"
            emptyState={<EmptyState title="No OPD consultations in this range" isCompact />}
            columns={[
              {
                key: 'name',
                header: 'Doctor',
                renderCell: d => (
                  <VStack gap={0.5}>
                    <Text weight="medium">{d.name}</Text>
                    <Text type="supporting" color="secondary">
                      {d.dept}
                    </Text>
                  </VStack>
                ),
              },
              {key: 'count', header: 'Consultations', align: 'end', renderCell: d => num(d.count)},
              {key: 'followUps', header: 'Follow-ups', align: 'end', renderCell: d => num(d.followUps)},
              {key: 'fees', header: 'Fees', align: 'end', renderCell: d => money(d.fees)},
              {key: 'avg', header: 'Average fee', align: 'end', renderCell: d => money(d.avg)},
            ]}
          />
        </Panel>

        <Panel
          title="Top pharmacy items by value"
          actions={
            pharmacy.items ? (
              <Text type="supporting" color="secondary" hasTabularNumbers>
                {inr(pharmacy.total)} from {pharmacy.items} items
              </Text>
            ) : null
          }>
          <Table
            idKey="id"
            data={pharmacy.top}
            density="compact"
            emptyState={<EmptyState title="No pharmacy sales in this range" isCompact />}
            columns={[
              {key: 'rank', header: '#', width: pixel(48), renderCell: r => num(r.rank)},
              {key: 'name', header: 'Item'},
              {key: 'qty', header: 'Units', align: 'end', renderCell: r => num(r.qty)},
              {key: 'value', header: 'Value incl. GST', align: 'end', renderCell: r => money(r.value)},
            ]}
          />
        </Panel>
      </Grid>

      <Panel title="Claims summary">
        <VStack gap={2}>
          {claimsAll.submitted || claimsAll.settledCount ? (
            <Table
              idKey="id"
              data={claims}
              density="compact"
              columns={[
                {key: 'label', header: 'Scheme', renderCell: r => (r.total ? strong(r.label) : r.label)},
                {key: 'submitted', header: 'Submitted', align: 'end', renderCell: r => (r.total ? strong(String(r.submitted)) : num(r.submitted))},
                {key: 'claimed', header: 'Claimed', align: 'end', renderCell: r => (r.total ? strong(inr(r.claimed)) : money(r.claimed))},
                {key: 'approved', header: 'Approved', align: 'end', renderCell: r => (r.total ? strong(inr(r.approved)) : money(r.approved))},
                {key: 'settled', header: 'Settled', align: 'end', renderCell: r => (r.total ? strong(inr(r.settled)) : money(r.settled))},
                {key: 'ded', header: 'Deducted', align: 'end', renderCell: r => (r.total ? strong(inr(r.ded)) : money(r.ded))},
                {key: 'rate', header: 'Deduction rate', align: 'end', renderCell: r => (r.total ? strong(r.rate) : r.rate)},
                {key: 'tat', header: 'Average days to settle', align: 'end', renderCell: r => (r.total ? strong(r.tat) : r.tat)},
              ]}
            />
          ) : (
            <EmptyState
              title="No claims submitted or settled in this range"
              description={range === '30d' ? undefined : 'Try the 30-day range for a fuller picture.'}
              isCompact
              actions={range === '30d' ? undefined : <Button label="Show 30 days" size="sm" onClick={() => setRange('30d')} />}
            />
          )}
          <Text type="supporting" color="secondary">
            Claimed and approved count claims submitted in the range; settled and deducted count claims settled in the range. Deduction rate is
            deducted over approved for settled claims.
          </Text>
        </VStack>
      </Panel>
    </Page>
  );
}
