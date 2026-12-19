// Doctor's consultation: vitals, diagnosis, prescription, lab orders, advice and follow-up for one OPD visit.
import {useState} from 'react';
import {Dialog, DialogHeader} from '@astryxdesign/core/Dialog';
import {Selector} from '@astryxdesign/core/Selector';
import {TextInput} from '@astryxdesign/core/TextInput';
import {NumberInput} from '@astryxdesign/core/NumberInput';
import {TextArea} from '@astryxdesign/core/TextArea';
import {CheckboxInput} from '@astryxdesign/core/CheckboxInput';
import {SegmentedControl, SegmentedControlItem} from '@astryxdesign/core/SegmentedControl';
import {Button} from '@astryxdesign/core/Button';
import {IconButton} from '@astryxdesign/core/IconButton';
import {Icon} from '@astryxdesign/core/Icon';
import {Heading} from '@astryxdesign/core/Heading';
import {Text} from '@astryxdesign/core/Text';
import {Token} from '@astryxdesign/core/Token';
import {Divider} from '@astryxdesign/core/Divider';
import {Grid} from '@astryxdesign/core/Grid';
import {HStack} from '@astryxdesign/core/HStack';
import {VStack} from '@astryxdesign/core/VStack';
import {StackItem} from '@astryxdesign/core/Stack';
import {TrashIcon} from '@heroicons/react/24/outline';
import {nextId, useStore} from '../../store';
import type {RxLine, Visit} from '../../lib/types';
import {addDays, doctorOf, fmtDay, inr, patientOf, payerColor, payerLabel, today} from '../../lib/util';
import {DOSES, FOLLOW_UPS} from './common';

type Row = {key: number; drug: string | null; dose: string; days: number | null};
let rowKey = 1;
const blankRow = (): Row => ({key: rowKey++, drug: null, dose: '1-0-1', days: 5});

export function ConsultDialog({visit, onClose, onSaved}: {visit: Visit; onClose: () => void; onSaved: () => void}) {
  const {S, update, go} = useStore();
  const p = patientOf(S, visit.pid);
  const doctor = doctorOf(S, visit.doc);
  const prev = S.visits.filter(v => v.pid === p.id && v.id !== visit.id && v.status === 'Completed').sort((a, b) => b.t - a.t)[0];

  const [bp, setBp] = useState('');
  const [pulse, setPulse] = useState<number | null>(null);
  // Vitals start empty: only values actually measured go on the record.
  const [temp, setTemp] = useState('');
  const [spo2, setSpo2] = useState<number | null>(null);
  const [wt, setWt] = useState<number | null>(null);
  const [complaint, setComplaint] = useState(visit.complaint);
  const [dx, setDx] = useState('');
  const [rows, setRows] = useState<Row[]>([blankRow()]);
  const [tests, setTests] = useState<string[]>([]);
  const [advice, setAdvice] = useState('');
  const [follow, setFollow] = useState('7');
  const [admit, setAdmit] = useState(false);

  const setRow = (key: number, patch: Partial<Row>) => setRows(rs => rs.map(r => (r.key === key ? {...r, ...patch} : r)));
  const rx: RxLine[] = rows.filter(r => r.drug).map(r => ({drug: r.drug as string, dose: r.dose, days: r.days || 1}));
  const testTotal = tests.reduce((s, c) => s + (S.tests.find(t => t.code === c)?.price ?? 0), 0);
  const tempBad = temp.trim() !== '' && !(/^\d{2,3}(\.\d)?$/.test(temp.trim()) && Number(temp) >= 90 && Number(temp) <= 110);
  const bpBad = bp.trim() !== '' && !/^\d{2,3}\/\d{2,3}$/.test(bp.trim());
  const canSave = dx.trim().length > 1 && !tempBad && !bpBad;
  const saveHint = dx.trim().length < 2 ? 'Enter a diagnosis to save' : tempBad || bpBad ? 'Fix the vitals marked in red' : '';
  const close = (o: boolean) => !o && onClose();

  const copyLast = () => {
    if (!prev?.rx) return;
    setRows(prev.rx.map(l => ({key: rowKey++, drug: l.drug, dose: l.dose, days: l.days})));
    if (!dx && prev.dx) setDx(prev.dx);
  };

  const save = () => {
    const day = today();
    const shared = rx.length ? 'Prescription saved · shared on WhatsApp (simulated)' : 'Consultation saved · summary shared on WhatsApp (simulated)';
    update(shared, d => {
      const v = d.visits.find(x => x.id === visit.id);
      if (!v) return;
      const t = Date.now();
      Object.assign(v, {
        status: 'Completed',
        calledT: v.calledT ?? t,
        complaint: complaint.trim() || v.complaint,
        vitals: {bp: bp.trim() || '—', pulse: pulse ?? 0, temp: temp.trim() || '—', spo2: spo2 ?? 0, wt: wt ?? 0},
        dx: dx.trim(),
        rx,
        advice: advice.trim(),
      });
      if (rx.length) v.rxStatus = 'Pending';
      else delete v.rxStatus;
      if (follow !== 'none') v.followUp = addDays(day, Number(follow));
      else delete v.followUp;
      if (tests.length) {
        const billId = nextId(d, 'bn', 'B');
        for (const code of tests) {
          d.labs.unshift({id: nextId(d, 'lab', 'L'), day, t, pid: v.pid, test: code, doc: v.doc, src: 'OPD', status: 'Ordered', bill: billId});
        }
        d.bills.unshift({
          id: billId, day, t, kind: 'Lab', pid: v.pid, disc: 0, cover: 0, pays: [], ref: v.id,
          items: tests.map(code => {
            const lt = S.tests.find(x => x.code === code);
            return {d: lt?.name ?? code, q: 1, r: lt?.price ?? 0, g: 0};
          }),
        });
      }
    });
    onSaved();
    if (admit) go('ipd');
  };

  return (
    <Dialog isOpen onOpenChange={close} width={880} maxHeight="90dvh" purpose="form">
      <VStack gap={5}>
        <DialogHeader
          title={`Consultation · token #${visit.token}`}
          subtitle={`${p.name} · ${p.age} y · ${p.sex} · ${p.id} · ${doctor?.name ?? ''}, ${doctor?.room ?? ''}`}
          onOpenChange={close}
        />
        <HStack gap={2} wrap="wrap" vAlign="center">
          <Token label={payerLabel(p)} size="sm" color={payerColor(p.payer)} />
          <Token label={visit.type} size="sm" color={visit.type === 'New' ? 'default' : 'purple'} />
          {p.abha ? <Token label="ABHA linked" size="sm" color="green" /> : null}
          <Text type="supporting" color="secondary">
            {prev ? `Last visit ${fmtDay(prev.day)}: ${prev.dx ?? prev.complaint}` : 'First visit to this hospital'}
          </Text>
        </HStack>

        <VStack gap={2}>
          <Heading level={3}>Vitals</Heading>
          <Grid columns={{minWidth: 140}} gap={3}>
            <TextInput label="BP (mmHg)" placeholder="e.g. 120/80" value={bp} onChange={setBp} status={bpBad ? {type: 'error', message: 'Write it as 120/80'} : undefined} />
            <NumberInput label="Pulse" units="bpm" value={pulse} onChange={setPulse} min={20} max={220} isIntegerOnly />
            <TextInput
              label="Temp (°F)"
              placeholder="e.g. 98.6"
              value={temp}
              onChange={setTemp}
              inputMode="decimal"
              status={tempBad ? {type: 'error', message: 'A number from 90 to 110'} : undefined}
            />
            <NumberInput label="SpO2" units="%" value={spo2} onChange={setSpo2} min={50} max={100} isIntegerOnly />
            <NumberInput
              label="Weight"
              units="kg"
              value={wt}
              onChange={setWt}
              min={1}
              max={250}
              placeholder={prev?.vitals?.wt ? `Last ${prev.vitals.wt}` : undefined}
            />
          </Grid>
        </VStack>

        <Grid columns={{minWidth: 260}} gap={3}>
          <TextInput label="Chief complaint" value={complaint} onChange={setComplaint} />
          <TextInput label="Diagnosis" placeholder="e.g. Viral fever" value={dx} onChange={setDx} hasAutoFocus />
        </Grid>

        <Divider />
        <VStack gap={3}>
          <HStack gap={2} vAlign="center" wrap="wrap">
            <StackItem size="fill">
              <Heading level={3}>Prescription</Heading>
            </StackItem>
            {prev?.rx?.length ? <Button label="Repeat last prescription" size="sm" variant="ghost" onClick={copyLast} /> : null}
            <Button label="Add medicine" size="sm" onClick={() => setRows(rs => [...rs, blankRow()])} />
          </HStack>
          {rows.length ? (
            rows.map((r, i) => {
              const drug = S.drugs.find(x => x.id === r.drug);
              return (
                <HStack key={r.key} gap={2} vAlign="end" wrap="wrap">
                  <StackItem size="fill">
                    <Selector
                      label="Medicine"
                      isLabelHidden={i > 0}
                      hasSearch
                      searchPlaceholder="Search formulary"
                      placeholder="Choose a medicine"
                      width="100%"
                      value={r.drug ?? undefined}
                      onChange={v => v && setRow(r.key, {drug: v})}
                      options={S.drugs.map(x => ({
                        value: x.id,
                        label: x.name,
                        description: `${x.form} · ${x.stock > x.reorder ? `${x.stock} in stock` : `low stock (${x.stock})`}`,
                      }))}
                    />
                  </StackItem>
                  <Selector label="Dose" isLabelHidden={i > 0} width={130} value={r.dose} onChange={v => v && setRow(r.key, {dose: v})} options={DOSES} />
                  <NumberInput label="Days" isLabelHidden={i > 0} width={110} units="days" value={r.days} onChange={v => setRow(r.key, {days: v})} min={1} max={90} isIntegerOnly />
                  <IconButton
                    label={`Remove ${drug?.name ?? 'row'}`}
                    variant="ghost"
                    icon={<Icon icon={TrashIcon} size="sm" />}
                    onClick={() => setRows(rs => rs.filter(x => x.key !== r.key))}
                  />
                </HStack>
              );
            })
          ) : (
            <Text color="secondary">No medicines. Add one, or save advice only.</Text>
          )}
        </VStack>

        <Divider />
        <VStack gap={2}>
          <HStack gap={2} vAlign="center" wrap="wrap">
            <StackItem size="fill">
              <Heading level={3}>Lab tests</Heading>
            </StackItem>
            <Text type="supporting" color="secondary" hasTabularNumbers>
              {tests.length ? `${tests.length} ordered · ${inr(testTotal)} to pay at the lab counter` : 'None ordered'}
            </Text>
          </HStack>
          <Grid columns={{minWidth: 220}} gap={2}>
            {S.tests.map(t => (
              <CheckboxInput
                key={t.code}
                label={t.name}
                description={inr(t.price)}
                value={tests.includes(t.code)}
                onChange={c => setTests(xs => (c ? [...xs, t.code] : xs.filter(x => x !== t.code)))}
              />
            ))}
          </Grid>
        </VStack>

        <Divider />
        <TextArea label="Advice" placeholder="e.g. Plenty of oral fluids. Review if symptoms persist." value={advice} onChange={setAdvice} rows={2} />
        <HStack gap={6} wrap="wrap" vAlign="start">
          <VStack gap={1}>
            <SegmentedControl label="Follow-up" value={follow} onChange={setFollow}>
              {FOLLOW_UPS.map(f => (
                <SegmentedControlItem key={f} value={f} label={f === 'none' ? 'None' : `${f} days`} />
              ))}
            </SegmentedControl>
            <Text type="supporting" color="secondary">
              {follow === 'none' ? 'No review date' : `Review on ${fmtDay(addDays(today(), Number(follow)))}`}
            </Text>
          </VStack>
          <CheckboxInput label="Admit patient after consult" description="Opens Wards & IPD to allot a bed" value={admit} onChange={setAdmit} />
        </HStack>

        <HStack gap={2} hAlign="end" vAlign="center" wrap="wrap">
          <StackItem size="fill">
            <Text type="supporting" color="secondary">
              {saveHint || `Shared with the patient on WhatsApp (simulated)${p.abha ? ' and linked to ABHA' : ''}.`}
            </Text>
          </StackItem>
          <Button label="Cancel" variant="ghost" onClick={onClose} />
          <Button label={admit ? 'Save and admit' : 'Save prescription'} variant="primary" onClick={save} isDisabled={!canSave} />
        </HStack>
      </VStack>
    </Dialog>
  );
}
