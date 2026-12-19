// Front-desk walk-in: pick or register the patient, choose the doctor, collect the consultation fee, issue a token.
import {useEffect, useState} from 'react';
import {Dialog, DialogHeader} from '@astryxdesign/core/Dialog';
import {FormLayout} from '@astryxdesign/core/FormLayout';
import {Selector} from '@astryxdesign/core/Selector';
import {TextInput} from '@astryxdesign/core/TextInput';
import {SegmentedControl, SegmentedControlItem} from '@astryxdesign/core/SegmentedControl';
import {Button} from '@astryxdesign/core/Button';
import {Banner} from '@astryxdesign/core/Banner';
import {Card} from '@astryxdesign/core/Card';
import {Text} from '@astryxdesign/core/Text';
import {HStack} from '@astryxdesign/core/HStack';
import {VStack} from '@astryxdesign/core/VStack';
import {StackItem} from '@astryxdesign/core/Stack';
import {nextId, useStore} from '../../store';
import {PatientPicker, RegisterPatientDialog} from '../../components/PatientForms';
import type {Appointment, PayMode, Visit} from '../../lib/types';
import {fmt12} from '../../lib/slots.js';
import {addDays, fmtDay, inr, occupiedBeds, patientOf, today} from '../../lib/util';

const FOLLOW_UP_FEE = 300;

/** With `appt`, checks in a booked appointment: patient, doctor and reason come from the booking. */
export function NewVisitDialog({isOpen, onOpenChange, appt}: {isOpen: boolean; onOpenChange: (o: boolean) => void; appt?: Appointment}) {
  const {S, update} = useStore();
  const [pid, setPid] = useState<string | null>(null);
  const [doc, setDoc] = useState<string>(S.doctors[0]?.id ?? '');
  const [type, setType] = useState<Visit['type']>('New');
  const [complaint, setComplaint] = useState('');
  const [mode, setMode] = useState<PayMode>('UPI');
  const [isRegOpen, setIsRegOpen] = useState(false);

  const day = today();
  const doctor = S.doctors.find(d => d.id === doc);
  const fee = type === 'Follow-up' ? FOLLOW_UP_FEE : doctor?.fee ?? 0;
  const p = pid ? patientOf(S, pid) : null;
  const lastVisit = pid ? S.visits.filter(v => v.pid === pid && v.day < day).sort((a, b) => b.t - a.t)[0] : undefined;
  const openToday = pid ? S.visits.find(v => v.pid === pid && v.day === day && v.status !== 'Completed') : undefined;
  const bed = pid ? [...occupiedBeds(S)].find(([, a]) => a.pid === pid)?.[0] : undefined;
  const nextToken = Math.max(0, ...S.visits.filter(v => v.day === day).map(v => v.token)) + 1;
  const canSave = !!p && !!doctor && complaint.trim().length > 1;

  /** Follow-up when the doctor set a follow-up date that has not passed, or the patient saw the same doctor in the past 7 days. */
  const followUpFor = (id: string, docId: string, reason = '') => {
    const seen = S.visits.filter(v => v.pid === id && v.doc === docId && v.day < day).sort((a, b) => b.t - a.t)[0];
    if (seen && ((seen.followUp && seen.followUp >= day) || seen.day >= addDays(day, -7))) return true;
    return /follow/i.test(reason);
  };

  const pickPatient = (id: string) => {
    setPid(id);
    // A returning patient usually comes back to the same doctor.
    const last = S.visits.filter(v => v.pid === id && v.day < day).sort((a, b) => b.t - a.t)[0];
    const d = last?.doc ?? doc;
    if (last) setDoc(d);
    setType(followUpFor(id, d) ? 'Follow-up' : 'New');
  };
  const pickDoctor = (d: string) => {
    setDoc(d);
    if (pid) setType(followUpFor(pid, d, complaint) ? 'Follow-up' : 'New');
  };

  useEffect(() => {
    if (!isOpen || !appt) return;
    setPid(appt.pid);
    setDoc(appt.doc);
    setComplaint(appt.complaint);
    setType(followUpFor(appt.pid, appt.doc, appt.complaint) ? 'Follow-up' : 'New');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, appt?.id]);

  const reset = () => {
    setPid(null);
    setType('New');
    setComplaint('');
    setMode('UPI');
  };

  const save = () => {
    if (!p || !doctor) return;
    const what = appt ? `Appointment ${appt.id} checked in: token` : 'Token';
    update(`${what} #${nextToken} issued to ${p.name} for ${doctor.name} · ${inr(fee)} received by ${mode}`, d => {
      const t = Date.now();
      const token = Math.max(0, ...d.visits.filter(v => v.day === day).map(v => v.token)) + 1;
      const billId = nextId(d, 'bn', 'B');
      d.bills.unshift({
        id: billId, day, t, kind: 'OPD', pid: p.id, disc: 0, cover: 0,
        items: [{d: `Consultation, ${doctor.name}`, q: 1, r: fee, g: 0, doc: doctor.id}],
        pays: [{a: fee, m: mode, t, day}],
      });
      const visitId = nextId(d, 'vid', 'V');
      d.visits.push({
        id: visitId, day, t, token, pid: p.id, doc: doctor.id, type, status: 'Waiting',
        complaint: complaint.trim(), bill: billId,
      });
      const a = appt ? d.appts.find(x => x.id === appt.id) : undefined;
      if (a) Object.assign(a, {status: 'Checked in', visit: visitId});
    });
    reset();
    onOpenChange(false);
  };

  return (
    <>
      <Dialog isOpen={isOpen} onOpenChange={onOpenChange} width={600} purpose="form">
        <VStack gap={4}>
          <DialogHeader
            title={appt ? `Check in appointment ${appt.id}` : 'New OPD visit'}
            subtitle={appt ? `Booked for ${fmt12(appt.slot)} · issues token #${nextToken} and a paid consultation bill` : `Issues token #${nextToken} and a paid consultation bill`} onOpenChange={onOpenChange} />
          <FormLayout>
            <HStack gap={2} vAlign="end">
              <StackItem size="fill">
                <PatientPicker value={pid} onChange={pickPatient} />
              </StackItem>
              <Button label="New patient" onClick={() => setIsRegOpen(true)} />
            </HStack>
            {p ? (
              <Text type="supporting" color="secondary">
                {`${p.id} · ${p.age} y · ${p.sex} · ${p.payer === 'Insurance' ? p.ins : p.payer}`}
                {lastVisit ? ` · Last seen ${fmtDay(lastVisit.day)}${lastVisit.dx ? ` for ${lastVisit.dx}` : ''}` : ' · First visit'}
              </Text>
            ) : null}
            {openToday ? (
              <Banner status="warning" title={`Already in today's queue as token #${openToday.token} (${openToday.status.toLowerCase()})`} collapsible={false} />
            ) : null}
            {bed ? <Banner status="info" title={`Currently admitted in bed ${bed}`} description="Use an IPD doctor visit instead of an OPD token if this is a ward review." collapsible={false} /> : null}
            <Selector
              label="Doctor"
              value={doc}
              onChange={v => v && pickDoctor(v)}
              options={S.doctors.map(d => {
                const q = S.visits.filter(v => v.day === day && v.doc === d.id && v.status === 'Waiting').length;
                return {value: d.id, label: d.name, description: `${d.dept} · ${d.room} · ${inr(d.fee)} · ${q} waiting`};
              })}
            />
            <HStack gap={4} wrap="wrap">
              <VStack gap={1}>
                <SegmentedControl label="Visit type" value={type} onChange={v => setType(v as Visit['type'])}>
                  <SegmentedControlItem value="New" label="New" />
                  <SegmentedControlItem value="Follow-up" label="Follow-up" />
                </SegmentedControl>
              </VStack>
              <VStack gap={1}>
                <SegmentedControl label="Payment mode" value={mode} onChange={v => setMode(v as PayMode)}>
                  <SegmentedControlItem value="Cash" label="Cash" />
                  <SegmentedControlItem value="UPI" label="UPI" />
                  <SegmentedControlItem value="Card" label="Card" />
                </SegmentedControl>
              </VStack>
            </HStack>
            <TextInput label="Chief complaint" placeholder="e.g. Fever for 3 days" value={complaint} onChange={setComplaint} />
          </FormLayout>
          <Card variant="muted" padding={3}>
            <HStack gap={2} vAlign="center" wrap="wrap">
              <StackItem size="fill">
                <VStack gap={0.5}>
                  <Text weight="medium">{type === 'Follow-up' ? 'Follow-up consultation' : `Consultation, ${doctor?.name ?? '—'}`}</Text>
                  <Text type="supporting" color="secondary">
                    {mode === 'UPI' ? 'Collected by UPI QR at the desk (simulated)' : `Collected by ${mode.toLowerCase()}`} · GST exempt
                  </Text>
                </VStack>
              </StackItem>
              <Text type="large" weight="semibold" hasTabularNumbers>
                {inr(fee)}
              </Text>
            </HStack>
          </Card>
          <HStack gap={2} hAlign="end">
            <Button label="Cancel" variant="ghost" onClick={() => onOpenChange(false)} />
            <Button label={`Collect ${inr(fee)} and issue token`} variant="primary" onClick={save} isDisabled={!canSave} />
          </HStack>
        </VStack>
      </Dialog>
      <RegisterPatientDialog isOpen={isRegOpen} onOpenChange={setIsRegOpen} onDone={id => pickPatient(id)} />
    </>
  );
}
