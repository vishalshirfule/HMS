// Self-registration (first patient on a mobile, or a family member) and the "who is this for" profile chooser.
import {useState} from 'react';
import {Card} from '@astryxdesign/core/Card';
import {ClickableCard} from '@astryxdesign/core/ClickableCard';
import {Grid} from '@astryxdesign/core/Grid';
import {VStack} from '@astryxdesign/core/VStack';
import {HStack} from '@astryxdesign/core/HStack';
import {StackItem} from '@astryxdesign/core/Stack';
import {Heading} from '@astryxdesign/core/Heading';
import {Text} from '@astryxdesign/core/Text';
import {TextInput} from '@astryxdesign/core/TextInput';
import {NumberInput} from '@astryxdesign/core/NumberInput';
import {SegmentedControl, SegmentedControlItem} from '@astryxdesign/core/SegmentedControl';
import {FormLayout} from '@astryxdesign/core/FormLayout';
import {Button} from '@astryxdesign/core/Button';
import {Banner} from '@astryxdesign/core/Banner';
import {Icon} from '@astryxdesign/core/Icon';
import {UserIcon, UserPlusIcon, ChevronRightIcon} from '@heroicons/react/24/outline';
import type {Patient} from '../lib/types';
import {portal, type Profile} from './api';
import {usePortal} from './common';

export function PortalRegister({isFirst, onDone, onCancel}: {isFirst: boolean; onDone: (p: Patient, profiles: Profile[]) => void; onCancel?: () => void}) {
  const {me, fail} = usePortal();
  const [name, setName] = useState('');
  const [age, setAge] = useState<number | null>(null);
  const [sex, setSex] = useState<'M' | 'F' | ''>('');
  const [area, setArea] = useState('');
  const [abha, setAbha] = useState('');
  const [error, setError] = useState('');
  const [isBusy, setIsBusy] = useState(false);

  const canSave = name.trim().length >= 2 && age !== null && age >= 0 && age <= 120 && (sex === 'M' || sex === 'F') && !isBusy;

  const save = async () => {
    if (!canSave) return;
    setIsBusy(true);
    setError('');
    try {
      const r = await portal.register({name: name.trim(), age, sex, area: area.trim(), ...(abha.trim() ? {abha: abha.trim()} : {})});
      onDone(r.patient, r.profiles);
    } catch (e) {
      setError(fail(e));
      setIsBusy(false);
    }
  };

  return (
    <VStack gap={5} width="100%" maxWidth={640}>
      <VStack gap={1}>
        <Text type="label" color="secondary">
          {isFirst ? 'Welcome' : 'Add family member'}
        </Text>
        <Heading level={1}>{isFirst ? 'Register as a new patient' : 'Register a family member'}</Heading>
        <Text color="secondary">
          {isFirst
            ? `We could not find a patient registered on ${me.phone}. Fill in a few details to get your hospital ID.`
            : `They will be registered on your mobile ${me.phone}, so you can book and see their records here.`}
        </Text>
      </VStack>

      <Banner
        status="info"
        title="This creates a hospital ID (UHID)."
        description="Bring this mobile phone to the first visit. The reception desk will confirm the details and complete the registration."
        collapsible={false}
      />

      {error ? <Banner status="error" title={error} collapsible={false} /> : null}

      <Card padding={5}>
        <FormLayout>
          <TextInput label="Full name" value={name} onChange={setName} placeholder="As on Aadhaar or another ID" autoComplete="name" autoCapitalize="words" hasAutoFocus />
          <HStack gap={4} wrap="wrap" vAlign="end">
            <StackItem size="fill">
              <NumberInput label="Age (years)" value={age} onChange={setAge} min={0} max={120} isIntegerOnly placeholder="e.g. 34" />
            </StackItem>
            <VStack gap={1}>
              <Text type="label">Sex</Text>
              <SegmentedControl label="Sex" value={sex} onChange={v => setSex(v as 'M' | 'F')} size="lg">
                <SegmentedControlItem value="F" label="Female" />
                <SegmentedControlItem value="M" label="Male" />
              </SegmentedControl>
            </VStack>
          </HStack>
          <TextInput label="Area / city" value={area} onChange={setArea} placeholder="e.g. Kothrud, Pune" autoComplete="address-level2" isOptional />
          <TextInput
            label="ABHA number or ABHA address"
            description="14-digit number like 91-1234-5678-9012, or an address like name@abdm. You can add it later."
            value={abha}
            onChange={setAbha}
            isOptional
          />
        </FormLayout>
      </Card>

      <HStack gap={2} hAlign="end" wrap="wrap">
        {onCancel ? <Button label="Cancel" variant="ghost" size="lg" onClick={onCancel} /> : null}
        <Button label={isBusy ? 'Registering…' : 'Register and get UHID'} variant="primary" size="lg" onClick={save} isDisabled={!canSave} />
      </HStack>
    </VStack>
  );
}

export function ChooseProfile({profiles, onChoose, onAdd}: {profiles: Profile[]; onChoose: (pid: string) => void; onAdd: () => void}) {
  return (
    <VStack gap={5} width="100%">
      <VStack gap={1}>
        <Heading level={1}>Who is this visit for?</Heading>
        <Text color="secondary">These patients are registered on your mobile number. You can switch at any time from the top bar.</Text>
      </VStack>
      <Grid columns={{minWidth: 260}} gap={3}>
        {profiles.map(p => (
          <ClickableCard key={p.id} label={`Continue as ${p.name}`} padding={5} onClick={() => onChoose(p.id)}>
            <HStack gap={3} vAlign="center">
              <Icon icon={UserIcon} size="lg" color="teal" />
              <StackItem size="fill">
                <VStack gap={0.5}>
                  <Text type="large" weight="semibold">
                    {p.name}
                  </Text>
                  <Text color="secondary">{`${p.age} y · ${p.sex === 'F' ? 'Female' : 'Male'} · UHID ${p.id}`}</Text>
                </VStack>
              </StackItem>
              <Icon icon={ChevronRightIcon} size="sm" color="secondary" />
            </HStack>
          </ClickableCard>
        ))}
        <ClickableCard label="Register a family member" variant="muted" padding={5} onClick={onAdd}>
          <HStack gap={3} vAlign="center">
            <Icon icon={UserPlusIcon} size="lg" color="secondary" />
            <VStack gap={0.5}>
              <Text type="large" weight="semibold">
                Register a family member
              </Text>
              <Text color="secondary">Get a hospital ID on this mobile</Text>
            </VStack>
          </HStack>
        </ClickableCard>
      </Grid>
    </VStack>
  );
}
