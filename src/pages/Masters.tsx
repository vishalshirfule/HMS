// Masters: the hospital's setup data (profile, doctors, tariff, wards, packages, lab tests). Rates edit in place.
import {useMemo, useState} from 'react';
import {Table} from '@astryxdesign/core/Table';
import {Toolbar} from '@astryxdesign/core/Toolbar';
import {TabList, Tab} from '@astryxdesign/core/TabList';
import {TextInput} from '@astryxdesign/core/TextInput';
import {NumberInput} from '@astryxdesign/core/NumberInput';
import {MetadataList, MetadataListItem} from '@astryxdesign/core/MetadataList';
import {Banner} from '@astryxdesign/core/Banner';
import {Token} from '@astryxdesign/core/Token';
import {Text} from '@astryxdesign/core/Text';
import {Grid} from '@astryxdesign/core/Grid';
import {VStack} from '@astryxdesign/core/VStack';
import {EmptyState} from '@astryxdesign/core/EmptyState';
import {MagnifyingGlassIcon} from '@heroicons/react/24/outline';
import {Button} from '@astryxdesign/core/Button';
import {useStore} from '../store';
import {HospitalProfileDialog} from '../components/HospitalProfileDialog';
import {hoursOf, hoursText} from '../lib/slots.js';
import {Page, Panel, Stat} from '../components/Page';
import type {Ward} from '../lib/types';
import {inr, occupiedBeds, roomGst, today} from '../lib/util';
import {fmtRange} from './lab/helpers';

/** A rate cell: saves only a real change to a price above zero; zero, negative or blank shows an error and is not saved. */
function RateInput({label, value, onCommit}: {label: string; value: number; onCommit: (v: number) => void}) {
  const [draft, setDraft] = useState<number | null>(value);
  const [shown, setShown] = useState(value);
  if (shown !== value) {
    // Someone else changed the rate: show the new value.
    setShown(value);
    setDraft(value);
  }
  const bad = draft === null || !Number.isFinite(draft) || draft <= 0;
  return (
    <NumberInput
      label={label}
      isLabelHidden
      size="sm"
      width={130}
      value={draft}
      isIntegerOnly
      formatValue={inr}
      status={bad ? {type: 'error', message: 'Must be more than ₹0'} : undefined}
      onChange={v => {
        setDraft(v);
        if (v !== null && Number.isFinite(v) && v > 0 && v !== value) onCommit(v);
      }}
    />
  );
}

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

export default function Masters() {
  const {S, update} = useStore();
  const [tab, setTab] = useState('hospital');
  const [q, setQ] = useState('');
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const occ = occupiedBeds(S);
  const occupiedIn = (w: Ward) => [...occ.keys()].filter(b => b.split('-')[0] === w.id).length;
  const totalBeds = S.wards.reduce((s, w) => s + w.n, 0);

  const tariff = useMemo(() => {
    const s = q.trim().toLowerCase();
    return S.tariff.filter(t => !s || t.code.toLowerCase().includes(s) || t.name.toLowerCase().includes(s));
  }, [S.tariff, q]);

  return (
    <Page title="Masters" subtitle="Setup data used across the hospital: rates, doctors, wards, packages and tests">
      <TabList value={tab} onChange={setTab} hasDivider overflow="scroll">
        <Tab value="hospital" label="Hospital" />
        <Tab value="doctors" label="Doctors" />
        <Tab value="tariff" label="Tariff" />
        <Tab value="wards" label="Wards & beds" />
        <Tab value="packages" label="Packages" />
        <Tab value="tests" label="Lab tests" />
      </TabList>

      {tab === 'hospital' ? (
        <VStack gap={6}>
          <Panel title="Hospital profile" actions={<Button label="Edit profile" size="sm" onClick={() => setIsProfileOpen(true)} />}>
            <MetadataList columns="multi">
              <MetadataListItem label="Name">{S.hosp.name}</MetadataListItem>
              <MetadataListItem label="Type">{S.hosp.tag}</MetadataListItem>
              <MetadataListItem label="Address">{S.hosp.addr}</MetadataListItem>
              <MetadataListItem label="Phone">{S.hosp.phone}</MetadataListItem>
              <MetadataListItem label="GSTIN">{S.hosp.gstin}</MetadataListItem>
              <MetadataListItem label="HFR ID (ABDM)">{S.hosp.hfr}</MetadataListItem>
              <MetadataListItem label="Registration (Clinical Establishments Act)">{S.hosp.reg}</MetadataListItem>
            </MetadataList>
            <Text type="supporting" color="secondary">
              Shown on the staff sign-in page and printed on every bill, receipt and report. Set it to the client hospital before a demo.
            </Text>
          </Panel>
          <Grid columns={{minWidth: 160}} gap={4}>
            <Stat label="Doctors" value={S.doctors.length} note={plural(new Set(S.doctors.map(d => d.dept)).size, 'department')} />
            <Stat label="Beds" value={totalBeds} note={plural(S.wards.length, 'ward')} />
            <Stat label="Tariff items" value={S.tariff.length} />
            <Stat label="Packages" value={S.packages.length} />
            <Stat label="Lab tests" value={S.tests.length} />
            <Stat label="Formulary items" value={S.drugs.length} />
          </Grid>
          {isProfileOpen ? <HospitalProfileDialog onClose={() => setIsProfileOpen(false)} /> : null}
        </VStack>
      ) : null}

      {tab === 'doctors' ? (
        <Table
          idKey="id"
          data={S.doctors}
          hasHover
          emptyState={<EmptyState title="No doctors set up" isCompact />}
          columns={[
            {key: 'name', header: 'Doctor', renderCell: d => <Text weight="medium">{d.name}</Text>},
            {key: 'dept', header: 'Department'},
            {
              key: 'fee',
              header: 'Consultation fee',
              renderCell: d => (
                <RateInput
                  label={`Consultation fee, ${d.name}`}
                  value={d.fee}
                  onCommit={v =>
                    update(`Consultation fee for ${d.name} set to ${inr(v)}`, x => {
                      const doc = x.doctors.find(y => y.id === d.id);
                      if (doc) doc.fee = v;
                    })
                  }
                />
              ),
            },
            {key: 'room', header: 'OPD room'},
            {key: 'opd', header: 'OPD hours (online booking)', renderCell: d => <Text type="supporting">{hoursText(hoursOf(d, S.doctors))}</Text>},
            {
              key: 'today',
              header: 'OPD today',
              align: 'end',
              renderCell: d => <Text hasTabularNumbers>{S.visits.filter(v => v.doc === d.id && v.day === today()).length}</Text>,
            },
          ]}
        />
      ) : null}

      {tab === 'tariff' ? (
        <VStack gap={4}>
          <Toolbar
            label="Tariff search"
            startContent={
              <TextInput
                label="Search tariff"
                isLabelHidden
                startIcon={MagnifyingGlassIcon}
                placeholder="Service or code"
                value={q}
                onChange={setQ}
                hasClear
                width={280}
              />
            }
            endContent={<Text color="secondary">{plural(tariff.length, 'service')}</Text>}
          />
          <Table
            idKey="code"
            data={tariff}
            hasHover
            density="compact"
            emptyState={<EmptyState title="No services match" description="Try another name or code." isCompact />}
            columns={[
              {key: 'code', header: 'Code', renderCell: t => <Text hasTabularNumbers>{t.code}</Text>},
              {key: 'name', header: 'Service'},
              {
                key: 'rate',
                header: 'Rate',
                renderCell: t => (
                  <RateInput
                    label={`Rate, ${t.name}`}
                    value={t.rate}
                    onCommit={v =>
                      update(`${t.name} rate set to ${inr(v)}`, x => {
                        const it = x.tariff.find(y => y.code === t.code);
                        if (it) it.rate = v;
                      })
                    }
                  />
                ),
              },
              {key: 'gst', header: 'GST', renderCell: t => (t.gst ? `${t.gst}%` : 'Exempt (healthcare service)')},
            ]}
          />
        </VStack>
      ) : null}

      {tab === 'wards' ? (
        <VStack gap={3}>
          <Table
            idKey="id"
            data={S.wards}
            hasHover
            emptyState={<EmptyState title="No wards set up" isCompact />}
            columns={[
              {
                key: 'name',
                header: 'Ward',
                renderCell: w => (
                  <VStack gap={0.5}>
                    <Text weight="medium">{w.name}</Text>
                    <Text type="supporting" color="secondary">
                      Beds {w.id}-01 to {w.id}-{String(w.n).padStart(2, '0')}
                    </Text>
                  </VStack>
                ),
              },
              {key: 'n', header: 'Beds', align: 'end', renderCell: w => <Text hasTabularNumbers>{w.n}</Text>},
              {
                key: 'rate',
                header: 'Rate per day',
                renderCell: w => (
                  <RateInput
                    label={`Rate per day, ${w.name}`}
                    value={w.rate}
                    onCommit={v =>
                      update(`${w.name} room rent set to ${inr(v)} a day`, x => {
                        const it = x.wards.find(y => y.id === w.id);
                        if (it) it.rate = v;
                      })
                    }
                  />
                ),
              },
              {
                key: 'gst',
                header: 'GST on room',
                renderCell: w =>
                  roomGst(w) ? (
                    <Token label={`${roomGst(w)}% · above ₹5,000 a day`} size="sm" color="orange" />
                  ) : (
                    <Token label={w.icu ? 'Exempt · ICU' : 'Exempt'} size="sm" color="gray" />
                  ),
              },
              {
                key: 'occ',
                header: 'Occupied now',
                align: 'end',
                renderCell: w => (
                  <Text hasTabularNumbers>
                    {occupiedIn(w)} of {w.n}
                  </Text>
                ),
              },
            ]}
          />
          <Text type="supporting" color="secondary">
            Room rent above ₹5,000 a day (non-ICU) attracts 5% GST without input tax credit; ICU rooms and lower rents are exempt. Running
            IPD bills use the current rate.
          </Text>
        </VStack>
      ) : null}

      {tab === 'packages' ? (
        <VStack gap={4}>
          <Banner status="info" title="Sample package rates for the demo, not the official PM-JAY HBP list" collapsible={false} />
          <Table
            idKey="code"
            data={S.packages}
            hasHover
            emptyState={<EmptyState title="No packages set up" isCompact />}
            columns={[
              {key: 'code', header: 'Code', renderCell: p => <Text hasTabularNumbers>{p.code}</Text>},
              {key: 'name', header: 'Package'},
              {
                key: 'rate',
                header: 'Rate',
                renderCell: p => (
                  <RateInput
                    label={`Rate, ${p.name}`}
                    value={p.rate}
                    onCommit={v =>
                      update(`${p.name} package set to ${inr(v)}`, x => {
                        const it = x.packages.find(y => y.code === p.code);
                        if (it) it.rate = v;
                      })
                    }
                  />
                ),
              },
              {
                key: 'days',
                header: 'Package days',
                renderCell: p => (/per day/i.test(p.name) ? 'Per day of stay' : plural(p.days, 'day')),
              },
            ]}
          />
        </VStack>
      ) : null}

      {tab === 'tests' ? (
        <Table
          idKey="code"
          data={S.tests}
          hasHover
          emptyState={<EmptyState title="No lab tests set up" isCompact />}
          columns={[
            {key: 'code', header: 'Code', renderCell: t => <Text hasTabularNumbers>{t.code}</Text>},
            {key: 'name', header: 'Test', renderCell: t => <Text weight="medium">{t.name}</Text>},
            {
              key: 'price',
              header: 'Price',
              renderCell: t => (
                <RateInput
                  label={`Price, ${t.name}`}
                  value={t.price}
                  onCommit={v =>
                    update(`${t.name} price set to ${inr(v)}`, x => {
                      const it = x.tests.find(y => y.code === t.code);
                      if (it) it.price = v;
                    })
                  }
                />
              ),
            },
            {
              key: 'p',
              header: 'Parameters and reference ranges',
              renderCell: t => (
                <Text type="supporting" color="secondary">
                  {t.p.map(([n, unit, lo, hi]) => `${n} ${fmtRange(lo, hi, unit)}`).join('; ')}
                </Text>
              ),
            },
          ]}
        />
      ) : null}
    </Page>
  );
}
