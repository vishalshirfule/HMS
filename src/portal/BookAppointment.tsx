// OPD appointment booking on one screen: doctor → day → time → reason → confirm.
import {useEffect, useState, type ReactNode} from 'react';
import {Card} from '@astryxdesign/core/Card';
import {SelectableCard} from '@astryxdesign/core/SelectableCard';
import {Grid} from '@astryxdesign/core/Grid';
import {VStack} from '@astryxdesign/core/VStack';
import {HStack} from '@astryxdesign/core/HStack';
import {StackItem} from '@astryxdesign/core/Stack';
import {Heading} from '@astryxdesign/core/Heading';
import {Text} from '@astryxdesign/core/Text';
import {TextInput} from '@astryxdesign/core/TextInput';
import {Button} from '@astryxdesign/core/Button';
import {Banner} from '@astryxdesign/core/Banner';
import {EmptyState} from '@astryxdesign/core/EmptyState';
import {Spinner} from '@astryxdesign/core/Spinner';
import {Center} from '@astryxdesign/core/Center';
import {Divider} from '@astryxdesign/core/Divider';
import {MetadataList, MetadataListItem} from '@astryxdesign/core/MetadataList';
import {ApiError} from '../lib/api';
import type {Appointment, Patient} from '../lib/types';
import {addDays, fmtDay, fmtDayYear, inr, parseDay, today} from '../lib/util';
import {BOOKING_DAYS, fmt12, hoursText} from '../lib/slots.js';
import {portal, type PortalDoctor, type Slot} from './api';
import {dayLabel, doctorById, usePortal} from './common';

const ARRIVE_NOTE = 'Please arrive 15 minutes early and pay the consultation fee at reception.';

function Step({n, title, children}: {n: number; title: string; children: ReactNode}) {
  return (
    <VStack gap={3}>
      <Heading level={3}>{`${n}. ${title}`}</Heading>
      {children}
    </VStack>
  );
}

function DoctorSummary({d}: {d: PortalDoctor}) {
  return (
    <VStack gap={1}>
      <Text type="large" weight="semibold">
        {d.name}
      </Text>
      <Text color="secondary">{d.dept}</Text>
      <Text type="supporting" color="secondary">{`${inr(d.fee)} consultation, paid at the hospital`}</Text>
      <Text type="supporting" color="secondary">{`${d.room} · ${hoursText(d.hours)}`}</Text>
    </VStack>
  );
}

export function BookAppointment({patient, onBooked, onViewAppointments}: {patient: Patient; onBooked: () => void; onViewAppointments: () => void}) {
  const {me, fail} = usePortal();
  const [docId, setDocId] = useState('');
  const [date, setDate] = useState('');
  const [slot, setSlot] = useState('');
  const [reason, setReason] = useState('');
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [slotsError, setSlotsError] = useState('');
  const [reload, setReload] = useState(0);
  const [error, setError] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [booked, setBooked] = useState<Appointment | null>(null);

  const doc = doctorById(me.doctors, docId);
  const t0 = today();
  const days = doc
    ? Array.from({length: BOOKING_DAYS}, (_, i) => addDays(t0, i)).filter(d => doc.hours.days.includes(parseDay(d).getDay()))
    : [];

  useEffect(() => {
    if (!docId || !date) return;
    let isLive = true;
    setSlots(null);
    setSlotsError('');
    portal
      .slots(docId, date)
      .then(r => isLive && setSlots(r.slots))
      .catch(e => isLive && setSlotsError(fail(e)));
    return () => {
      isLive = false;
    };
  }, [docId, date, reload, fail]);

  const chooseDoctor = (id: string) => {
    setDocId(id);
    setDate('');
    setSlot('');
    setSlots(null);
    setError('');
  };

  const chooseDate = (d: string) => {
    setDate(d);
    setSlot('');
    setError('');
  };

  const canBook = !!doc && !!date && !!slot && reason.trim().length >= 2 && !isBusy;

  const book = async () => {
    if (!canBook || !doc) return;
    setIsBusy(true);
    setError('');
    try {
      const r = await portal.book({pid: patient.id, doc: doc.id, date, slot, complaint: reason.trim()});
      setBooked(r.appt);
      onBooked();
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        setError('That slot was just taken. Please pick another.');
        setSlot('');
        setReload(n => n + 1);
      } else {
        setError(fail(e));
      }
    } finally {
      setIsBusy(false);
    }
  };

  const reset = () => {
    setBooked(null);
    setDocId('');
    setDate('');
    setSlot('');
    setReason('');
    setSlots(null);
    setError('');
  };

  if (booked) {
    const d = doctorById(me.doctors, booked.doc);
    return (
      <VStack gap={4} maxWidth={720}>
        <Banner status="success" title="Your appointment is booked" description={`Booking ID ${booked.id}. Show this at the reception desk.`} collapsible={false} />
        <Card padding={5}>
          <VStack gap={4}>
            <MetadataList columns="multi">
              <MetadataListItem label="Booking ID">{booked.id}</MetadataListItem>
              <MetadataListItem label="Patient">{`${patient.name} · ${patient.id}`}</MetadataListItem>
              <MetadataListItem label="Doctor">{d ? `${d.name}, ${d.dept}` : '—'}</MetadataListItem>
              <MetadataListItem label="Date">{fmtDayYear(booked.date)}</MetadataListItem>
              <MetadataListItem label="Time">{fmt12(booked.slot)}</MetadataListItem>
              <MetadataListItem label="Room">{d?.room || '—'}</MetadataListItem>
              <MetadataListItem label="Consultation fee">{d ? `${inr(d.fee)}, paid at the hospital` : '—'}</MetadataListItem>
            </MetadataList>
            <Text color="secondary">{ARRIVE_NOTE}</Text>
          </VStack>
        </Card>
        <HStack gap={2} wrap="wrap">
          <Button label="View my appointments" variant="primary" size="lg" onClick={onViewAppointments} />
          <Button label="Book another" size="lg" onClick={reset} />
        </HStack>
      </VStack>
    );
  }

  const freeSlots = slots?.filter(s => s.free) ?? [];

  return (
    <VStack gap={6}>
      <VStack gap={1}>
        <Heading level={2}>Book an OPD appointment</Heading>
        <Text color="secondary">{`For ${patient.name} (${patient.id}). Bookings are open for the next ${BOOKING_DAYS} days.`}</Text>
      </VStack>

      <Step n={1} title="Choose a doctor">
        {doc ? (
          <Card padding={4}>
            <HStack gap={3} vAlign="start" wrap="wrap">
              <StackItem size="fill">
                <DoctorSummary d={doc} />
              </StackItem>
              <Button label="Change doctor" variant="ghost" onClick={() => chooseDoctor('')} />
            </HStack>
          </Card>
        ) : me.doctors.length ? (
          <Grid columns={{minWidth: 260}} gap={3}>
            {me.doctors.map(d => (
              <SelectableCard key={d.id} label={`${d.name}, ${d.dept}`} isSelected={false} onChange={() => chooseDoctor(d.id)} padding={4}>
                <DoctorSummary d={d} />
              </SelectableCard>
            ))}
          </Grid>
        ) : (
          <EmptyState title="No doctors are taking online bookings" description="Please call the reception desk to book." isCompact />
        )}
      </Step>

      {doc ? (
        <Step n={2} title="Choose a day">
          {days.length ? (
            <Grid columns={{minWidth: 112}} gap={2}>
              {days.map(d => (
                <Button
                  key={d}
                  label={d === t0 ? `Today, ${fmtDay(d)}` : dayLabel(d)}
                  variant={d === date ? 'primary' : 'secondary'}
                  size="lg"
                  width="100%"
                  onClick={() => chooseDate(d)}
                />
              ))}
            </Grid>
          ) : (
            <EmptyState title="No OPD days in the next two weeks" description="Please choose another doctor or call the reception desk." isCompact />
          )}
        </Step>
      ) : null}

      {doc && date ? (
        <Step n={3} title="Choose a time">
          {slotsError ? (
            <Banner status="error" title={slotsError} collapsible={false} endContent={<Button label="Try again" size="sm" onClick={() => setReload(n => n + 1)} />} />
          ) : !slots ? (
            <Center padding={4}>
              <Spinner label="Loading free times…" />
            </Center>
          ) : !freeSlots.length ? (
            <EmptyState title="No slots left on this day" description="Please choose another day." isCompact />
          ) : (
            <VStack gap={2}>
              <Text type="supporting" color="secondary">{`${freeSlots.length} of ${slots.length} times free on ${fmtDayYear(date)}. Greyed-out times are taken or too soon.`}</Text>
              <Grid columns={{minWidth: 96}} gap={2}>
                {slots.map(s => (
                  <Button
                    key={s.slot}
                    label={fmt12(s.slot)}
                    variant={s.slot === slot ? 'primary' : 'secondary'}
                    size="lg"
                    width="100%"
                    isDisabled={!s.free}
                    onClick={() => {
                      setSlot(s.slot);
                      setError('');
                    }}
                  />
                ))}
              </Grid>
            </VStack>
          )}
        </Step>
      ) : null}

      {doc && date && slot ? (
        <Step n={4} title="Reason for visit">
          <TextInput
            label="What is the problem?"
            isLabelHidden
            value={reason}
            onChange={setReason}
            placeholder="e.g. Fever for 3 days, follow-up for BP"
            size="lg"
            hasAutoFocus
            onEnter={book}
            status={reason && reason.trim().length < 2 ? {type: 'error', message: 'Tell us briefly why you are visiting'} : undefined}
          />
        </Step>
      ) : null}

      {doc && date && slot ? (
        <Card variant="teal" padding={5}>
          <VStack gap={4}>
            <Heading level={3}>Check and confirm</Heading>
            <MetadataList columns="multi">
              <MetadataListItem label="Patient">{patient.name}</MetadataListItem>
              <MetadataListItem label="Doctor">{`${doc.name}, ${doc.dept}`}</MetadataListItem>
              <MetadataListItem label="Date and time">{`${fmtDayYear(date)} · ${fmt12(slot)}`}</MetadataListItem>
              <MetadataListItem label="Room">{doc.room}</MetadataListItem>
              <MetadataListItem label="Fee">{`${inr(doc.fee)}, paid at the hospital`}</MetadataListItem>
            </MetadataList>
            <Divider />
            <Text type="supporting" color="secondary">{ARRIVE_NOTE}</Text>
            {error ? <Banner status="error" title={error} collapsible={false} /> : null}
            <Button label={isBusy ? 'Booking…' : 'Confirm booking'} variant="primary" size="lg" onClick={book} isDisabled={!canBook} />
          </VStack>
        </Card>
      ) : error ? (
        <Banner status="error" title={error} collapsible={false} />
      ) : null}
    </VStack>
  );
}
