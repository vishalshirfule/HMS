// Admin dialog to edit the hospital profile shown on the sign-in page, bills, receipts and reports.
import {useState} from 'react';
import {Dialog, DialogHeader} from '@astryxdesign/core/Dialog';
import {FormLayout} from '@astryxdesign/core/FormLayout';
import {TextInput} from '@astryxdesign/core/TextInput';
import {Button} from '@astryxdesign/core/Button';
import {HStack} from '@astryxdesign/core/HStack';
import {VStack} from '@astryxdesign/core/VStack';
import {useStore} from '../store';
import type {Hospital} from '../lib/types';

const FIELDS: {key: keyof Hospital; label: string; isOptional?: boolean}[] = [
  {key: 'name', label: 'Hospital name'},
  {key: 'tag', label: 'Type and size', isOptional: true},
  {key: 'addr', label: 'Address'},
  {key: 'phone', label: 'Reception phone'},
  {key: 'gstin', label: 'GSTIN', isOptional: true},
  {key: 'hfr', label: 'HFR ID (ABDM facility ID)', isOptional: true},
  {key: 'reg', label: 'Registration (Clinical Establishments Act)', isOptional: true},
];

export function HospitalProfileDialog({onClose}: {onClose: () => void}) {
  const {S, update} = useStore();
  const [f, setF] = useState<Hospital>({...S.hosp});
  const canSave = f.name.trim() && f.addr.trim() && f.phone.trim() && JSON.stringify(f) !== JSON.stringify(S.hosp);

  const save = () => {
    if (!canSave) return;
    const next = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, String(v).trim()])) as Hospital;
    update('Updated the hospital profile', d => {
      d.hosp = next;
    });
    document.title = `${next.name} · HMS`;
    onClose();
  };

  return (
    <Dialog isOpen onOpenChange={o => !o && onClose()} width={560} purpose="form">
      <VStack gap={4}>
        <DialogHeader
          title="Edit hospital profile"
          subtitle="Shown on the sign-in page and printed on every bill, receipt and report."
          onOpenChange={o => !o && onClose()}
        />
        <FormLayout>
          {FIELDS.map((x, i) => (
            <TextInput
              key={x.key}
              label={x.label}
              value={f[x.key]}
              onChange={v => setF(cur => ({...cur, [x.key]: v}))}
              isOptional={x.isOptional}
              hasAutoFocus={i === 0}
            />
          ))}
        </FormLayout>
        <HStack gap={2} hAlign="end">
          <Button label="Cancel" variant="ghost" onClick={onClose} />
          <Button label="Save profile" variant="primary" onClick={save} isDisabled={!canSave} />
        </HStack>
      </VStack>
    </Dialog>
  );
}
