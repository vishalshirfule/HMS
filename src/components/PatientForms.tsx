// Shared patient controls: a searchable patient picker and the registration dialog.
import {useState} from 'react';
import {Selector} from '@astryxdesign/core/Selector';
import {Dialog, DialogHeader} from '@astryxdesign/core/Dialog';
import {FormLayout} from '@astryxdesign/core/FormLayout';
import {TextInput} from '@astryxdesign/core/TextInput';
import {NumberInput} from '@astryxdesign/core/NumberInput';
import {SegmentedControl, SegmentedControlItem} from '@astryxdesign/core/SegmentedControl';
import {Button} from '@astryxdesign/core/Button';
import {HStack} from '@astryxdesign/core/HStack';
import {VStack} from '@astryxdesign/core/VStack';
import {StackItem} from '@astryxdesign/core/Stack';
import {Banner} from '@astryxdesign/core/Banner';
import {nextId, useStore} from '../store';
import type {Patient, Payer} from '../lib/types';
import {today} from '../lib/util';

export function PatientPicker({value, onChange, label = 'Patient', filter}: {value: string | null; onChange: (id: string) => void; label?: string; filter?: (p: Patient) => boolean}) {
  const {S} = useStore();
  const list = filter ? S.patients.filter(filter) : S.patients;
  return (
    <Selector
      label={label}
      hasSearch
      searchPlaceholder="Name, UHID or phone"
      width="100%"
      value={value ?? undefined}
      onChange={v => v && onChange(v)}
      options={list.map(p => ({value: p.id, label: p.name, description: `${p.id} · ${p.age} y ${p.sex} · ${p.phone}`}))}
    />
  );
}

const INSURERS = ['Suraksha Health Insurance', 'Bharat Shield General', 'Arogya Plus Insurance', 'Sanjivani Health Cover'];
const TPAS = ['MediLink TPA', 'CarePoint TPA', 'HealthBridge TPA'];

/** Registration dialog. Calls onDone with the new UHID. */
export function RegisterPatientDialog({isOpen, onOpenChange, onDone}: {isOpen: boolean; onOpenChange: (o: boolean) => void; onDone?: (id: string) => void}) {
  const {update, S} = useStore();
  const blank = {name: '', age: null as number | null, sex: 'F', phone: '+91 55500 ', area: '', payer: 'Cash' as Payer, ins: INSURERS[0], tpa: TPAS[0], policy: '', pmjay: '', abha: '', abhaAddr: ''};
  const [f, setF] = useState(blank);
  const [verified, setVerified] = useState(false);
  const set = (k: keyof typeof blank) => (v: string | number | null) => setF(x => ({...x, [k]: v}));
  const abhaDigits = f.abha.replace(/\D/g, '');
  const canSave = f.name.trim().length > 1 && f.age !== null && f.phone.replace(/\D/g, '').length >= 10;
  // Family members often share a number, so this warns rather than blocks.
  const digits = f.phone.replace(/\D/g, '').slice(-10);
  const samePhone = digits.length === 10 ? S.patients.filter(p => p.phone.replace(/\D/g, '').slice(-10) === digits) : [];

  const verify = () => {
    // Simulated ABDM sandbox lookup: any 14-digit number verifies.
    const [first, ...rest] = f.name.trim().toLowerCase().split(/\s+/);
    setF(x => ({...x, abha: abhaDigits.replace(/(\d{2})(\d{4})(\d{4})(\d{4})/, '$1-$2-$3-$4'), abhaAddr: `${first || 'patient'}.${rest.join('') || 'abha'}@sbx`}));
    setVerified(true);
  };

  const save = () => {
    const id = 'UH' + S.seq.uh;
    update(`Registered ${f.name.trim()} as ${id}`, d => {
      const p: Patient = {
        id: nextId(d, 'uh', 'UH'), name: f.name.trim(), sex: f.sex as 'M' | 'F', age: f.age || 0, phone: f.phone.trim(),
        area: f.area.trim() || '—', payer: f.payer, reg: today(),
      };
      if (f.payer === 'Insurance') Object.assign(p, {ins: f.ins, tpa: f.tpa, policy: f.policy || 'POL' + Math.floor(100000 + Math.random() * 899999)});
      if (f.payer === 'PM-JAY') p.pmjay = f.pmjay || 'PMJ' + Math.floor(1e7 + Math.random() * 8.9e7);
      if (verified) Object.assign(p, {abha: f.abha, abhaAddr: f.abhaAddr});
      d.patients.unshift(p);
    });
    setF(blank);
    setVerified(false);
    onOpenChange(false);
    onDone?.(id);
  };

  return (
    <Dialog isOpen={isOpen} onOpenChange={onOpenChange} width={560} purpose="form">
      <VStack gap={4}>
        <DialogHeader title="Register patient" subtitle="Creates a UHID. Link ABHA now or later." onOpenChange={onOpenChange} />
        <FormLayout>
          <TextInput label="Full name" value={f.name} onChange={set('name')} hasAutoFocus />
          <HStack gap={3} wrap="wrap">
            <StackItem size="fill">
              <NumberInput label="Age (years)" value={f.age} onChange={set('age')} min={0} max={120} isIntegerOnly />
            </StackItem>
            <VStack gap={1}>
              <SegmentedControl label="Sex" value={f.sex} onChange={set('sex')}>
                <SegmentedControlItem value="F" label="Female" />
                <SegmentedControlItem value="M" label="Male" />
              </SegmentedControl>
            </VStack>
          </HStack>
          <HStack gap={3} wrap="wrap">
            <StackItem size="fill">
              <TextInput
                label="Mobile"
                type="tel"
                value={f.phone}
                onChange={set('phone')}
                status={
                  samePhone.length
                    ? {type: 'warning', message: `Already registered to ${samePhone.slice(0, 2).map(p => `${p.name} (${p.id})`).join(', ')}${samePhone.length > 2 ? ` and ${samePhone.length - 2} more` : ''}. Check it is not the same person.`}
                    : undefined
                }
              />
            </StackItem>
            <StackItem size="fill">
              <TextInput label="Area" value={f.area} onChange={set('area')} isOptional />
            </StackItem>
          </HStack>
          <Selector label="Payer" value={f.payer} onChange={v => v && set('payer')(v)} options={['Cash', 'PM-JAY', 'Insurance']} />
          {f.payer === 'Insurance' ? (
            <HStack gap={3} wrap="wrap">
              <StackItem size="fill">
                <Selector label="Insurer" value={f.ins} onChange={v => v && set('ins')(v)} options={INSURERS} />
              </StackItem>
              <StackItem size="fill">
                <Selector label="TPA" value={f.tpa} onChange={v => v && set('tpa')(v)} options={TPAS} />
              </StackItem>
              <StackItem size="fill">
                <TextInput label="Policy number" value={f.policy} onChange={set('policy')} isOptional />
              </StackItem>
            </HStack>
          ) : null}
          {f.payer === 'PM-JAY' ? <TextInput label="PM-JAY beneficiary ID" value={f.pmjay} onChange={set('pmjay')} isOptional /> : null}
          <HStack gap={2} vAlign="end">
            <StackItem size="fill">
              <TextInput
                label="ABHA number"
                description="14 digits. Verification here is simulated."
                value={f.abha}
                onChange={v => {
                  set('abha')(v);
                  setVerified(false);
                }}
                isOptional
                status={verified ? {type: 'success', message: `Verified · ${f.abhaAddr}`} : undefined}
              />
            </StackItem>
            <Button label="Verify" onClick={verify} isDisabled={abhaDigits.length !== 14 || verified} />
          </HStack>
        </FormLayout>
        {f.payer === 'PM-JAY' && !verified ? (
          <Banner status="info" title="PM-JAY patients need a verified ABHA for DHIS-eligible records." collapsible={false} />
        ) : null}
        <HStack gap={2} hAlign="end">
          <Button label="Cancel" variant="ghost" onClick={() => onOpenChange(false)} />
          <Button label="Register" variant="primary" onClick={save} isDisabled={!canSave} />
        </HStack>
      </VStack>
    </Dialog>
  );
}
