// Goods received (GRN) and stock adjustment dialogs for the pharmacy store.
import {useState} from 'react';
import {Dialog, DialogHeader} from '@astryxdesign/core/Dialog';
import {FormLayout} from '@astryxdesign/core/FormLayout';
import {Selector} from '@astryxdesign/core/Selector';
import {TextInput} from '@astryxdesign/core/TextInput';
import {NumberInput} from '@astryxdesign/core/NumberInput';
import {DateInput, type DateInputProps} from '@astryxdesign/core/DateInput';
import {MetadataList, MetadataListItem} from '@astryxdesign/core/MetadataList';
import {Button} from '@astryxdesign/core/Button';
import {Text} from '@astryxdesign/core/Text';
import {HStack} from '@astryxdesign/core/HStack';
import {VStack} from '@astryxdesign/core/VStack';
import {StackItem} from '@astryxdesign/core/Stack';
import {useStore} from '../../store';
import {addDays, fmtDayYear, today} from '../../lib/util';
import {inr2} from './helpers';

type ISODate = NonNullable<DateInputProps['value']>;

/** Purchase entry: adds received quantity and makes the new batch the dispensing batch. */
export function GrnDialog({drugId, onClose}: {drugId: string | null; onClose: () => void}) {
  const {S, update} = useStore();
  const [id, setId] = useState<string | null>(drugId);
  const drug = S.drugs.find(d => d.id === id);
  const [qty, setQty] = useState<number | null>(null);
  const [batch, setBatch] = useState('');
  // Blank on purpose: the expiry must be read off the strip, not accepted from a default.
  const [exp, setExp] = useState<string>('');
  const [mrp, setMrp] = useState<number | null>(drug?.mrp ?? null);
  const [supplier, setSupplier] = useState('');
  const pick = (v: string) => {
    setId(v);
    setMrp(S.drugs.find(d => d.id === v)?.mrp ?? null);
  };
  const expOk = /^\d{4}-\d{2}-\d{2}$/.test(exp) && exp > today();
  const canSave = !!drug && !!qty && qty > 0 && batch.trim().length > 1 && expOk && !!mrp && mrp > 0;

  const save = () => {
    if (!drug || !qty || !mrp) return;
    const b = batch.trim().toUpperCase();
    update(`Received ${qty} × ${drug.name}, batch ${b}`, d => {
      const x = d.drugs.find(y => y.id === drug.id);
      if (!x) return;
      x.stock += qty;
      x.batch = b;
      x.exp = exp;
      x.mrp = mrp;
    });
    onClose();
  };

  return (
    <Dialog isOpen onOpenChange={o => !o && onClose()} width={520} purpose="form">
      <VStack gap={4}>
        <DialogHeader title="Purchase entry (GRN)" subtitle="Record stock received from the distributor." onOpenChange={o => !o && onClose()} />
        <FormLayout>
          <Selector
            label="Item"
            hasSearch
            searchPlaceholder="Search the formulary"
            width="100%"
            value={id ?? undefined}
            onChange={v => v && pick(v)}
            options={S.drugs.map(d => ({value: d.id, label: d.name, description: `${d.form} · in stock ${d.stock} · batch ${d.batch}`}))}
          />
          {drug ? (
            <Text type="supporting" color="secondary">
              Current batch {drug.batch}, expires {fmtDayYear(drug.exp)}, {drug.stock} in stock. The received batch becomes the dispensing batch.
            </Text>
          ) : null}
          <HStack gap={3} wrap="wrap">
            <StackItem size="fill">
              <NumberInput label="Quantity received" value={qty} onChange={setQty} min={1} isIntegerOnly hasAutoFocus={!!drugId} units={drug?.form} />
            </StackItem>
            <StackItem size="fill">
              <NumberInput label="MRP per unit" value={mrp} onChange={setMrp} min={0.01} step={0.1} formatValue={inr2} description="GST inclusive" />
            </StackItem>
          </HStack>
          <HStack gap={3} wrap="wrap">
            <StackItem size="fill">
              <TextInput label="Batch number" value={batch} onChange={setBatch} placeholder="e.g. PAR2491" />
            </StackItem>
            <StackItem size="fill">
              <DateInput
                label="Expiry date"
                value={exp as ISODate}
                onChange={v => setExp(v || '')}
                min={addDays(today(), 1) as ISODate}
                format="date"
                status={exp && !expOk ? {type: 'error', message: 'Expiry must be after today'} : undefined}
              />
            </StackItem>
          </HStack>
          <TextInput label="Supplier and invoice number" value={supplier} onChange={setSupplier} placeholder="e.g. Shree Medical Agencies, INV-2291" isOptional />
        </FormLayout>
        <HStack gap={2} hAlign="end">
          <Button label="Cancel" variant="ghost" onClick={onClose} />
          <Button label="Save GRN" variant="primary" onClick={save} isDisabled={!canSave} />
        </HStack>
      </VStack>
    </Dialog>
  );
}

const REASONS = ['Physical count mismatch', 'Damaged or broken', 'Expired stock removed', 'Returned to distributor', 'Issued to ward'];

/** Stock adjustment: set the physical count with a reason. */
export function AdjustDialog({drugId, onClose}: {drugId: string; onClose: () => void}) {
  const {S, update} = useStore();
  const drug = S.drugs.find(d => d.id === drugId);
  const [count, setCount] = useState<number | null>(drug?.stock ?? null);
  const [reason, setReason] = useState(REASONS[0]);
  if (!drug) return null;
  const diff = count === null ? 0 : count - drug.stock;
  const canSave = count !== null && count >= 0 && diff !== 0;

  const save = () => {
    if (count === null) return;
    update(`${drug.name}: stock set to ${count} (${diff > 0 ? '+' : ''}${diff}, ${reason.toLowerCase()})`, d => {
      const x = d.drugs.find(y => y.id === drug.id);
      if (x) x.stock = count;
    });
    onClose();
  };

  return (
    <Dialog isOpen onOpenChange={o => !o && onClose()} width={460} purpose="form">
      <VStack gap={4}>
        <DialogHeader title="Adjust stock" subtitle={drug.name} onOpenChange={o => !o && onClose()} />
        <MetadataList columns="multi">
          <MetadataListItem label="Batch">{drug.batch}</MetadataListItem>
          <MetadataListItem label="System stock">{drug.stock}</MetadataListItem>
          <MetadataListItem label="Difference">{count === null ? '—' : `${diff > 0 ? '+' : ''}${diff}`}</MetadataListItem>
        </MetadataList>
        <FormLayout>
          <NumberInput label="Physical count" value={count} onChange={setCount} min={0} isIntegerOnly hasAutoFocus units={drug.form} />
          <Selector label="Reason" value={reason} onChange={v => v && setReason(v)} options={REASONS} />
        </FormLayout>
        <HStack gap={2} hAlign="end">
          <Button label="Cancel" variant="ghost" onClick={onClose} />
          <Button label="Save adjustment" variant="primary" onClick={save} isDisabled={!canSave} />
        </HStack>
      </VStack>
    </Dialog>
  );
}
