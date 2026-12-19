// Discharge summary document for a discharged admission, with copy and simulated WhatsApp share.
import {Dialog, DialogHeader} from '@astryxdesign/core/Dialog';
import {Button} from '@astryxdesign/core/Button';
import {Banner} from '@astryxdesign/core/Banner';
import {Card} from '@astryxdesign/core/Card';
import {Text} from '@astryxdesign/core/Text';
import {Token} from '@astryxdesign/core/Token';
import {Divider} from '@astryxdesign/core/Divider';
import {Grid} from '@astryxdesign/core/Grid';
import {HStack} from '@astryxdesign/core/HStack';
import {VStack} from '@astryxdesign/core/VStack';
import {StackItem} from '@astryxdesign/core/Stack';
import {useStore} from '../../store';
import {billDue, billGross, billRefund, claimOf, doctorOf, fmtDayYear, fmtTime, inr, patientOf, payerLabel, stayDays, wardOfBed} from '../../lib/util';
import {printDialogOf} from '../../lib/print';
import {copyText, DocField, Letterhead, letterheadText} from '../opd/printable';
import {stageColor} from './common';

export function DischargeSummaryDialog({admId, onClose}: {admId: string; onClose: () => void}) {
  const {S, notify} = useStore();
  const close = (o: boolean) => !o && onClose();
  const a = S.adms.find(x => x.id === admId);
  if (!a || a.status !== 'Discharged') {
    return (
      <Dialog isOpen onOpenChange={close}>
        <VStack gap={4}>
          <DialogHeader title="Discharge summary" onOpenChange={close} />
          <Text color="secondary">This admission has not been discharged.</Text>
        </VStack>
      </Dialog>
    );
  }
  const p = patientOf(S, a.pid);
  const doc = doctorOf(S, a.doc);
  const ward = wardOfBed(S, a.bed);
  const claim = claimOf(S, a.claim);
  const bill = S.bills.find(b => b.kind === 'IPD' && b.ref === a.id);
  const sm = a.summary ?? {finalDx: a.dx, course: '—', condition: '—', advice: '—', followUp: ''};
  const los = stayDays(a);

  const text = [
    ...letterheadText(S.hosp),
    'DISCHARGE SUMMARY',
    `Patient: ${p.name}, ${p.age} y ${p.sex} · UHID ${p.id}${p.abha ? ` · ABHA ${p.abha}` : ''}`,
    `IP no.: ${a.id} · Bed ${a.bed}${ward ? `, ${ward.name}` : ''} · Payer: ${payerLabel(p)}`,
    `Consultant: ${doc?.name ?? '—'}${doc ? `, ${doc.dept}` : ''}`,
    `Admitted: ${fmtDayYear(a.adm)} ${fmtTime(a.admT)} · Discharged: ${fmtDayYear(a.dis)} · Stay: ${los} day${los > 1 ? 's' : ''}`,
    '',
    `Provisional diagnosis: ${a.dx}`,
    `Final diagnosis: ${sm.finalDx}`,
    '',
    `Course in hospital: ${sm.course}`,
    `Condition at discharge: ${sm.condition}`,
    `Advice: ${sm.advice}`,
    `Follow-up: ${sm.followUp ? fmtDayYear(sm.followUp) : 'As needed'}`,
  ].join('\n');

  return (
    <Dialog isOpen onOpenChange={close} width={760} maxHeight="90dvh">
      <VStack gap={4}>
        <DialogHeader title="Discharge summary" subtitle={`${p.name} · ${a.id} · discharged ${fmtDayYear(a.dis)}`} onOpenChange={close} />
        {p.abha ? (
          <Banner status="success" title="Linked to ABHA as a care context (simulated)" description={`Available in the patient's PHR app at ${p.abhaAddr ?? p.abha}.`} collapsible={false} />
        ) : null}
        <Card padding={6}>
          <VStack gap={4}>
            <Letterhead hosp={S.hosp} docTitle="Discharge summary" />
            <Divider />
            <Grid columns={{minWidth: 180}} gap={3}>
              <DocField label="Patient">{`${p.name}, ${p.age} y · ${p.sex}`}</DocField>
              <DocField label="UHID">{p.id}</DocField>
              <DocField label="ABHA">{p.abha ?? 'Not linked'}</DocField>
              <DocField label="IP no.">{a.id}</DocField>
              <DocField label="Ward / bed">{`${ward?.name ?? '—'} · ${a.bed}`}</DocField>
              <DocField label="Payer">{payerLabel(p)}</DocField>
              <DocField label="Consultant">{doc?.name ?? '—'}</DocField>
              <DocField label="Admitted">{`${fmtDayYear(a.adm)}, ${fmtTime(a.admT)}`}</DocField>
              <DocField label="Discharged">{`${fmtDayYear(a.dis)} · ${los} day${los > 1 ? 's' : ''}`}</DocField>
            </Grid>
            <Divider />
            <Grid columns={{minWidth: 240}} gap={3}>
              <DocField label="Provisional diagnosis">{a.dx}</DocField>
              <DocField label="Final diagnosis">{sm.finalDx}</DocField>
            </Grid>
            <DocField label="Course in hospital">{sm.course}</DocField>
            <DocField label="Condition at discharge">{sm.condition}</DocField>
            <DocField label="Advice on discharge">{sm.advice}</DocField>
            <HStack gap={4} wrap="wrap" vAlign="end">
              <StackItem size="fill">
                <DocField label="Follow-up">{sm.followUp ? `${fmtDayYear(sm.followUp)} with ${doc?.name ?? 'the consultant'}` : 'As needed'}</DocField>
              </StackItem>
              <VStack gap={0.5} hAlign="end">
                <Text weight="medium">{`Consultant: ${doc?.name ?? ''}`}</Text>
                <Text type="supporting" color="secondary">
                  {sm.by ? `Prepared by ${sm.by}${sm.byRole ? ` (${sm.byRole})` : ''}` : 'Prepared in the HMS'}
                </Text>
              </VStack>
            </HStack>
          </VStack>
        </Card>
        {bill ? (
          <HStack gap={2} wrap="wrap" vAlign="center">
            <Text color="secondary" hasTabularNumbers>
              {`Final bill ${bill.id}: ${inr(billGross(bill))}${bill.cover ? ` · payer cover ${inr(bill.cover)}` : ''}${billRefund(bill) ? ` · refund due ${inr(billRefund(bill))}` : ` · patient due ${inr(billDue(bill))}`}`}
            </Text>
            {claim ? <Token label={`${claim.id} · ${claim.stage}`} size="sm" color={stageColor(claim.stage)} /> : null}
          </HStack>
        ) : null}
        <HStack gap={2} hAlign="end" wrap="wrap">
          <Button label="Close" variant="ghost" onClick={onClose} />
          <Button label="Print" onClick={e => printDialogOf(e.currentTarget as Element, `Discharge summary · ${p.name}`)} />
          <Button label="Copy text" onClick={() => copyText(text, notify, 'Discharge summary')} />
          <Button
            label="Share on WhatsApp (simulated)"
            variant="primary"
            onClick={() => notify(`Discharge summary sent to ${p.phone} on WhatsApp (simulated)`)}
          />
        </HStack>
      </VStack>
    </Dialog>
  );
}
