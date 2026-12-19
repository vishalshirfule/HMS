// Printable-style OPD prescription for a completed visit, with a plain-text copy.
import {Dialog, DialogHeader} from '@astryxdesign/core/Dialog';
import {Table} from '@astryxdesign/core/Table';
import {Button} from '@astryxdesign/core/Button';
import {Card} from '@astryxdesign/core/Card';
import {Text} from '@astryxdesign/core/Text';
import {Token} from '@astryxdesign/core/Token';
import {Divider} from '@astryxdesign/core/Divider';
import {Grid} from '@astryxdesign/core/Grid';
import {HStack} from '@astryxdesign/core/HStack';
import {VStack} from '@astryxdesign/core/VStack';
import {StackItem} from '@astryxdesign/core/Stack';
import {useStore} from '../../store';
import type {Visit} from '../../lib/types';
import {doctorOf, fmtDayYear, fmtTime, patientOf} from '../../lib/util';
import {printDialogOf} from '../../lib/print';
import {DOSE_TEXT, doseQty} from './common';
import {copyText, DocField, Letterhead, letterheadText} from './printable';

export function RxDialog({visit: v, onClose}: {visit: Visit; onClose: () => void}) {
  const {S, notify} = useStore();
  const p = patientOf(S, v.pid);
  const doc = doctorOf(S, v.doc);
  const lines = (v.rx ?? []).map((l, i) => {
    const drug = S.drugs.find(x => x.id === l.drug);
    return {id: String(i), n: i + 1, name: drug ? `${drug.form}. ${drug.name}` : l.drug, dose: l.dose, how: DOSE_TEXT[l.dose] ?? '', days: l.days, qty: doseQty(l.dose, l.days)};
  });
  const tests = S.labs.filter(o => o.pid === v.pid && o.day === v.day && o.doc === v.doc && o.src === 'OPD' && o.t >= v.t);
  const testNames = tests.map(o => S.tests.find(t => t.code === o.test)?.name ?? o.test);
  const vit = v.vitals;
  const vitalsText = vit ? `BP ${vit.bp} mmHg · Pulse ${vit.pulse || '—'} bpm · Temp ${vit.temp}°F · SpO2 ${vit.spo2 || '—'}% · Weight ${vit.wt || '—'} kg` : 'Not recorded';
  const close = (o: boolean) => !o && onClose();

  const text = [
    ...letterheadText(S.hosp),
    `PRESCRIPTION · ${fmtDayYear(v.day)} · Token #${v.token}`,
    `${doc?.name ?? ''}, ${doc?.dept ?? ''}`,
    `Patient: ${p.name}, ${p.age} y ${p.sex} · UHID ${p.id}${p.abha ? ` · ABHA ${p.abha}` : ''}`,
    `Complaint: ${v.complaint}`,
    `Vitals: ${vitalsText}`,
    `Diagnosis: ${v.dx ?? '—'}`,
    '',
    'Rx',
    ...(lines.length ? lines.map(l => `${l.n}. ${l.name}  ${l.dose} (${l.how}) × ${l.days} days`) : ['No medicines prescribed']),
    ...(testNames.length ? ['', `Investigations: ${testNames.join(', ')}`] : []),
    '',
    `Advice: ${v.advice || '—'}`,
    `Follow-up: ${v.followUp ? fmtDayYear(v.followUp) : 'As needed'}`,
  ].join('\n');

  return (
    <Dialog isOpen onOpenChange={close} width={720} maxHeight="90dvh">
      <VStack gap={4}>
        <DialogHeader
          title="Prescription"
          subtitle={`${p.name} · token #${v.token} · ${fmtDayYear(v.day)}`}
          onOpenChange={close}
          endContent={v.rxStatus ? <Token label={`Pharmacy: ${v.rxStatus.toLowerCase()}`} size="sm" color={v.rxStatus === 'Dispensed' ? 'green' : 'orange'} /> : undefined}
        />
        <Card padding={6}>
          <VStack gap={4}>
            <Letterhead hosp={S.hosp} docTitle="OPD prescription" />
            <Divider />
            <HStack gap={4} wrap="wrap" vAlign="start">
              <StackItem size="fill">
                <VStack gap={0.5}>
                  <Text weight="semibold">{doc?.name ?? '—'}</Text>
                  <Text type="supporting" color="secondary">
                    {doc ? `${doc.dept} · ${doc.room}` : ''}
                  </Text>
                </VStack>
              </StackItem>
              <VStack gap={0.5} hAlign="end">
                <Text hasTabularNumbers>{`${fmtDayYear(v.day)} · ${fmtTime(v.calledT ?? v.t)}`}</Text>
                <Text type="supporting" color="secondary">{`Token #${v.token} · ${v.type} visit`}</Text>
              </VStack>
            </HStack>
            <Grid columns={{minWidth: 180}} gap={3}>
              <DocField label="Patient">{`${p.name}, ${p.age} y · ${p.sex}`}</DocField>
              <DocField label="UHID">{p.id}</DocField>
              <DocField label="ABHA">{p.abha ?? 'Not linked'}</DocField>
            </Grid>
            <DocField label="Vitals">{vitalsText}</DocField>
            <Grid columns={{minWidth: 240}} gap={3}>
              <DocField label="Complaint">{v.complaint}</DocField>
              <DocField label="Diagnosis">{v.dx ?? '—'}</DocField>
            </Grid>
            <VStack gap={2}>
              <Text type="large" weight="semibold">
                Rx
              </Text>
              <Table
                idKey="id"
                density="compact"
                data={lines}
                emptyState={<Text color="secondary">No medicines prescribed</Text>}
                columns={[
                  {key: 'n', header: '#'},
                  {key: 'name', header: 'Medicine'},
                  {key: 'dose', header: 'Dose', renderCell: l => `${l.dose} · ${l.how}`},
                  {key: 'days', header: 'Duration', renderCell: l => `${l.days} days`},
                  {key: 'qty', header: 'Qty', align: 'end'},
                ]}
              />
            </VStack>
            {testNames.length ? <DocField label="Investigations advised">{testNames.join(', ')}</DocField> : null}
            <DocField label="Advice">{v.advice || '—'}</DocField>
            <HStack gap={4} wrap="wrap" vAlign="end">
              <StackItem size="fill">
                <DocField label="Follow-up">{v.followUp ? fmtDayYear(v.followUp) : 'As needed'}</DocField>
              </StackItem>
              <VStack gap={0.5} hAlign="end">
                <Text weight="medium">{doc?.name ?? ''}</Text>
                <Text type="supporting" color="secondary">
                  Digitally signed
                </Text>
              </VStack>
            </HStack>
          </VStack>
        </Card>
        <HStack gap={2} hAlign="end" wrap="wrap">
          <Button label="Close" variant="ghost" onClick={onClose} />
          <Button label="Copy text" onClick={() => copyText(text, notify, 'Prescription')} />
          <Button label="Print" variant="primary" onClick={e => printDialogOf(e.currentTarget as Element, `Prescription · ${p.name}`)} />
        </HStack>
      </VStack>
    </Dialog>
  );
}
