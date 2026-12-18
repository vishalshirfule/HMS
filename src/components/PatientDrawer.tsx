// Patient profile, opened from any page with openPatient(uhid).
import {Drawer, DrawerHeader} from '@astryxdesign/core/Drawer';
import {Layout, LayoutContent} from '@astryxdesign/core/Layout';
import {MetadataList, MetadataListItem} from '@astryxdesign/core/MetadataList';
import {Table} from '@astryxdesign/core/Table';
import {Heading} from '@astryxdesign/core/Heading';
import {Text} from '@astryxdesign/core/Text';
import {Token} from '@astryxdesign/core/Token';
import {Button} from '@astryxdesign/core/Button';
import {HStack} from '@astryxdesign/core/HStack';
import {VStack} from '@astryxdesign/core/VStack';
import {useStore} from '../store';
import {ageSex, billDue, billGross, doctorOf, fmtDay, fmtDayYear, inr, patientOf, payerColor} from '../lib/util';

export function PatientDrawer() {
  const {S, patientId, openPatient, go} = useStore();
  const isOpen = !!patientId;
  const p = patientId ? patientOf(S, patientId) : null;
  const close = (o: boolean) => !o && openPatient(null);
  if (!p) return <Drawer isOpen={false} onOpenChange={close} label="Patient profile">{null}</Drawer>;

  const adms = S.adms.filter(a => a.pid === p.id).sort((a, b) => b.admT - a.admT);
  const visits = S.visits.filter(v => v.pid === p.id).sort((a, b) => b.t - a.t);
  const bills = S.bills.filter(b => b.pid === p.id).sort((a, b) => b.t - a.t);
  const labs = S.labs.filter(o => o.pid === p.id).sort((a, b) => b.t - a.t);
  const due = bills.reduce((s, b) => s + billDue(b), 0);
  const admitted = adms.find(a => a.status === 'Admitted');
  const jump = (r: Parameters<typeof go>[0]) => {
    openPatient(null);
    go(r);
  };

  return (
    <Drawer isOpen={isOpen} onOpenChange={close} label={`Patient profile, ${p.name}`} width={560}>
      <Layout
        header={
          <DrawerHeader
            title={p.name}
            subtitle={`${p.id} · ${ageSex(p)} · ${p.phone}`}
            onOpenChange={close}
            hasDivider
          />
        }
        content={
          <LayoutContent>
            <VStack gap={6}>
              <HStack gap={2} wrap="wrap">
                <Token label={p.payer === 'Insurance' ? p.ins || 'Insurance' : p.payer} color={payerColor(p.payer)} />
                {p.abha ? <Token label="ABHA linked" color="green" /> : <Token label="No ABHA" color="orange" />}
                {admitted ? <Token label={`Admitted · ${admitted.bed}`} color="purple" /> : null}
                {due > 0 ? <Token label={`Due ${inr(due)}`} color="red" /> : null}
              </HStack>
              <MetadataList columns="multi">
                <MetadataListItem label="Area">{p.area}</MetadataListItem>
                <MetadataListItem label="Registered">{fmtDayYear(p.reg)}</MetadataListItem>
                {p.abha ? <MetadataListItem label="ABHA number">{p.abha}</MetadataListItem> : null}
                {p.abhaAddr ? <MetadataListItem label="ABHA address">{p.abhaAddr}</MetadataListItem> : null}
                {p.payer === 'Insurance' ? <MetadataListItem label="TPA">{p.tpa || '—'}</MetadataListItem> : null}
                {p.policy ? <MetadataListItem label="Policy">{p.policy}</MetadataListItem> : null}
                {p.pmjay ? <MetadataListItem label="PM-JAY ID">{p.pmjay}</MetadataListItem> : null}
              </MetadataList>
              <HStack gap={2} wrap="wrap">
                <Button label="OPD queue" size="sm" onClick={() => jump('opd')} />
                <Button label="Wards" size="sm" onClick={() => jump('ipd')} />
                <Button label="Billing" size="sm" onClick={() => jump('billing')} />
              </HStack>

              <VStack gap={2}>
                <Heading level={3}>Admissions</Heading>
                <Table
                  density="compact"
                  idKey="id"
                  data={adms}
                  emptyState={<Text color="secondary">No admissions</Text>}
                  columns={[
                    {key: 'id', header: 'IP no.'},
                    {key: 'adm', header: 'Admitted', renderCell: a => fmtDay(a.adm)},
                    {key: 'dx', header: 'Diagnosis'},
                    {key: 'status', header: 'Status', renderCell: a => (a.status === 'Admitted' ? `In ${a.bed}` : `Discharged ${fmtDay(a.dis)}`)},
                  ]}
                />
              </VStack>
              <VStack gap={2}>
                <Heading level={3}>OPD visits</Heading>
                <Table
                  density="compact"
                  idKey="id"
                  data={visits.slice(0, 8)}
                  emptyState={<Text color="secondary">No visits</Text>}
                  columns={[
                    {key: 'day', header: 'Date', renderCell: v => fmtDay(v.day)},
                    {key: 'doc', header: 'Doctor', renderCell: v => doctorOf(S, v.doc)?.name || '—'},
                    {key: 'dx', header: 'Diagnosis', renderCell: v => v.dx || v.complaint},
                  ]}
                />
              </VStack>
              <VStack gap={2}>
                <Heading level={3}>Bills</Heading>
                <Table
                  density="compact"
                  idKey="id"
                  data={bills.slice(0, 10)}
                  emptyState={<Text color="secondary">No bills</Text>}
                  columns={[
                    {key: 'id', header: 'Bill'},
                    {key: 'day', header: 'Date', renderCell: b => fmtDay(b.day)},
                    {key: 'kind', header: 'Type'},
                    {key: 'amt', header: 'Amount', align: 'end', renderCell: b => inr(billGross(b))},
                    {key: 'due', header: 'Due', align: 'end', renderCell: b => (billDue(b) ? inr(billDue(b)) : '—')},
                  ]}
                />
              </VStack>
              <VStack gap={2}>
                <Heading level={3}>Lab reports</Heading>
                <Table
                  density="compact"
                  idKey="id"
                  data={labs}
                  emptyState={<Text color="secondary">No lab orders</Text>}
                  columns={[
                    {key: 'day', header: 'Date', renderCell: o => fmtDay(o.day)},
                    {key: 'test', header: 'Test', renderCell: o => S.tests.find(t => t.code === o.test)?.name || o.test},
                    {key: 'status', header: 'Status'},
                  ]}
                />
              </VStack>
            </VStack>
          </LayoutContent>
        }
      />
    </Drawer>
  );
}
