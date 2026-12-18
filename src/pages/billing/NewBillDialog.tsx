// New bill: pick a patient, add tariff, lab, pharmacy or custom lines, see GST live, take payment now.
import {useMemo, useState} from 'react';
import {Dialog, DialogHeader} from '@astryxdesign/core/Dialog';
import {Table} from '@astryxdesign/core/Table';
import {Selector} from '@astryxdesign/core/Selector';
import {TextInput} from '@astryxdesign/core/TextInput';
import {NumberInput} from '@astryxdesign/core/NumberInput';
import {SegmentedControl, SegmentedControlItem} from '@astryxdesign/core/SegmentedControl';
import {Button} from '@astryxdesign/core/Button';
import {IconButton} from '@astryxdesign/core/IconButton';
import {Icon} from '@astryxdesign/core/Icon';
import {Text} from '@astryxdesign/core/Text';
import {HStack} from '@astryxdesign/core/HStack';
import {VStack} from '@astryxdesign/core/VStack';
import {StackItem} from '@astryxdesign/core/Stack';
import {Grid} from '@astryxdesign/core/Grid';
import {Card} from '@astryxdesign/core/Card';
import {Divider} from '@astryxdesign/core/Divider';
import {EmptyState} from '@astryxdesign/core/EmptyState';
import {Banner} from '@astryxdesign/core/Banner';
import {TrashIcon} from '@heroicons/react/24/outline';
import {nextId, useStore} from '../../store';
import {PatientPicker} from '../../components/PatientForms';
import type {Bill, PayMode} from '../../lib/types';
import {fmtDay, inr, lineTotal, patientOf, sum, today} from '../../lib/util';
import {MODES, inr2} from './shared';

type NewKind = Exclude<Bill['kind'], 'IPD'>;
type Line = {key: string; d: string; q: number; r: number; g: number; src: string; doc?: string; drug?: string; isCustom?: boolean};

const NEW_KINDS: NewKind[] = ['OPD', 'Lab', 'Pharmacy', 'Procedure'];
let uid = 0;

export function NewBillDialog({isOpen, onOpenChange, onSaved}: {isOpen: boolean; onOpenChange: (o: boolean) => void; onSaved: (id: string) => void}) {
  const {S, update} = useStore();
  const [pid, setPid] = useState<string | null>(null);
  const [kind, setKind] = useState<NewKind>('OPD');
  const [lines, setLines] = useState<Line[]>([]);
  const [disc, setDisc] = useState<number | null>(null);
  const [pay, setPay] = useState<number | null>(null);
  const [mode, setMode] = useState<PayMode>('UPI');

  const reset = () => {
    setPid(null);
    setKind('OPD');
    setLines([]);
    setDisc(null);
    setPay(null);
    setMode('UPI');
  };
  const close = () => {
    reset();
    onOpenChange(false);
  };

  // Every billable thing, keyed by source so the picker can add it as a line.
  const catalog = useMemo(() => {
    const m = new Map<string, Omit<Line, 'key' | 'q'>>();
    for (const dc of S.doctors) m.set('c:' + dc.id, {d: `Consultation, ${dc.name}`, r: dc.fee, g: 0, src: 'c:' + dc.id, doc: dc.id});
    for (const t of S.tariff) m.set('t:' + t.code, {d: t.name, r: t.rate, g: t.gst || 0, src: 't:' + t.code});
    for (const t of S.tests) m.set('l:' + t.code, {d: t.name, r: t.price, g: 0, src: 'l:' + t.code});
    for (const x of S.drugs) m.set('d:' + x.id, {d: `${x.name} (${x.batch})`, r: Math.round((x.mrp / 1.05) * 100) / 100, g: 5, src: 'd:' + x.id, drug: x.id});
    return m;
  }, [S.doctors, S.tariff, S.tests, S.drugs]);

  const options = useMemo(() => {
    const sections = {
      OPD: {type: 'section' as const, title: 'Consultations', options: S.doctors.map(dc => ({value: 'c:' + dc.id, label: `Consultation, ${dc.name}`, description: `${dc.dept} · ${inr(dc.fee)}`}))},
      Procedure: {type: 'section' as const, title: 'Hospital tariff (GST-exempt)', options: S.tariff.map(t => ({value: 't:' + t.code, label: t.name, description: `${t.code} · ${inr(t.rate)}`}))},
      Lab: {type: 'section' as const, title: 'Lab tests (GST-exempt)', options: S.tests.map(t => ({value: 'l:' + t.code, label: t.name, description: `${t.code} · ${inr(t.price)}`}))},
      Pharmacy: {
        type: 'section' as const,
        title: 'Medicines (GST 5%)',
        options: S.drugs.map(x => ({
          value: 'd:' + x.id,
          label: `${x.name} (${x.batch})`,
          description: `MRP ${inr2(x.mrp)} · ${x.stock} in stock · exp ${fmtDay(x.exp)}`,
          disabled: x.stock <= 0,
        })),
      },
    };
    const order: NewKind[] = [kind, ...NEW_KINDS.filter(k => k !== kind)];
    return order.map(k => sections[k]);
  }, [S.doctors, S.tariff, S.tests, S.drugs, kind]);

  const add = (src: string) => {
    const item = catalog.get(src);
    if (!item) return;
    setLines(ls => {
      const hit = ls.find(l => l.src === src);
      if (hit) return ls.map(l => (l === hit ? {...l, q: l.q + 1} : l));
      return [...ls, {...item, key: 'k' + ++uid, q: 1}];
    });
  };
  const addCustom = () => setLines(ls => [...ls, {key: 'k' + ++uid, d: '', q: 1, r: 0, g: 0, src: 'custom', isCustom: true}]);
  const patch = (key: string, p: Partial<Line>) => setLines(ls => ls.map(l => (l.key === key ? {...l, ...p} : l)));
  const remove = (key: string) => setLines(ls => ls.filter(l => l.key !== key));

  const taxable = sum(lines.map(l => l.q * l.r));
  const gst = sum(lines.map(l => (l.q * l.r * l.g) / 100));
  const discount = Math.min(disc || 0, taxable + gst);
  const total = Math.max(0, taxable + gst - discount);
  const paying = Math.min(pay || 0, Math.round(total));
  const stockOf = (l: Line) => (l.drug ? S.drugs.find(x => x.id === l.drug)?.stock ?? 0 : Infinity);
  const overStock = lines.filter(l => l.q > stockOf(l));
  const isValid = !!pid && lines.length > 0 && lines.every(l => l.d.trim() && l.r > 0 && l.q > 0) && overStock.length === 0;

  const save = () => {
    if (!pid) return;
    const id = 'B' + S.seq.bn;
    const p = patientOf(S, pid);
    update(`Bill ${id} saved for ${p.name}${paying ? `, ${inr(paying)} received by ${mode}` : ''}`, d => {
      const t = Date.now();
      const items = lines.map(l => ({d: l.d.trim(), q: l.q, r: l.r, g: l.g, ...(l.doc ? {doc: l.doc} : {})}));
      d.bills.unshift({
        id: nextId(d, 'bn', 'B'), day: today(), t, kind, pid, items, disc: Math.round(discount * 100) / 100,
        pays: paying > 0 ? [{a: paying, m: mode, t, day: today()}] : [], cover: 0,
      });
      for (const l of lines) {
        const drug = l.drug ? d.drugs.find(x => x.id === l.drug) : undefined;
        if (drug) drug.stock = Math.max(0, drug.stock - l.q);
      }
    });
    reset();
    onOpenChange(false);
    onSaved(id);
  };

  return (
    <Dialog isOpen={isOpen} onOpenChange={o => (o ? onOpenChange(true) : close())} width={960} maxHeight="92dvh" purpose="form">
      <VStack gap={5}>
        <DialogHeader title="New bill" subtitle="OPD, lab, pharmacy or procedure. IPD bills are raised at discharge." onOpenChange={o => !o && close()} />

        <Grid columns={{minWidth: 260}} gap={4}>
          <PatientPicker value={pid} onChange={setPid} />
          <VStack gap={1}>
            <Text type="label">Bill type</Text>
            <SegmentedControl label="Bill type" value={kind} onChange={v => setKind(v as NewKind)} layout="fill">
              {NEW_KINDS.map(k => (
                <SegmentedControlItem key={k} value={k} label={k} />
              ))}
            </SegmentedControl>
          </VStack>
        </Grid>

        <HStack gap={2} vAlign="end" wrap="wrap">
          <StackItem size="fill">
            <Selector
              label="Add item"
              hasSearch
              searchPlaceholder="Search tariff, tests or medicines"
              placeholder="Search tariff, lab tests, medicines…"
              width="100%"
              value={undefined}
              onChange={v => v && add(v)}
              options={options}
            />
          </StackItem>
          <Button label="Add custom line" onClick={addCustom} />
        </HStack>

        <Table
          idKey="key"
          density="compact"
          data={lines}
          verticalAlign="middle"
          emptyState={<EmptyState title="No items yet" description="Add from the tariff, lab tests or medicines, or add a custom line." isCompact />}
          columns={[
            {
              key: 'd',
              header: 'Description',
              renderCell: l =>
                l.isCustom ? (
                  <TextInput label="Description" isLabelHidden size="sm" placeholder="Description" value={l.d} onChange={v => patch(l.key, {d: v})} width="100%" />
                ) : (
                  <Text>{l.d}</Text>
                ),
            },
            {
              key: 'q',
              header: 'Qty',
              renderCell: l => (
                <NumberInput
                  label={`Quantity, ${l.d || 'custom line'}`}
                  isLabelHidden
                  size="sm"
                  width={88}
                  min={1}
                  isIntegerOnly
                  value={l.q}
                  onChange={v => patch(l.key, {q: v || 1})}
                  status={l.q > stockOf(l) ? {type: 'error', message: `${stockOf(l)} in stock`} : undefined}
                  statusVariant="tooltip"
                />
              ),
            },
            {
              key: 'r',
              header: 'Rate',
              align: 'end',
              renderCell: l =>
                l.isCustom ? (
                  <NumberInput label="Rate" isLabelHidden size="sm" width={112} min={0} units="₹" value={l.r || null} onChange={v => patch(l.key, {r: v || 0})} />
                ) : (
                  <Text hasTabularNumbers>{inr2(l.r)}</Text>
                ),
            },
            {
              key: 'g',
              header: 'GST %',
              align: 'end',
              renderCell: l =>
                l.isCustom ? (
                  <Selector label="GST rate" isLabelHidden size="sm" value={String(l.g)} onChange={v => patch(l.key, {g: Number(v)})} options={['0', '5', '12', '18']} />
                ) : (
                  <Text hasTabularNumbers>{l.g ? `${l.g}%` : 'Exempt'}</Text>
                ),
            },
            {key: 'total', header: 'Total', align: 'end', renderCell: l => <Text hasTabularNumbers weight="medium">{inr2(lineTotal(l.q, l.r, l.g))}</Text>},
            {
              key: 'x',
              header: '',
              align: 'end',
              renderCell: l => <IconButton label={`Remove ${l.d || 'line'}`} icon={<Icon icon={TrashIcon} />} variant="ghost" size="sm" onClick={() => remove(l.key)} />,
            },
          ]}
        />

        {overStock.length ? (
          <Banner status="error" title={`Not enough stock for ${overStock.map(l => l.d).join(', ')}`} collapsible={false} />
        ) : null}

        <Grid columns={{minWidth: 300}} gap={4}>
          <VStack gap={4}>
            <NumberInput label="Discount" isOptional units="₹" min={0} value={disc} onChange={setDisc} width={200} />
            <HStack gap={3} vAlign="end" wrap="wrap">
              <NumberInput
                label="Payment now"
                description="Leave empty to bill on credit; part payment is fine."
                units="₹"
                min={0}
                value={pay}
                onChange={setPay}
                width={200}
              />
              <Button label="Full amount" variant="ghost" onClick={() => setPay(Math.round(total))} isDisabled={total <= 0} />
            </HStack>
            <VStack gap={1}>
              <Text type="label">Mode</Text>
              <SegmentedControl label="Payment mode" value={mode} onChange={v => setMode(v as PayMode)} isDisabled={!paying}>
                {MODES.map(m => (
                  <SegmentedControlItem key={m} value={m} label={m} />
                ))}
              </SegmentedControl>
            </VStack>
          </VStack>
          <Card variant="muted">
            <VStack gap={2}>
              <Summary label="Taxable value" value={inr2(taxable)} />
              <Summary label="GST" value={inr2(gst)} />
              {discount ? <Summary label="Discount" value={`−${inr2(discount)}`} /> : null}
              <Divider />
              <Summary label="Bill total" value={inr2(total)} isStrong />
              <Summary label={`Paying now${paying ? ` by ${mode}` : ''}`} value={inr(paying)} />
              <Summary label="Balance due" value={inr(Math.max(0, Math.round(total) - paying))} isStrong />
            </VStack>
          </Card>
        </Grid>

        <HStack gap={2} hAlign="end">
          <Button label="Cancel" variant="ghost" onClick={close} />
          <Button label="Save bill" variant="primary" onClick={save} isDisabled={!isValid} />
        </HStack>
      </VStack>
    </Dialog>
  );
}

function Summary({label, value, isStrong}: {label: string; value: string; isStrong?: boolean}) {
  return (
    <HStack gap={4} hAlign="between">
      <Text color={isStrong ? 'primary' : 'secondary'} weight={isStrong ? 'semibold' : undefined}>
        {label}
      </Text>
      <Text hasTabularNumbers weight={isStrong ? 'semibold' : undefined}>
        {value}
      </Text>
    </HStack>
  );
}
