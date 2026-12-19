// OPD appointments: bookings from the patient portal and the front desk, by day. Check in turns a booking into a token.
import {useMemo, useState} from 'react';
import {Table} from '@astryxdesign/core/Table';
import {Toolbar} from '@astryxdesign/core/Toolbar';
import {Selector} from '@astryxdesign/core/Selector';
import {Button} from '@astryxdesign/core/Button';
import {Token} from '@astryxdesign/core/Token';
import {Text} from '@astryxdesign/core/Text';
import {VStack} from '@astryxdesign/core/VStack';
import {EmptyState} from '@astryxdesign/core/EmptyState';
import {AlertDialog} from '@astryxdesign/core/AlertDialog';
import {PatientLink} from '../../components/PatientLink';
import {useStore} from '../../store';
import type {Appointment} from '../../lib/types';
import {addDays, doctorOf, fmtDay, patientOf, today} from '../../lib/util';
import {fmt12, hoursOf, hoursText} from '../../lib/slots.js';
import {drSurname} from './common';

const STATUS_COLOR: Record<Appointment['status'], 'blue' | 'green' | 'gray'> = {Booked: 'blue', 'Checked in': 'green', Cancelled: 'gray'};

export function Appointments({onCheckIn}: {onCheckIn: (a: Appointment) => void}) {
  const {S, update} = useStore();
  const t0 = today();
  const [day, setDay] = useState(t0);
  const [doc, setDoc] = useState('all');
  const [toCancel, setToCancel] = useState<Appointment | null>(null);

  const days = useMemo(() => Array.from({length: 15}, (_, i) => addDays(t0, i - 1)), [t0]);
  const rows = useMemo(
    () => S.appts.filter(a => a.date === day && (doc === 'all' || a.doc === doc)).sort((a, b) => a.slot.localeCompare(b.slot) || a.doc.localeCompare(b.doc)),
    [S.appts, day, doc],
  );
  const booked = (d: string) => S.appts.filter(a => a.date === d && a.status === 'Booked').length;

  const cancel = (a: Appointment) => {
    const p = patientOf(S, a.pid);
    update(`Appointment ${a.id} cancelled at the front desk (${p.name})`, d => {
      const x = d.appts.find(y => y.id === a.id);
      if (x) x.status = 'Cancelled';
    });
  };

  return (
    <VStack gap={4}>
      <Toolbar
        label="Appointment filters"
        startContent={
          <Selector
            label="Day"
            isLabelHidden
            width={220}
            value={day}
            onChange={v => v && setDay(v)}
            options={days.map(d => ({
              value: d,
              label: `${d === t0 ? 'Today' : d === addDays(t0, 1) ? 'Tomorrow' : d < t0 ? 'Yesterday' : fmtDay(d)} (${booked(d)} booked)`,
            }))}
          />
        }
        endContent={
          <Selector
            label="Doctor"
            isLabelHidden
            width={300}
            value={doc}
            onChange={v => v && setDoc(v)}
            options={[
              {value: 'all', label: 'All doctors'},
              ...S.doctors.map(d => ({value: d.id, label: d.name, description: `${d.dept} · OPD ${hoursText(hoursOf(d, S.doctors))}`})),
            ]}
          />
        }
      />
      <Table
        idKey="id"
        data={rows}
        hasHover
        emptyState={<EmptyState title="No appointments" description="Bookings made by patients on the portal appear here." isCompact />}
        columns={[
          {key: 'slot', header: 'Time', renderCell: a => <Text weight="semibold" hasTabularNumbers>{fmt12(a.slot)}</Text>},
          {
            key: 'pid',
            header: 'Patient',
            renderCell: a => {
              const p = patientOf(S, a.pid);
              return (
                <VStack gap={0} hAlign="start">
                  <PatientLink id={p.id} name={p.name} />
                  <Text type="supporting" color="secondary">{`${p.age} y · ${p.sex} · ${p.id}`}</Text>
                  <Text type="supporting" color="secondary" hasTabularNumbers>{p.phone}</Text>
                </VStack>
              );
            },
          },
          {key: 'doc', header: 'Doctor', renderCell: a => drSurname(doctorOf(S, a.doc)?.name)},
          {key: 'complaint', header: 'Reason'},
          {key: 'src', header: 'Booked', renderCell: a => <Text type="supporting" color="secondary">{`${a.src === 'Portal' ? 'Online' : 'Front desk'} · ${a.id}`}</Text>},
          {key: 'status', header: 'Status', renderCell: a => <Token label={a.status} size="sm" color={STATUS_COLOR[a.status]} />},
          {
            key: 'act',
            header: 'Action',
            align: 'end',
            renderCell: a =>
              a.status === 'Booked' && a.date === t0 ? (
                <Button label="Check in" size="sm" variant="primary" onClick={() => onCheckIn(a)} />
              ) : a.status === 'Booked' && a.date > t0 ? (
                <Button label="Cancel" size="sm" variant="ghost" onClick={() => setToCancel(a)} />
              ) : a.visit ? (
                <Text type="supporting" color="secondary">{`Token #${S.visits.find(v => v.id === a.visit)?.token ?? '—'}`}</Text>
              ) : null,
          },
        ]}
      />
      <AlertDialog
        isOpen={!!toCancel}
        onOpenChange={o => !o && setToCancel(null)}
        title={toCancel ? `Cancel appointment ${toCancel.id}?` : 'Cancel appointment?'}
        description={
          toCancel
            ? `${patientOf(S, toCancel.pid).name}, ${fmtDay(toCancel.date)} at ${fmt12(toCancel.slot)} with ${doctorOf(S, toCancel.doc)?.name ?? 'the doctor'}. The slot opens up for others.`
            : ''
        }
        actionLabel="Cancel appointment"
        cancelLabel="Keep it"
        onAction={() => {
          if (toCancel) cancel(toCancel);
          setToCancel(null);
        }}
      />
    </VStack>
  );
}
