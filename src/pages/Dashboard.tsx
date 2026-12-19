// The owner's morning view: money, beds, OPD and claims at a glance, and the items that need someone now.
import {useMemo, useState} from 'react';
import {Bar, BarChart, CartesianGrid, LabelList, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis} from 'recharts';
import {Grid} from '@astryxdesign/core/Grid';
import {Button} from '@astryxdesign/core/Button';
import {Token} from '@astryxdesign/core/Token';
import {Text} from '@astryxdesign/core/Text';
import {HStack} from '@astryxdesign/core/HStack';
import {VStack} from '@astryxdesign/core/VStack';
import {List, ListItem} from '@astryxdesign/core/List';
import {StatusDot} from '@astryxdesign/core/StatusDot';
import {ProgressBar} from '@astryxdesign/core/ProgressBar';
import {Table, pixel} from '@astryxdesign/core/Table';
import {EmptyState} from '@astryxdesign/core/EmptyState';
import {useStore, type Route} from '../store';
import {Page, Panel, Stat} from '../components/Page';
import type {Bill, Claim, HospitalState} from '../lib/types';
import {
  addDays, allPayments, billGross, bedIds, daysBetween, inr, inrShort, occupiedBeds, parseDay, patientOf, sinceText, sum, today,
} from '../lib/util';
import {ClaimDrawer} from './claims/ClaimDrawer';
import {SERIES, axisInr, axisTick, gridStroke, legendText, tooltipProps} from './dashboard/chartStyle';

const DEPTS = ['OPD', 'IPD', 'Pharmacy', 'Lab'] as const;
type Dept = (typeof DEPTS)[number];
/** Procedure bills are billed against admissions, so they count under IPD. */
const deptOf = (b: Bill): Dept => (b.kind === 'Procedure' ? 'IPD' : b.kind);

const OPEN = (c: Claim) => c.stage !== 'Settled' && c.stage !== 'Rejected';
const claimValue = (c: Claim) => c.approved || c.est;
const minutesSince = (t: number, now: number) => Math.max(0, Math.round((now - t) / 60000));
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
/** 42 → "42 min", 135 → "2 h 15 min". */
const minsText = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`);

type Severity = 'error' | 'warning' | 'accent';
type Attention = {
  key: string;
  severity: Severity;
  label: string;
  description: string;
  tag: string;
  tagColor: 'red' | 'orange' | 'blue' | 'gray';
  action: string;
  route: Route;
  /** Opens this claim's panel here instead of just going to the Claims page. */
  claim?: string;
};
const RANK: Record<Severity, number> = {error: 0, warning: 1, accent: 2};
const SEVERITY_TEXT: Record<Severity, string> = {error: 'Overdue', warning: 'Due soon', accent: 'To do'};

const listNames = (names: string[], n = 3) => names.slice(0, n).join(', ') + (names.length > n ? ` and ${names.length - n} more` : '');

function needsAttention(S: HospitalState, now: number, t: string): Attention[] {
  const out: Attention[] = [];
  const name = (pid: string) => patientOf(S, pid).name;

  for (const c of S.claims) {
    // IRDAI clocks bind health insurers only; PM-JAY pre-auths follow the scheme's own timelines.
    const irdai = c.scheme !== 'PM-JAY';
    if (c.stage === 'Pre-auth sent' && c.preT) {
      const m = minutesSince(c.preT, now);
      const over = irdai && m > 60;
      out.push({
        key: 'pa-' + c.id,
        severity: over ? 'error' : 'warning',
        label: `Pre-auth awaiting reply · ${name(c.pid)}`,
        description: `${c.payer} via ${c.tpa} · sent ${sinceText(c.preT, now)} ago${irdai ? ' · IRDAI 1-hour cashless clock' : ''}`,
        tag: !irdai ? `Sent ${sinceText(c.preT, now)} ago` : over ? `${minsText(m - 60)} over` : `${60 - m} min left`,
        tagColor: over ? 'red' : 'orange',
        action: 'Open claim',
        route: 'claims',
        claim: c.id,
      });
    }
    if (c.stage === 'Discharge approval' && c.disT) {
      const m = minutesSince(c.disT, now);
      const over = irdai && m > 180;
      out.push({
        key: 'da-' + c.id,
        severity: over ? 'error' : 'warning',
        label: `Discharge approval pending · ${name(c.pid)}`,
        description: `${c.payer} · requested ${sinceText(c.disT, now)} ago${irdai ? ' · IRDAI 3-hour discharge clock' : ''}`,
        tag: !irdai ? `Asked ${sinceText(c.disT, now)} ago` : over ? `${minsText(m - 180)} over` : `${minsText(180 - m)} left`,
        tagColor: over ? 'red' : 'orange',
        action: 'Open claim',
        route: 'claims',
        claim: c.id,
      });
    }
    if (c.stage === 'Query raised') {
      const q = [...c.log].reverse().find(l => l.txt.startsWith('Query'));
      out.push({
        key: 'q-' + c.id,
        severity: 'warning',
        label: `Insurer query · ${name(c.pid)}`,
        description: `${c.payer}: ${c.query || 'Reply needed'}`,
        tag: q ? `Open ${sinceText(q.t, now)}` : 'Open',
        tagColor: 'orange',
        action: 'Reply',
        route: 'claims',
        claim: c.id,
      });
    }
  }

  const waiting = S.visits
    .filter(v => v.day === t && v.status === 'Waiting' && now - v.t > 30 * 60000)
    .sort((a, b) => a.t - b.t);
  if (waiting.length) {
    const longest = minutesSince(waiting[0].t, now);
    out.push({
      key: 'opd-wait',
      severity: longest > 60 ? 'error' : 'warning',
      label: `${waiting.length} OPD ${waiting.length === 1 ? 'patient' : 'patients'} waiting over 30 min`,
      description: listNames(waiting.map(v => `${name(v.pid)} (${sinceText(v.t, now)})`)),
      tag: `Longest ${sinceText(waiting[0].t, now)}`,
      tagColor: longest > 60 ? 'red' : 'orange',
      action: 'Open queue',
      route: 'opd',
    });
  }

  const toVerify = S.labs.filter(o => o.status === 'Result entered').sort((a, b) => a.t - b.t);
  if (toVerify.length) {
    out.push({
      key: 'lab-verify',
      severity: 'accent',
      label: `${toVerify.length} lab ${toVerify.length === 1 ? 'result' : 'results'} awaiting verification`,
      description: listNames(toVerify.map(o => `${S.tests.find(x => x.code === o.test)?.name || o.test} for ${name(o.pid)}`), 2),
      tag: `Oldest ${sinceText(toVerify[0].t, now)}`,
      tagColor: 'blue',
      action: 'Verify',
      route: 'lab',
    });
  }

  const low = S.drugs.filter(d => d.stock < d.reorder).sort((a, b) => a.stock / a.reorder - b.stock / b.reorder);
  if (low.length) {
    const out0 = low.some(d => d.stock <= 0);
    out.push({
      key: 'low-stock',
      severity: out0 ? 'error' : 'warning',
      label: `${low.length} ${low.length === 1 ? 'drug' : 'drugs'} below reorder level`,
      description: listNames(low.map(d => `${d.name} (${d.stock} of ${d.reorder})`)),
      tag: out0 ? 'Out of stock' : 'Reorder',
      tagColor: out0 ? 'red' : 'orange',
      action: 'Open pharmacy',
      route: 'pharmacy',
    });
  }

  const expiring = S.drugs
    .map(d => ({d, days: daysBetween(t, d.exp)}))
    .filter(x => x.days <= 90)
    .sort((a, b) => a.days - b.days);
  if (expiring.length) {
    const expired = expiring.some(x => x.days < 0);
    out.push({
      key: 'expiry',
      severity: expired || expiring[0].days <= 30 ? 'error' : 'warning',
      label: `${expiring.length} ${expiring.length === 1 ? 'batch expires' : 'batches expire'} within 90 days`,
      description: listNames(expiring.map(x => `${x.d.name} (${x.days < 0 ? 'expired' : `${x.days} d`})`)),
      tag: expired ? 'Expired stock' : `Soonest ${expiring[0].days} d`,
      tagColor: expired || expiring[0].days <= 30 ? 'red' : 'orange',
      action: 'Review stock',
      route: 'pharmacy',
    });
  }

  return out.sort((a, b) => RANK[a.severity] - RANK[b.severity]);
}

/** When the clock on a claim started: submission, or admission while the patient is still in. */
function ageingStart(S: HospitalState, c: Claim) {
  if (c.sub) return c.sub;
  return S.adms.find(a => a.id === c.ip)?.adm;
}

const BUCKETS = [
  {label: '0–15 d', lo: 0, hi: 15},
  {label: '16–30 d', lo: 16, hi: 30},
  {label: '31–60 d', lo: 31, hi: 60},
  {label: '61–90 d', lo: 61, hi: 90},
  {label: '90+ d', lo: 91, hi: Infinity},
];

export default function Dashboard() {
  const {S, go, now} = useStore();
  const [claimId, setClaimId] = useState<string | null>(null);
  const t = today();
  const month = t.slice(0, 7);

  const kpi = useMemo(() => {
    const pays = allPayments(S).filter(p => p.day === t);
    const visits = S.visits.filter(v => v.day === t);
    const occ = occupiedBeds(S).size;
    const beds = bedIds(S).length;
    const open = S.claims.filter(OPEN);
    const settled = S.claims.filter(c => c.stage === 'Settled' && c.setDay?.startsWith(month));
    const ded = sum(settled.map(c => c.ded || 0));
    const approved = sum(settled.map(c => (c.settled || 0) + (c.ded || 0)));
    return {
      collected: sum(pays.map(p => p.a)),
      receipts: pays.length,
      upi: sum(pays.filter(p => p.m === 'UPI').map(p => p.a)),
      visits: visits.length,
      completed: visits.filter(v => v.status === 'Completed').length,
      waiting: visits.filter(v => v.status === 'Waiting').length,
      inCons: visits.filter(v => v.status === 'In consultation').length,
      occ,
      beds,
      outstanding: sum(open.map(claimValue)),
      openCount: open.length,
      ded,
      dedRate: approved ? (ded / approved) * 100 : 0,
      settledCount: settled.length,
    };
  }, [S, t, month]);

  const billing = useMemo(() => {
    const days = Array.from({length: 7}, (_, i) => addDays(t, i - 6));
    const rows = days.map(day => {
      const row: Record<string, number | string> = {
        day,
        label: parseDay(day).toLocaleDateString('en-IN', {weekday: 'short', day: 'numeric'}),
      };
      for (const d of DEPTS) row[d] = 0;
      for (const b of S.bills) if (b.day === day) row[deptOf(b)] = (row[deptOf(b)] as number) + Math.round(billGross(b));
      return row;
    });
    const total = sum(rows.flatMap(r => DEPTS.map(d => r[d] as number)));
    return {rows, total};
  }, [S.bills, t]);

  const attention = useMemo(() => needsAttention(S, now, t), [S, now, t]);

  const wards = useMemo(() => {
    const occ = [...occupiedBeds(S).keys()];
    return S.wards.map(w => ({w, occ: occ.filter(b => b.split('-')[0] === w.id).length}));
  }, [S]);

  const ageing = useMemo(() => {
    const rows = BUCKETS.map(b => ({label: b.label, amount: 0, count: 0}));
    for (const c of S.claims.filter(OPEN)) {
      const start = ageingStart(S, c);
      if (!start) continue;
      const age = Math.max(0, daysBetween(start, t));
      const i = BUCKETS.findIndex(b => age >= b.lo && age <= b.hi);
      rows[i].amount += claimValue(c);
      rows[i].count += 1;
    }
    return rows;
  }, [S, t]);
  const overdue60 = sum(ageing.slice(3).map(r => r.amount));

  const opdByDoctor = useMemo(
    () =>
      S.doctors.map(d => {
        const vs = S.visits.filter(v => v.day === t && v.doc === d.id);
        const waiting = vs.filter(v => v.status === 'Waiting').sort((a, b) => a.t - b.t);
        return {
          id: d.id,
          name: d.name,
          dept: d.dept,
          room: d.room,
          waiting: waiting.length,
          oldest: waiting[0]?.t,
          inCons: vs.filter(v => v.status === 'In consultation').length,
          completed: vs.filter(v => v.status === 'Completed').length,
          total: vs.length,
        };
      }),
    [S.doctors, S.visits, t],
  );

  const hour = new Date(now).getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const dateText = new Date(now).toLocaleDateString('en-IN', {weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'});
  const urgent = attention.filter(a => a.severity === 'error').length;

  return (
    <Page
      title={greeting}
      subtitle={`${dateText} · ${S.hosp.name}, ${S.hosp.tag.toLowerCase()}`}
      actions={
        <>
          <Button label="OPD queue" onClick={() => go('opd')} />
          <Button label="Wards" onClick={() => go('ipd')} />
          <Button label="Claims" variant="primary" onClick={() => go('claims')} />
        </>
      }>
      <Grid columns={{minWidth: 190}} gap={4}>
        <Stat
          label="Collected today"
          value={inr(kpi.collected)}
          tone="accent"
          note={kpi.receipts ? `${kpi.receipts} receipts · ${pct(kpi.upi, kpi.collected)}% by UPI` : 'No payments yet today'}
        />
        <Stat
          label="OPD visits today"
          value={`${kpi.completed} / ${kpi.visits}`}
          note={`${kpi.waiting} waiting · ${kpi.inCons} in consultation`}
        />
        <Stat label="Bed occupancy" value={`${pct(kpi.occ, kpi.beds)}%`} note={`${kpi.occ} of ${kpi.beds} beds occupied`} />
        <Stat
          label="Claims outstanding"
          value={inrShort(kpi.outstanding)}
          note={`${kpi.openCount} open ${kpi.openCount === 1 ? 'claim' : 'claims'} with insurers and PM-JAY`}
        />
        <Stat
          label="Deductions this month"
          value={kpi.settledCount ? inr(kpi.ded) : '—'}
          note={
            kpi.settledCount
              ? `${kpi.dedRate.toFixed(1)}% of approved on ${kpi.settledCount} settled ${kpi.settledCount === 1 ? 'claim' : 'claims'}`
              : 'No claims settled yet this month'
          }
        />
      </Grid>

      <Grid columns={{minWidth: 420}} gap={4}>
        <Panel
          title="Needs attention"
          actions={
            attention.length ? (
              <Text type="supporting" color="secondary">
                {urgent ? `${urgent} overdue · ` : ''}
                {attention.length} {attention.length === 1 ? 'item' : 'items'}
              </Text>
            ) : null
          }>
          {attention.length ? (
            <List hasDividers density="compact" edge="flush">
              {attention.map(a => (
                <ListItem
                  key={a.key}
                  align="start"
                  startContent={<StatusDot variant={a.severity} label={SEVERITY_TEXT[a.severity]} tooltip={SEVERITY_TEXT[a.severity]} isPulsing={a.severity === 'error'} />}
                  label={a.label}
                  description={a.description}
                  endContent={
                    <HStack gap={2} vAlign="center">
                      <Token label={a.tag} size="sm" color={a.tagColor} />
                      <Button label={a.action} size="sm" onClick={() => (a.claim ? setClaimId(a.claim) : go(a.route))} />
                    </HStack>
                  }
                />
              ))}
            </List>
          ) : (
            <EmptyState title="All clear" description="No pending pre-auths, queries, stock alerts or long waits right now." isCompact />
          )}
        </Panel>

        <Panel
          title="Billing by department, last 7 days"
          actions={
            <Text type="supporting" color="secondary" hasTabularNumbers>
              {inr(billing.total)} billed
            </Text>
          }>
          {billing.total ? (
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={billing.rows} margin={{top: 8, right: 8, bottom: 0, left: 0}}>
                <CartesianGrid vertical={false} stroke={gridStroke} />
                <XAxis dataKey="label" tick={axisTick} tickLine={false} axisLine={{stroke: gridStroke}} />
                <YAxis tick={axisTick} tickLine={false} axisLine={false} tickFormatter={axisInr} width={56} />
                <Tooltip {...tooltipProps} formatter={v => inr(Number(v))} />
                <Legend formatter={legendText} iconType="circle" />
                {DEPTS.map((d, i) => (
                  <Bar
                    key={d}
                    dataKey={d}
                    stackId="dept"
                    fill={SERIES[i]}
                    stroke="var(--color-background-card)"
                    strokeWidth={1}
                    radius={i === DEPTS.length - 1 ? [4, 4, 0, 0] : 0}
                    maxBarSize={44}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <EmptyState title="No bills in the last 7 days" isCompact />
          )}
        </Panel>
      </Grid>

      <Grid columns={{minWidth: 340}} gap={4}>
        <Panel
          title="Ward occupancy"
          actions={
            <Button label="Open wards" variant="ghost" size="sm" onClick={() => go('ipd')} />
          }>
          <VStack gap={4}>
            {wards.map(({w, occ}) => (
              <ProgressBar
                key={w.id}
                label={`${w.name} · ${inr(w.rate)}/day`}
                value={occ}
                max={w.n}
                hasValueLabel
                formatValueLabel={(v, m) => `${v} of ${m} beds`}
                variant={occ >= w.n ? 'warning' : 'accent'}
              />
            ))}
            <Text type="supporting" color="secondary">
              {kpi.beds - kpi.occ} beds free across {S.wards.length} wards
            </Text>
          </VStack>
        </Panel>

        <Panel
          title="Claims ageing"
          actions={
            <Text type="supporting" color="secondary" hasTabularNumbers>
              {inrShort(kpi.outstanding)} outstanding
            </Text>
          }>
          {kpi.openCount ? (
            <VStack gap={2}>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={ageing} margin={{top: 24, right: 8, bottom: 0, left: 0}}>
                  <CartesianGrid vertical={false} stroke={gridStroke} />
                  <XAxis dataKey="label" tick={axisTick} tickLine={false} axisLine={{stroke: gridStroke}} interval={0} />
                  <YAxis tick={axisTick} tickLine={false} axisLine={false} tickFormatter={axisInr} width={56} />
                  <Tooltip
                    {...tooltipProps}
                    formatter={(v, _n, item) => [`${inr(Number(v))} · ${item?.payload?.count ?? 0} claims`, 'Outstanding']}
                  />
                  <Bar dataKey="amount" fill={SERIES[0]} radius={[4, 4, 0, 0]} maxBarSize={56}>
                    <LabelList dataKey="amount" position="top" formatter={v => (Number(v) ? inrShort(Number(v)) : '')} style={axisTick} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
              <Text type="supporting" color="secondary">
                Days since claim submission, or since admission for patients still in hospital.
                {overdue60 ? ` ${inrShort(overdue60)} is older than 60 days.` : ''}
              </Text>
            </VStack>
          ) : (
            <EmptyState title="No open claims" isCompact />
          )}
        </Panel>
      </Grid>

      <Panel
        title="OPD today by doctor"
        actions={<Button label="Open OPD queue" variant="ghost" size="sm" onClick={() => go('opd')} />}>
        <Table
          idKey="id"
          data={opdByDoctor}
          hasHover
          density="compact"
          emptyState={<EmptyState title="No doctors set up" isCompact />}
          columns={[
            {
              key: 'name',
              header: 'Doctor',
              renderCell: d => (
                <VStack gap={0.5}>
                  <Text weight="medium">{d.name}</Text>
                  <Text type="supporting" color="secondary">
                    {d.dept} · {d.room}
                  </Text>
                </VStack>
              ),
            },
            {
              key: 'waiting',
              header: 'Waiting',
              align: 'end',
              renderCell: d => (
                <HStack gap={2} vAlign="center" hAlign="end">
                  {d.oldest && now - d.oldest > 30 * 60000 ? (
                    <Token label={`${sinceText(d.oldest, now)}`} size="sm" color={now - d.oldest > 60 * 60000 ? 'red' : 'orange'} />
                  ) : null}
                  <Text hasTabularNumbers>{d.waiting}</Text>
                </HStack>
              ),
            },
            {key: 'inCons', header: 'In consultation', align: 'end', renderCell: d => <Text hasTabularNumbers>{d.inCons}</Text>},
            {key: 'completed', header: 'Completed', align: 'end', renderCell: d => <Text hasTabularNumbers>{d.completed}</Text>},
            {
              key: 'total',
              header: 'Progress',
              width: pixel(160),
              renderCell: d =>
                d.total ? (
                  <ProgressBar label={`${d.name} OPD progress`} isLabelHidden value={d.completed} max={d.total} hasValueLabel formatValueLabel={(v, m) => `${v}/${m}`} />
                ) : (
                  <Text type="supporting" color="secondary">
                    No visits
                  </Text>
                ),
            },
          ]}
        />
      </Panel>
      <ClaimDrawer claimId={claimId} onClose={() => setClaimId(null)} />
    </Page>
  );
}
