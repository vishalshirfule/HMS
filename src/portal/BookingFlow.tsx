// OPD booking in three steps, the way patients know it from booking apps:
// 1 choose a doctor · 2 choose a day and a free time · 3 verify the mobile, say who it is for, confirm.
// No account is needed up front: a first-time patient is registered as part of step 3.
import {useCallback, useEffect, useMemo, useState} from 'react';
import {Card} from '@astryxdesign/core/Card';
import {SelectableCard} from '@astryxdesign/core/SelectableCard';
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
import {Spinner} from '@astryxdesign/core/Spinner';
import {Center} from '@astryxdesign/core/Center';
import {Divider} from '@astryxdesign/core/Divider';
import {Icon} from '@astryxdesign/core/Icon';
import {EmptyState} from '@astryxdesign/core/EmptyState';
import {Stepper, Step} from '@astryxdesign/core/Stepper';
import {CheckCircleIcon, UserPlusIcon} from '@heroicons/react/24/outline';
import {ApiError} from '../lib/api';
import type {Appointment} from '../lib/types';
import {inr} from '../lib/util';
import {fmt12} from '../lib/slots.js';
import {portal, type AvailDay, type PortalMe, type Profile, type PublicDoctor, type Slot} from './api';
import {errorText} from './common';
import {DoctorCard, DoctorLine} from './Doctors';
import {OtpSignIn} from './OtpSignIn';
import {DateStrip, longDay, TimeSlots} from './SlotPicker';
import {useBottomBar, useScrollToTop} from './Shell';

const REASONS = ['Fever', 'Follow-up visit', 'Pain', 'Routine check-up', 'Reports review'];
const NEW = 'new';

export type Booked = {appt: Appointment; pid: string; patientName: string; isNewPatient: boolean};

export function BookingFlow({
  doctors,
  initialDoc,
  me,
  defaultPid,
  onSignedIn,
  onDone,
  onOpenAccount,
}: {
  doctors: PublicDoctor[];
  initialDoc?: string;
  me: PortalMe | null;
  /** The patient to preselect when signed in. */
  defaultPid?: string;
  onSignedIn: (me: PortalMe) => void;
  /** Called after a booking (and a registration, when the patient was new). */
  onDone: (b: Booked) => void;
  onOpenAccount: (pid: string) => void;
}) {
  const [step, setStep] = useState(initialDoc ? 1 : 0);
  const [docId, setDocId] = useState(initialDoc || '');
  const [days, setDays] = useState<AvailDay[] | null>(null);
  const [date, setDate] = useState('');
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [slot, setSlot] = useState('');
  const [loadError, setLoadError] = useState('');
  const [reload, setReload] = useState(0);

  const [pid, setPid] = useState('');
  const [name, setName] = useState('');
  const [age, setAge] = useState<number | null>(null);
  const [sex, setSex] = useState<'M' | 'F' | ''>('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [booked, setBooked] = useState<Booked | null>(null);

  const doc = doctors.find(d => d.id === docId);
  const toTop = useScrollToTop();
  // Every step starts at the top of the page.
  useEffect(() => {
    toTop();
  }, [step, toTop]);
  const profiles: Profile[] = useMemo(() => me?.profiles ?? [], [me]);

  // Days and their free counts for the chosen doctor; opens on the first day with a free slot.
  useEffect(() => {
    if (!docId) return;
    let isLive = true;
    setDays(null);
    setLoadError('');
    portal
      .availability(docId)
      .then(r => {
        if (!isLive) return;
        setDays(r.days);
        setDate(cur => (cur && r.days.some(d => d.date === cur && d.free) ? cur : r.next?.date || ''));
      })
      .catch(e => isLive && setLoadError(errorText(e)));
    return () => {
      isLive = false;
    };
  }, [docId, reload]);

  useEffect(() => {
    if (!docId || !date) return;
    let isLive = true;
    setSlots(null);
    portal
      .slots(docId, date)
      .then(r => {
        if (!isLive) return;
        setSlots(r.slots);
        setSlot(cur => (r.slots.some(s => s.slot === cur && s.free) ? cur : ''));
      })
      .catch(e => isLive && setLoadError(errorText(e)));
    return () => {
      isLive = false;
    };
  }, [docId, date, reload]);

  // Once signed in, pick the patient: the one being viewed, the only one, or "someone new" when none.
  useEffect(() => {
    if (!me) return;
    setPid(cur => {
      if (cur && (cur === NEW || profiles.some(p => p.id === cur))) return cur;
      if (defaultPid && profiles.some(p => p.id === defaultPid)) return defaultPid;
      if (profiles.length === 1) return profiles[0].id;
      return profiles.length ? '' : NEW;
    });
  }, [me, profiles, defaultPid]);

  const chooseDoctor = (id: string) => {
    setDocId(id);
    setDate('');
    setSlot('');
    setSlots(null);
    setError('');
    setStep(1);
  };

  const isNew = pid === NEW;
  const newOk = name.trim().length >= 2 && age !== null && age >= 0 && age <= 120 && (sex === 'M' || sex === 'F');
  const canConfirm = !!me && !!doc && !!date && !!slot && !!pid && (!isNew || newOk) && reason.trim().length >= 2 && !isBusy;
  const confirmHint = !me
    ? 'Verify your mobile number to continue'
    : !pid
      ? 'Choose who the appointment is for'
      : isNew && !newOk
        ? "Fill in the patient's name, age and sex"
        : reason.trim().length < 2
          ? 'Add the reason for the visit'
          : '';

  const confirm = useCallback(async () => {
    if (!canConfirm || !doc) return;
    setIsBusy(true);
    setError('');
    try {
      let patientId = pid;
      let patientName = profiles.find(p => p.id === pid)?.name || '';
      if (isNew) {
        const r = await portal.register({name: name.trim(), age: age as number, sex: sex as 'M' | 'F', area: ''});
        patientId = r.patient.id;
        patientName = r.patient.name;
        // Keep the new patient selected if the booking below fails and is retried.
        setPid(patientId);
        if (me) onSignedIn({...me, profiles: r.profiles});
      }
      const r = await portal.book({pid: patientId, doc: doc.id, date, slot, complaint: reason.trim()});
      const b = {appt: r.appt, pid: patientId, patientName, isNewPatient: isNew};
      setBooked(b);
      setStep(3);
      onDone(b);
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        setError('Sorry, someone just booked that time. Please choose another.');
        setSlot('');
        setStep(1);
        setReload(n => n + 1);
      } else {
        setError(errorText(e));
      }
    } finally {
      setIsBusy(false);
    }
  }, [canConfirm, doc, pid, profiles, isNew, name, age, sex, me, onSignedIn, date, slot, reason, onDone]);

  // The bottom bar: what is chosen so far, and the next action.
  const summary = doc && date && slot ? `${longDay(date)} · ${fmt12(slot)}` : '';
  useBottomBar(
    step === 1 ? (
      <HStack gap={3} vAlign="center">
        <StackItem size="fill">
          <VStack gap={0}>
            <Text weight="semibold">{summary || 'Choose a time'}</Text>
            <Text type="supporting" color="secondary" maxLines={1}>
              {doc ? `${doc.name} · ${inr(doc.fee)} at the hospital` : ''}
            </Text>
          </VStack>
        </StackItem>
        <Button label="Continue" variant="primary" size="lg" onClick={() => setStep(2)} isDisabled={!slot} />
      </HStack>
    ) : step === 2 ? (
      <HStack gap={3} vAlign="center">
        <StackItem size="fill">
          <VStack gap={0}>
            <Text weight="semibold">{summary}</Text>
            <Text type="supporting" color={confirmHint ? 'secondary' : 'accent'} maxLines={2}>
              {confirmHint || 'Ready to confirm'}
            </Text>
          </VStack>
        </StackItem>
        <Button label={isBusy ? 'Booking…' : 'Confirm booking'} variant="primary" size="lg" onClick={confirm} isDisabled={!canConfirm} />
      </HStack>
    ) : null,
    [step, summary, doc?.id, slot, canConfirm, confirmHint, isBusy, confirm],
  );

  if (step === 3 && booked && doc) return <BookedCard b={booked} doc={doc} onOpenAccount={() => onOpenAccount(booked.pid)} />;

  return (
    <VStack gap={5}>
      <VStack gap={1}>
        <Heading level={1}>Book an OPD appointment</Heading>
        <Text color="secondary">Choose a doctor and a free time. You confirm with a one-time code on your mobile; no account is needed.</Text>
      </VStack>

      <Stepper activeStep={step} label="Booking steps" density="compact" onStepClick={i => i < step && setStep(i)} horizontalOptions={{minimumStepWidth: 90, collapsedVariant: 'withLabel'}}>
        <Step step={0} label="Doctor" />
        <Step step={1} label="Time" isDisabled={!doc} />
        <Step step={2} label="Details" isDisabled={!slot} />
      </Stepper>

      {error ? <Banner status="error" title={error} collapsible={false} /> : null}

      {step === 0 ? (
        doctors.length ? (
          <Grid columns={{minWidth: 290}} gap={4}>
            {doctors.map(d => (
              <DoctorCard key={d.id} d={d} onBook={() => chooseDoctor(d.id)} />
            ))}
          </Grid>
        ) : (
          <EmptyState title="No doctors are taking online bookings" description="Please call the reception desk to book." isCompact />
        )
      ) : null}

      {step === 1 && doc ? (
        <VStack gap={5}>
          <Card padding={4}>
            <HStack gap={3} vAlign="center" wrap="wrap">
              <StackItem size="fill">
                <DoctorLine d={doc} size="md" />
              </StackItem>
              <Button label="Change" variant="secondary" size="sm" onClick={() => setStep(0)} />
            </HStack>
          </Card>

          {loadError ? (
            <Banner status="error" title={loadError} collapsible={false} endContent={<Button label="Try again" size="sm" onClick={() => setReload(n => n + 1)} />} />
          ) : !days ? (
            <Center padding={6}>
              <Spinner label="Checking free times…" />
            </Center>
          ) : !days.some(d => d.free) ? (
            <EmptyState title="No free times in the next 2 weeks" description="Please choose another doctor or call the reception desk." isCompact />
          ) : (
            <VStack gap={5}>
              <VStack gap={2}>
                <Heading level={3}>Choose a day</Heading>
                <DateStrip days={days} value={date} onChange={d => {
                  setDate(d);
                  setError('');
                }} />
              </VStack>
              <VStack gap={3}>
                <Heading level={3}>{date ? `Free times on ${longDay(date)}` : 'Choose a time'}</Heading>
                {!slots ? (
                  <Center padding={4}>
                    <Spinner label="Loading times…" />
                  </Center>
                ) : (
                  <TimeSlots slots={slots} value={slot} onChange={s => {
                    setSlot(s);
                    setError('');
                  }} />
                )}
              </VStack>
            </VStack>
          )}
        </VStack>
      ) : null}

      {step === 2 && doc ? (
        <VStack gap={5}>
          <Card padding={4} variant="muted">
            <VStack gap={3}>
              <HStack gap={3} vAlign="center">
                <StackItem size="fill">
                  <DoctorLine d={doc} size="md" />
                </StackItem>
                <Button label="Change" variant="secondary" size="sm" onClick={() => setStep(1)} />
              </HStack>
              <VStack gap={0.5}>
                <Text weight="semibold">{`${longDay(date)} · ${fmt12(slot)}`}</Text>
                <Text type="supporting" color="secondary">{`${doc.room} · ${inr(doc.fee)} consultation, paid at the hospital`}</Text>
              </VStack>
            </VStack>
          </Card>

          <VStack gap={3}>
            <Heading level={3}>1. Your mobile number</Heading>
            {me ? (
              <HStack gap={2} vAlign="center">
                <Icon icon={CheckCircleIcon} size="sm" color="green" />
                <Text>{`Verified: ${me.phone}`}</Text>
              </HStack>
            ) : (
              <Card padding={4}>
                <OtpSignIn onSignedIn={onSignedIn} sendLabel="Send OTP to verify" />
              </Card>
            )}
          </VStack>

          {me ? (
            <VStack gap={3}>
              <Heading level={3}>2. Who is the appointment for?</Heading>
              {!profiles.length ? (
                <Text color="secondary">{`No patient is registered on ${me.phone} yet. Enter the patient's details below; a hospital ID (UHID) is created with this booking.`}</Text>
              ) : null}
              <Grid columns={{minWidth: 240}} gap={2}>
                {profiles.map(p => (
                  <SelectableCard key={p.id} label={`${p.name}, ${p.id}`} isSelected={pid === p.id} onChange={() => setPid(p.id)} padding={3}>
                    <VStack gap={0}>
                      <Text weight="semibold">{p.name}</Text>
                      <Text type="supporting" color="secondary">{`${p.age} y · ${p.sex === 'F' ? 'Female' : 'Male'} · UHID ${p.id}`}</Text>
                    </VStack>
                  </SelectableCard>
                ))}
                <SelectableCard label="Someone new: register a patient" isSelected={isNew} onChange={() => setPid(NEW)} padding={3}>
                  <HStack gap={2} vAlign="center">
                    <Icon icon={UserPlusIcon} size="sm" color="secondary" />
                    <VStack gap={0}>
                      <Text weight="semibold">{profiles.length ? 'Someone new' : 'New patient'}</Text>
                      <Text type="supporting" color="secondary">
                        First visit to this hospital
                      </Text>
                    </VStack>
                  </HStack>
                </SelectableCard>
              </Grid>
              {isNew ? (
                <Card padding={4}>
                  <FormLayout>
                    <TextInput label="Patient's full name" value={name} onChange={setName} placeholder="As on Aadhaar or another ID" autoComplete="name" autoCapitalize="words" />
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
                  </FormLayout>
                </Card>
              ) : null}
            </VStack>
          ) : null}

          {me ? (
            <VStack gap={3}>
              <Heading level={3}>3. Reason for the visit</Heading>
              <TextInput
                label="Reason for the visit"
                isLabelHidden
                value={reason}
                onChange={setReason}
                placeholder="e.g. Fever for 3 days"
                size="lg"
                onEnter={confirm}
              />
              <HStack gap={2} wrap="wrap">
                {REASONS.map(r => (
                  <Button key={r} label={r} size="sm" variant={reason === r ? 'primary' : 'secondary'} onClick={() => setReason(r)} />
                ))}
              </HStack>
            </VStack>
          ) : null}

          <Divider />
          <Text type="supporting" color="secondary">
            Please arrive 15 minutes early and pay the consultation fee at reception. You can cancel from "My account" if your plans change.
          </Text>
        </VStack>
      ) : null}
    </VStack>
  );
}

function BookedCard({b, doc, onOpenAccount}: {b: Booked; doc: PublicDoctor; onOpenAccount: () => void}) {
  return (
    <Center axis="horizontal">
      <VStack gap={5} width="100%" maxWidth={560}>
        <VStack gap={2} hAlign="center">
          <Icon icon={CheckCircleIcon} size="lg" color="green" />
          <Heading level={1}>Appointment booked</Heading>
          <Text color="secondary" justify="center">
            Show the booking ID at the reception desk. We have also saved it in your account.
          </Text>
        </VStack>
        <Card padding={5}>
          <VStack gap={4}>
            <VStack gap={0} hAlign="center">
              <Text type="label" color="secondary">
                Booking ID
              </Text>
              <Heading level={2}>{b.appt.id}</Heading>
            </VStack>
            <Divider />
            <DoctorLine d={doc} size="md" />
            <VStack gap={0.5}>
              <Text weight="semibold">{`${longDay(b.appt.date)} · ${fmt12(b.appt.slot)}`}</Text>
              <Text type="supporting" color="secondary">{`${doc.room} · ${inr(doc.fee)} consultation, paid at the hospital`}</Text>
            </VStack>
            <Divider />
            <VStack gap={0.5}>
              <Text weight="semibold">{b.patientName}</Text>
              <Text type="supporting" color="secondary">{`Hospital ID (UHID) ${b.pid}`}</Text>
            </VStack>
            {b.isNewPatient ? (
              <Banner status="info" title={`New hospital ID: ${b.pid}`} description="Bring a photo ID to your first visit; reception will confirm your details." collapsible={false} />
            ) : null}
          </VStack>
        </Card>
        <Text type="supporting" color="secondary" justify="center">
          Please arrive 15 minutes early.
        </Text>
        <Button label="Go to my account" variant="primary" size="lg" width="100%" onClick={onOpenAccount} />
      </VStack>
    </Center>
  );
}
