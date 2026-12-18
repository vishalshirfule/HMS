// OPD prescriptions waiting at the pharmacy counter: check stock, substitute, dispense and bill.
import {useState} from 'react';
import {Card} from '@astryxdesign/core/Card';
import {Table} from '@astryxdesign/core/Table';
import {Selector} from '@astryxdesign/core/Selector';
import {SegmentedControl, SegmentedControlItem} from '@astryxdesign/core/SegmentedControl';
import {Button} from '@astryxdesign/core/Button';
import {Token} from '@astryxdesign/core/Token';
import {Text} from '@astryxdesign/core/Text';
import {Heading} from '@astryxdesign/core/Heading';
import {Divider} from '@astryxdesign/core/Divider';
import {EmptyState} from '@astryxdesign/core/EmptyState';
import {HStack} from '@astryxdesign/core/HStack';
import {VStack} from '@astryxdesign/core/VStack';
import {StackItem} from '@astryxdesign/core/Stack';
import {PatientLink} from '../../components/PatientLink';
import {nextId, useStore} from '../../store';
import type {Bill, Drug, PayMode, Visit} from '../../lib/types';
import {ageSex, doctorOf, fmtDay, fmtTime, inr, lineTotal, patientOf, sinceText, sum, today} from '../../lib/util';
import {drugBillItem, inr2, isExpired, rxQty} from './helpers';

type Line = {key: string; idx: number; rxName: string; dose: string; days: number; drug?: Drug; prescribed?: Drug; qty: number; give: number};

export function DispenseQueue() {
  const {S, update, openPatient, now} = useStore();
  const [subs, setSubs] = useState<Record<string, string>>({});
  const [modes, setModes] = useState<Record<string, PayMode>>({});
  const queue = S.visits.filter(v => v.rxStatus === 'Pending' && v.rx?.length).sort((a, b) => b.t - a.t);

  if (!queue.length)
    return <EmptyState title="No prescriptions waiting" description="Completed OPD consultations with medicines appear here for dispensing." />;

  const linesOf = (v: Visit): Line[] =>
    (v.rx || []).map((l, idx) => {
      const key = `${v.id}:${idx}`;
      const prescribed = S.drugs.find(d => d.id === l.drug);
      const drug = (subs[key] && S.drugs.find(d => d.id === subs[key])) || prescribed;
      const qty = drug ? rxQty(l.dose, l.days, drug.form) : 0;
      const usable = drug && !isExpired(drug) ? drug.stock : 0;
      return {key, idx, rxName: prescribed?.name || l.drug, dose: l.dose, days: l.days, drug, prescribed, qty, give: Math.min(qty, usable)};
    });

  const dispense = (v: Visit, lines: Line[], mode: PayMode) => {
    const p = patientOf(S, v.pid);
    const billId = 'B' + S.seq.bn;
    const items = lines.filter(l => l.drug && l.give > 0).map(l => drugBillItem(l.drug as Drug, l.give));
    const total = Math.round(sum(items.map(x => lineTotal(x.q, x.r, x.g))));
    update(`Dispensed ${items.length} item${items.length === 1 ? '' : 's'} to ${p.name} · bill ${billId}, ${inr(total)} by ${mode}`, d => {
      const t = Date.now();
      const bill: Bill = {
        id: nextId(d, 'bn', 'B'), day: today(), t, kind: 'Pharmacy', pid: v.pid, items, disc: 0,
        pays: [{a: total, m: mode, t, day: today()}], cover: 0, ref: v.id,
      };
      d.bills.unshift(bill);
      for (const l of lines) {
        const x = l.drug && l.give > 0 ? d.drugs.find(y => y.id === l.drug?.id) : undefined;
        if (x) x.stock = Math.max(0, x.stock - l.give);
      }
      const dv = d.visits.find(y => y.id === v.id);
      if (dv) dv.rxStatus = 'Dispensed';
    });
  };

  return (
    <VStack gap={4}>
      {queue.map(v => {
        const p = patientOf(S, v.pid);
        const doc = doctorOf(S, v.doc);
        const lines = linesOf(v);
        const short = lines.filter(l => l.give < l.qty);
        const canGive = lines.some(l => l.give > 0);
        const amount = sum(lines.map(l => (l.drug ? l.give * l.drug.mrp : 0)));
        const mode = modes[v.id] || 'Cash';
        return (
          <Card key={v.id}>
            <VStack gap={3}>
              <HStack gap={3} vAlign="center" wrap="wrap">
                <StackItem size="fill">
                  <VStack gap={0.5}>
                    <HStack gap={2} vAlign="center" wrap="wrap">
                      <PatientLink id={p.id} name={p.name} />
                      <Text type="supporting" color="secondary">
                        {p.id} · {ageSex(p)}
                      </Text>
                    </HStack>
                    <Text type="supporting" color="secondary">
                      {doc?.name || 'Doctor'} · {v.dx || v.complaint}
                    </Text>
                  </VStack>
                </StackItem>
                <VStack gap={0.5}>
                  <Text type="label" hasTabularNumbers>
                    {v.day === today() ? fmtTime(v.t) : `${fmtDay(v.day)}, ${fmtTime(v.t)}`}
                  </Text>
                  <Text type="supporting" color="secondary">
                    Waiting {sinceText(v.t, now)}
                  </Text>
                </VStack>
              </HStack>
              <Table
                idKey="key"
                data={lines}
                density="compact"
                columns={[
                  {
                    key: 'drug',
                    header: 'Medicine',
                    renderCell: l => (
                      <VStack gap={0.5}>
                        <Text>{l.rxName}</Text>
                        <Text type="supporting" color="secondary">
                          {l.dose} × {l.days} {l.days === 1 ? 'day' : 'days'}
                        </Text>
                      </VStack>
                    ),
                  },
                  {
                    key: 'as',
                    header: 'Dispense as',
                    renderCell: l => {
                      const alts = S.drugs.filter(d => l.prescribed && d.form === l.prescribed.form);
                      if (!l.prescribed || alts.length < 2) return <Text color="secondary">As prescribed</Text>;
                      return (
                        <Selector
                          label={`Dispense ${l.rxName} as`}
                          isLabelHidden
                          size="sm"
                          hasSearch
                          width="100%"
                          value={l.drug?.id}
                          onChange={val => val && setSubs(s => ({...s, [l.key]: val}))}
                          options={alts.map(d => ({
                            value: d.id,
                            label: d.id === l.prescribed?.id ? `${d.name} (prescribed)` : d.name,
                            description: `Batch ${d.batch} · ${d.stock} in stock · ${inr2(d.mrp)}`,
                          }))}
                        />
                      );
                    },
                  },
                  {key: 'qty', header: 'Qty', align: 'end', renderCell: l => <Text hasTabularNumbers>{l.qty}</Text>},
                  {
                    key: 'stock',
                    header: 'Stock',
                    renderCell: l =>
                      !l.drug ? (
                        <Token label="Not in formulary" size="sm" color="gray" />
                      ) : isExpired(l.drug) ? (
                        <Token label="Batch expired" size="sm" color="red" />
                      ) : l.give >= l.qty ? (
                        <Token label={`${l.drug.stock} available`} size="sm" color="green" />
                      ) : l.give > 0 ? (
                        <Token label={`Short by ${l.qty - l.give}`} size="sm" color="orange" />
                      ) : (
                        <Token label="Out of stock" size="sm" color="red" />
                      ),
                  },
                  {key: 'amt', header: 'Amount', align: 'end', renderCell: l => <Text hasTabularNumbers>{l.drug ? inr2(l.give * l.drug.mrp) : '—'}</Text>},
                ]}
              />
              <Divider />
              <HStack gap={3} vAlign="center" wrap="wrap">
                <StackItem size="fill">
                  <VStack gap={0.5}>
                    <Heading level={3}>{inr(amount)}</Heading>
                    <Text type="supporting" color="secondary">
                      {short.length
                        ? `${short.length} item${short.length === 1 ? '' : 's'} short: dispensing what is in stock`
                        : 'MRP, GST 5% included'}
                    </Text>
                  </VStack>
                </StackItem>
                <SegmentedControl label="Payment mode" size="sm" value={mode} onChange={m => setModes(s => ({...s, [v.id]: m as PayMode}))}>
                  <SegmentedControlItem value="Cash" label="Cash" />
                  <SegmentedControlItem value="UPI" label="UPI" />
                  <SegmentedControlItem value="Card" label="Card" />
                </SegmentedControl>
                <Button label="Dispense & bill" variant="primary" onClick={() => dispense(v, lines, mode)} isDisabled={!canGive} />
              </HStack>
            </VStack>
          </Card>
        );
      })}
    </VStack>
  );
}
