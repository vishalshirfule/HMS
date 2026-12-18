// Insurance & claims: PM-JAY and TPA claims from pre-auth to settlement, IRDAI clocks and where money is lost.
import {useMemo, useState} from 'react';
import {Table, pixel} from '@astryxdesign/core/Table';
import {TextInput} from '@astryxdesign/core/TextInput';
import {SegmentedControl, SegmentedControlItem} from '@astryxdesign/core/SegmentedControl';
import {SelectableCard} from '@astryxdesign/core/SelectableCard';
import {Button} from '@astryxdesign/core/Button';
import {Token} from '@astryxdesign/core/Token';
import {Text} from '@astryxdesign/core/Text';
import {Grid} from '@astryxdesign/core/Grid';
import {HStack} from '@astryxdesign/core/HStack';
import {VStack} from '@astryxdesign/core/VStack';
import {StackItem} from '@astryxdesign/core/Stack';
import {ProgressBar} from '@astryxdesign/core/ProgressBar';
import {List, ListItem} from '@astryxdesign/core/List';
import {EmptyState} from '@astryxdesign/core/EmptyState';
import {PatientLink} from '../components/PatientLink';
import {MagnifyingGlassIcon} from '@heroicons/react/24/outline';
import {useStore} from '../store';
import {Page, Panel, Stat} from '../components/Page';
import type {Claim} from '../lib/types';
import {daysBetween, inr, inrShort, payerColor, sum} from '../lib/util';
import {ClockCell, REASON_TIPS, STAGES, admOf, claimValue, irdaiClock, isOpen, stageColor} from './claims/shared';
import {ClaimDrawer} from './claims/ClaimDrawer';

export default function Claims() {
  const {S, openPatient, now} = useStore();
  const [stage, setStage] = useState('all');
  const [scheme, setScheme] = useState('all');
  const [q, setQ] = useState('');
  const [claimId, setClaimId] = useState<string | null>(null);

  const names = useMemo(() => new Map(S.patients.map(p => [p.id, p.name])), [S.patients]);
  const pkgName = useMemo(() => new Map(S.packages.map(p => [p.code, p.name])), [S.packages]);

  const stats = useMemo(() => {
    const open = S.claims.filter(isOpen);
    const waiting = S.claims.filter(c => c.stage === 'Pre-auth sent' || c.stage === 'Discharge approval');
    const overdue = waiting.filter(c => irdaiClock(c, now)?.isOver);
    const queries = S.claims.filter(c => c.stage === 'Query raised');
    const settled = S.claims.filter(c => c.stage === 'Settled');
    const timed = settled.filter(c => c.sub && c.setDay);
    const avgDays = timed.length ? sum(timed.map(c => daysBetween(c.sub!, c.setDay!))) / timed.length : null;
    const ded = sum(settled.map(c => c.ded || 0));
    const approved = sum(settled.map(c => c.approved));
    const byReason = new Map<string, {amt: number; n: number}>();
    for (const c of settled)
      if (c.ded) {
        const k = c.reason || 'Other';
        const r = byReason.get(k) || {amt: 0, n: 0};
        r.amt += c.ded;
        r.n += 1;
        byReason.set(k, r);
      }
    return {
      open,
      openValue: sum(open.map(claimValue)),
      waiting,
      overdue,
      queries,
      settled,
      avgDays,
      ded,
      dedRate: approved ? ded / approved : 0,
      reasons: [...byReason].map(([reason, r]) => ({reason, ...r})).sort((a, b) => b.amt - a.amt),
    };
  }, [S.claims, now]);

  const counts = useMemo(
    () => new Map(STAGES.map(s => [s, S.claims.filter(c => c.stage === s && (scheme === 'all' || c.scheme === scheme))])),
    [S.claims, scheme],
  );

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    const urgency = (c: Claim) => {
      const k = irdaiClock(c, now);
      return k ? (k.isOver ? 0 : 1) : c.stage === 'Query raised' ? 2 : 3 + STAGES.indexOf(c.stage);
    };
    return S.claims
      .filter(
        c =>
          (stage === 'all' || c.stage === stage) &&
          (scheme === 'all' || c.scheme === scheme) &&
          (!s || [c.id, c.pid, c.ip, names.get(c.pid), c.payer, c.tpa].some(x => x?.toLowerCase().includes(s))),
      )
      .sort((a, b) => urgency(a) - urgency(b) || (b.log[b.log.length - 1]?.t || 0) - (a.log[a.log.length - 1]?.t || 0));
  }, [S.claims, stage, scheme, q, names, now]);

  const top = stats.reasons[0];
  const maxReason = Math.max(1, ...stats.reasons.map(r => r.amt));
  const clocks = stats.waiting
    .map(c => ({c, k: irdaiClock(c, now)!}))
    .filter(x => x.k)
    .sort((a, b) => b.k.mins / b.k.limit - a.k.mins / a.k.limit);

  return (
    <Page title="Insurance & claims" subtitle="PM-JAY and TPA claims from pre-auth to settlement, with IRDAI clocks">
      <Grid columns={{minWidth: 180}} gap={4}>
        <Stat label="Open claims" value={stats.open.length} note={`${inrShort(stats.openValue)} approved or estimated`} />
        <Stat
          label="Awaiting insurer reply"
          value={stats.waiting.length}
          tone={stats.overdue.length ? 'accent' : undefined}
          note={stats.overdue.length ? `${stats.overdue.length} past the IRDAI clock` : 'All within IRDAI clocks'}
        />
        <Stat label="Queries to answer" value={stats.queries.length} note={stats.queries.length ? 'Each day open delays payment' : 'None pending'} />
        <Stat
          label="Average days to settle"
          value={stats.avgDays === null ? '—' : `${Math.round(stats.avgDays)} d`}
          note={`Submission to payment, ${stats.settled.length} settled`}
        />
        <Stat label="Deduction rate" value={`${(stats.dedRate * 100).toFixed(1)}%`} note={`${inr(stats.ded)} deducted on settled claims`} />
      </Grid>

      <VStack gap={3}>
        <Grid columns={{minWidth: 132}} gap={2}>
          <SelectableCard label="All stages" isSelected={stage === 'all'} onChange={() => setStage('all')} padding={3}>
            <VStack gap={1}>
              <Text type="supporting" color="secondary">
                All stages
              </Text>
              <Text type="large" weight="semibold" hasTabularNumbers>
                {scheme === 'all' ? S.claims.length : S.claims.filter(c => c.scheme === scheme).length}
              </Text>
            </VStack>
          </SelectableCard>
          {STAGES.map((s, i) => {
            const list = counts.get(s) || [];
            return (
              <SelectableCard key={s} label={`${s}, ${list.length} claims`} isSelected={stage === s} onChange={() => setStage(stage === s ? 'all' : s)} padding={3}>
                <VStack gap={1}>
                  <Text type="supporting" color="secondary">
                    {i + 1}. {s}
                  </Text>
                  <HStack gap={2} vAlign="center" wrap="wrap">
                    <Text type="large" weight="semibold" hasTabularNumbers>
                      {list.length}
                    </Text>
                    <Text type="supporting" color="secondary" hasTabularNumbers>
                      {inrShort(sum(list.map(c => (s === 'Settled' ? c.settled || 0 : claimValue(c)))))}
                    </Text>
                  </HStack>
                </VStack>
              </SelectableCard>
            );
          })}
        </Grid>

        <HStack gap={3} wrap="wrap" vAlign="end">
          <StackItem size="fill">
            <TextInput
              label="Search claims"
              isLabelHidden
              startIcon={MagnifyingGlassIcon}
              placeholder="Patient, claim no., IP no., insurer or TPA"
              value={q}
              onChange={setQ}
              hasClear
              width="100%"
            />
          </StackItem>
          <SegmentedControl label="Scheme" value={scheme} onChange={setScheme}>
            <SegmentedControlItem value="all" label="All" />
            <SegmentedControlItem value="PM-JAY" label="PM-JAY" />
            <SegmentedControlItem value="Insurance" label="Insurance" />
          </SegmentedControl>
        </HStack>

        <Table
          idKey="id"
          data={rows}
          hasHover
          emptyState={<EmptyState title="No claims here" description="Try another stage, scheme or search." isCompact />}
          columns={[
            {key: 'id', header: 'Claim no.', renderCell: c => <Button label={c.id} variant="ghost" size="sm" onClick={() => setClaimId(c.id)} />},
            {
              key: 'pid',
              header: 'Patient',
              renderCell: c => (
                <VStack gap={0.5} hAlign="start">
                  <PatientLink id={c.pid} name={names.get(c.pid) || c.pid} />
                  <Text type="supporting" color="secondary">
                    {c.ip}
                  </Text>
                </VStack>
              ),
            },
            {
              key: 'payer',
              header: 'Payer',
              width: pixel(220),
              renderCell: c => (
                <VStack gap={0.5} hAlign="start">
                  <Token label={c.scheme} size="sm" color={payerColor(c.scheme)} />
                  <Text>{c.scheme === 'PM-JAY' ? 'State Health Agency' : c.payer}</Text>
                  <Text type="supporting" color="secondary">
                    {c.tpa}
                  </Text>
                </VStack>
              ),
            },
            {key: 'pkg', header: 'Package', renderCell: c => pkgName.get(c.pkg) || c.pkg},
            {key: 'est', header: 'Claimed', align: 'end', renderCell: c => <Text hasTabularNumbers>{inr(c.est)}</Text>},
            {
              key: 'approved',
              header: 'Approved',
              align: 'end',
              renderCell: c => (c.approved ? <Text hasTabularNumbers>{inr(c.approved)}</Text> : <Text color="secondary">—</Text>),
            },
            {key: 'stage', header: 'Stage', renderCell: c => <Token label={c.stage} size="sm" color={stageColor(c.stage)} />},
            {key: 'clock', header: 'Clock', renderCell: c => <ClockCell c={c} adm={admOf(S, c)} now={now} />},
          ]}
        />
      </VStack>

      <Grid columns={{minWidth: 340}} gap={4}>
        <Panel title="Where money is lost">
          {stats.reasons.length ? (
            <VStack gap={4}>
              {top ? (
                <Text>
                  <Text weight="semibold">{top.reason}</Text> cost {inr(top.amt)} across {top.n} {top.n === 1 ? 'claim' : 'claims'},{' '}
                  {Math.round((top.amt / (stats.ded || 1)) * 100)}% of all deductions. {REASON_TIPS[top.reason] || ''}
                </Text>
              ) : null}
              {stats.reasons.map(r => (
                <VStack key={r.reason} gap={1}>
                  <HStack gap={2} hAlign="between" wrap="wrap">
                    <Text type="supporting">{r.reason}</Text>
                    <Text type="supporting" color="secondary" hasTabularNumbers>
                      {inr(r.amt)} · {r.n} {r.n === 1 ? 'claim' : 'claims'}
                    </Text>
                  </HStack>
                  <ProgressBar label={r.reason} isLabelHidden value={r.amt} max={maxReason} variant={r === top ? 'warning' : 'neutral'} />
                </VStack>
              ))}
              <Text type="supporting" color="secondary">
                Deductions on {stats.settled.length} settled claims, against {inr(sum(stats.settled.map(c => c.approved)))} approved.
              </Text>
            </VStack>
          ) : (
            <EmptyState title="No deductions yet" description="Deductions appear here once claims settle short of the approved amount." isCompact />
          )}
        </Panel>

        <Panel title="IRDAI clocks running">
          {clocks.length ? (
            <List hasDividers density="compact">
              {clocks.map(({c, k}) => (
                <ListItem
                  key={c.id}
                  label={names.get(c.pid) || c.pid}
                  description={`${c.id} · ${c.stage === 'Pre-auth sent' ? 'Cashless pre-auth, 1 h limit' : 'Discharge approval, 3 h limit'} · ${c.tpa}`}
                  endContent={
                    <HStack gap={2} vAlign="center">
                      {k.isOver ? <Token label={`Over by ${k.mins - k.limit} min`} size="sm" color="red" /> : <Text hasTabularNumbers>{k.limit - k.mins} min left</Text>}
                      <Button label="Open" size="sm" variant="ghost" onClick={() => setClaimId(c.id)} />
                    </HStack>
                  }
                />
              ))}
            </List>
          ) : (
            <EmptyState title="No clocks running" description="Pre-auth and discharge requests waiting on insurers appear here." isCompact />
          )}
        </Panel>
      </Grid>

      <ClaimDrawer claimId={claimId} onClose={() => setClaimId(null)} />
    </Page>
  );
}
