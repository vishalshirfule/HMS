// Patient register: search, filter by payer and ABHA, register new patients, open a profile.
import {useMemo, useState} from 'react';
import {Table, pixel} from '@astryxdesign/core/Table';
import {Toolbar} from '@astryxdesign/core/Toolbar';
import {TextInput} from '@astryxdesign/core/TextInput';
import {SegmentedControl, SegmentedControlItem} from '@astryxdesign/core/SegmentedControl';
import {Button} from '@astryxdesign/core/Button';
import {Token} from '@astryxdesign/core/Token';
import {Text} from '@astryxdesign/core/Text';
import {Link} from '@astryxdesign/core/Link';
import {Grid} from '@astryxdesign/core/Grid';
import {EmptyState} from '@astryxdesign/core/EmptyState';
import {MagnifyingGlassIcon} from '@heroicons/react/24/outline';
import {useStore} from '../store';
import {Page, Stat} from '../components/Page';
import {RegisterPatientDialog} from '../components/PatientForms';
import {fmtDay, occupiedBeds, payerColor, payerLabel, today} from '../lib/util';

export default function Patients() {
  const {S, openPatient} = useStore();
  const [q, setQ] = useState('');
  const [payer, setPayer] = useState('all');
  const [isRegOpen, setIsRegOpen] = useState(false);
  const inBed = useMemo(() => new Map([...occupiedBeds(S)].map(([bed, a]) => [a.pid, bed])), [S]);

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return S.patients.filter(
      p =>
        (payer === 'all' || (payer === 'no-abha' ? !p.abha : p.payer === payer)) &&
        (!s || [p.name, p.id, p.phone, p.abha, p.abhaAddr].some(x => x?.toLowerCase().includes(s))),
    );
  }, [S.patients, q, payer]);

  const withAbha = S.patients.filter(p => p.abha).length;
  const newToday = S.patients.filter(p => p.reg === today()).length;

  return (
    <Page
      title="Patients"
      subtitle="Every registered patient, with payer and ABHA status"
      actions={<Button label="Register patient" variant="primary" onClick={() => setIsRegOpen(true)} />}>
      <Grid columns={{minWidth: 180}} gap={4}>
        <Stat label="Registered" value={S.patients.length} note={`${newToday} new today`} />
        <Stat label="ABHA linked" value={`${Math.round((withAbha / S.patients.length) * 100)}%`} note={`${withAbha} of ${S.patients.length}`} />
        <Stat label="Admitted now" value={inBed.size} />
        <Stat label="PM-JAY beneficiaries" value={S.patients.filter(p => p.payer === 'PM-JAY').length} />
      </Grid>

      <Toolbar
        label="Patient filters"
        startContent={
          <TextInput
            label="Search patients"
            isLabelHidden
            startIcon={MagnifyingGlassIcon}
            placeholder="Name, UHID, phone or ABHA"
            value={q}
            onChange={setQ}
            hasClear
            width={320}
          />
        }
        endContent={
          <SegmentedControl label="Filter by payer" value={payer} onChange={setPayer}>
            <SegmentedControlItem value="all" label="All" />
            <SegmentedControlItem value="Cash" label="Cash" />
            <SegmentedControlItem value="PM-JAY" label="PM-JAY" />
            <SegmentedControlItem value="Insurance" label="Insurance" />
            <SegmentedControlItem value="no-abha" label="No ABHA" />
          </SegmentedControl>
        }
      />

      <Table
        idKey="id"
        data={rows}
        hasHover
        emptyState={<EmptyState title="No patients match" description="Try another name, UHID or phone number." isCompact />}
        columns={[
          {
            key: 'name',
            header: 'Patient',
            width: pixel(200),
            renderCell: p => (
              <Link href={'#patients'} weight="medium" color="primary" onClick={e => {
                e.preventDefault();
                openPatient(p.id);
              }}>
                {p.name}
              </Link>
            ),
          },
          {key: 'id', header: 'UHID'},
          {key: 'age', header: 'Age / sex', renderCell: p => `${p.age} y · ${p.sex}`},
          {key: 'phone', header: 'Mobile'},
          {key: 'payer', header: 'Payer', renderCell: p => <Token label={payerLabel(p)} size="sm" color={payerColor(p.payer)} />},
          {
            key: 'abha',
            header: 'ABHA',
            width: pixel(180),
            renderCell: p => (p.abha ? <Text hasTabularNumbers textWrap="nowrap">{p.abha}</Text> : <Token label="Not linked" size="sm" color="orange" />),
          },
          {key: 'bed', header: 'Status', renderCell: p => (inBed.get(p.id) ? `Admitted · ${inBed.get(p.id)}` : 'Outpatient')},
          {key: 'reg', header: 'Registered', renderCell: p => fmtDay(p.reg)},
        ]}
      />
      <RegisterPatientDialog isOpen={isRegOpen} onOpenChange={setIsRegOpen} onDone={id => openPatient(id)} />
    </Page>
  );
}
