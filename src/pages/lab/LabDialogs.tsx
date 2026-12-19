// Laboratory dialogs: result entry, the printed report (with verification), and new lab orders.
import {useState} from 'react';
import {Dialog, DialogHeader} from '@astryxdesign/core/Dialog';
import {FormLayout} from '@astryxdesign/core/FormLayout';
import {TextInput} from '@astryxdesign/core/TextInput';
import {Selector} from '@astryxdesign/core/Selector';
import {CheckboxInput} from '@astryxdesign/core/CheckboxInput';
import {SegmentedControl, SegmentedControlItem} from '@astryxdesign/core/SegmentedControl';
import {MetadataList, MetadataListItem} from '@astryxdesign/core/MetadataList';
import {Table} from '@astryxdesign/core/Table';
import {Banner} from '@astryxdesign/core/Banner';
import {Divider} from '@astryxdesign/core/Divider';
import {Button} from '@astryxdesign/core/Button';
import {Token} from '@astryxdesign/core/Token';
import {Text} from '@astryxdesign/core/Text';
import {Heading} from '@astryxdesign/core/Heading';
import {HStack} from '@astryxdesign/core/HStack';
import {VStack} from '@astryxdesign/core/VStack';
import {StackItem} from '@astryxdesign/core/Stack';
import {nextId, useStore} from '../../store';
import {PatientPicker} from '../../components/PatientForms';
import type {Bill, LabOrder, PayMode} from '../../lib/types';
import {ageSex, doctorOf, fmtDayYear, fmtTime, inr, occupiedBeds, patientOf, sum, today, ymd} from '../../lib/util';
import {printDialogOf} from '../../lib/print';
import {flagOf, fmtRange, fmtVal, type LabOrderWithSample} from './helpers';

/** Plain numbers only: "9.5" passes; "9.5x" or "1O.2" (letter O) do not. */
const NUM = /^\d+(\.\d+)?$/;

/** One text box per parameter, with the reference range and a live High/Low flag. */
export function ResultsDialog({orderId, onClose}: {orderId: string; onClose: () => void}) {
  const {S, update} = useStore();
  const o = S.labs.find(x => x.id === orderId);
  const test = S.tests.find(t => t.code === o?.test);
  const [vals, setVals] = useState<Record<string, string>>(() =>
    Object.fromEntries((test?.p || []).map(([n]) => [n, o?.res?.[n] !== undefined ? String(o.res[n]) : ''])),
  );
  if (!o || !test) return null;
  const p = patientOf(S, o.pid);
  const complete = test.p.every(([n]) => NUM.test((vals[n] || '').trim()));

  const save = () => {
    const res = Object.fromEntries(test.p.map(([n]) => [n, Number(vals[n].trim())]));
    update(`Results entered for ${o.id} · ${test.name}`, d => {
      const x = d.labs.find(y => y.id === o.id);
      if (!x) return;
      x.res = res;
      x.status = 'Result entered';
    });
    onClose();
  };

  return (
    <Dialog isOpen onOpenChange={x => !x && onClose()} width={520} purpose="form">
      <VStack gap={4}>
        <DialogHeader title={`Enter results · ${test.name}`} subtitle={`${o.id} · ${p.name} · ${ageSex(p)}`} onOpenChange={x => !x && onClose()} />
        <FormLayout>
          {test.p.map(([n, unit, lo, hi], i) => {
            const raw = (vals[n] || '').trim();
            const bad = raw !== '' && !NUM.test(raw);
            const f = raw && !bad ? flagOf(Number(raw), lo, hi) : null;
            return (
              <TextInput
                key={n}
                label={unit ? `${n} (${unit})` : n}
                description={`Ref: ${fmtRange(lo, hi, unit)}`}
                value={vals[n] || ''}
                onChange={x => setVals(s => ({...s, [n]: x}))}
                inputMode="decimal"
                hasAutoFocus={i === 0}
                status={bad ? {type: 'error', message: 'Numbers only, e.g. 9.5'} : f ? {type: 'warning', message: f === 'H' ? 'High' : 'Low'} : undefined}
              />
            );
          })}
        </FormLayout>
        <HStack gap={2} hAlign="end">
          <Button label="Cancel" variant="ghost" onClick={onClose} />
          <Button label="Save results" variant="primary" onClick={save} isDisabled={!complete} />
        </HStack>
      </VStack>
    </Dialog>
  );
}

/** The lab report as printed; verifies it when results are awaiting sign-off. */
export function ReportDialog({orderId, onClose, onEdit}: {orderId: string; onClose: () => void; onEdit: () => void}) {
  const {S, update, notify} = useStore();
  const o = S.labs.find(x => x.id === orderId) as LabOrderWithSample | undefined;
  const test = S.tests.find(t => t.code === o?.test);
  if (!o || !test) return null;
  const p = patientOf(S, o.pid);
  const doc = doctorOf(S, o.doc);
  const verified = o.status === 'Verified';
  const sampleT = o.colT || o.t;
  const when = (t: number) => `${fmtDayYear(ymd(new Date(t)))}, ${fmtTime(t)}`;
  const rows = test.p.map(([n, unit, lo, hi]) => {
    const v = o.res?.[n];
    return {id: n, n, v, unit, range: fmtRange(lo, hi, unit), flag: flagOf(v, lo, hi)};
  });

  const text = [
    `${S.hosp.name} · Laboratory report`,
    `${S.hosp.addr} · ${S.hosp.phone}`,
    '',
    `Patient: ${p.name} (${p.id}), ${ageSex(p)}`,
    `Referred by: ${doc?.name || '—'}`,
    `Lab no: ${o.id} · Sample collected: ${when(sampleT)}`,
    `Test: ${test.name}`,
    '',
    ...rows.map(r => `${r.n}: ${r.v === undefined ? '—' : fmtVal(r.v)} ${r.unit} (ref ${r.range})${r.flag ? ' ' + r.flag : ''}`),
    '',
    verified ? `Verified by Lab in-charge${o.verT ? ', ' + when(o.verT) : ''}` : 'Provisional: awaiting verification',
  ].join('\n');

  const copy = () => {
    navigator.clipboard
      ?.writeText(text)
      .then(() => notify('Report copied as text'))
      .catch(() => notify('Copy is not available in this browser'));
  };

  const verify = () => {
    update(`Report ${o.id} verified and released`, d => {
      const x = d.labs.find(y => y.id === o.id);
      if (!x) return;
      x.status = 'Verified';
      x.verT = Date.now();
    });
  };

  return (
    <Dialog isOpen onOpenChange={x => !x && onClose()} width={640}>
      <VStack gap={4}>
        <DialogHeader title="Lab report" subtitle={`${o.id} · ${test.name}`} onOpenChange={x => !x && onClose()} />
        <VStack gap={1}>
          <Heading level={2}>{S.hosp.name}</Heading>
          <Text type="supporting" color="secondary">
            Department of Laboratory Medicine · {S.hosp.addr} · {S.hosp.phone}
          </Text>
          <Text type="supporting" color="secondary">
            HFR ID {S.hosp.hfr}
          </Text>
        </VStack>
        <Divider />
        <MetadataList columns="multi">
          <MetadataListItem label="Patient">{p.name}</MetadataListItem>
          <MetadataListItem label="UHID">{p.id}</MetadataListItem>
          <MetadataListItem label="Age / sex">{ageSex(p)}</MetadataListItem>
          <MetadataListItem label="Referring doctor">{doc?.name || '—'}</MetadataListItem>
          <MetadataListItem label="Sample collected">{when(sampleT)}</MetadataListItem>
          <MetadataListItem label="Source">{o.src}</MetadataListItem>
        </MetadataList>
        <VStack gap={2}>
          <Heading level={3}>{test.name}</Heading>
          <Table
            idKey="id"
            data={rows}
            density="compact"
            columns={[
              {key: 'n', header: 'Parameter'},
              {
                key: 'v',
                header: 'Result',
                align: 'end',
                renderCell: r => (
                  <Text hasTabularNumbers weight={r.flag ? 'semibold' : undefined}>
                    {r.v === undefined ? '—' : fmtVal(r.v)}
                  </Text>
                ),
              },
              {key: 'unit', header: 'Unit'},
              {key: 'range', header: 'Reference range'},
              {
                key: 'flag',
                header: 'Flag',
                align: 'center',
                renderCell: r => (r.flag ? <Token label={r.flag} size="sm" color={r.flag === 'H' ? 'red' : 'orange'} /> : ''),
              },
            ]}
          />
        </VStack>
        {verified ? (
          <HStack gap={2} vAlign="center" wrap="wrap">
            <StackItem size="fill">
              <Text type="label">Verified by Lab in-charge{o.verT ? ` · ${when(o.verT)}` : ''}</Text>
            </StackItem>
            {p.abha ? <Token label="Linked to ABHA (simulated)" size="sm" color="green" /> : null}
          </HStack>
        ) : (
          <Banner status="info" title="Provisional report" description="Results are entered and wait for the lab in-charge to verify." collapsible={false} />
        )}
        <HStack gap={2} hAlign="end" wrap="wrap">
          {verified ? (
            <>
              <Button label="Print" onClick={e => printDialogOf(e.currentTarget as Element, `Lab report · ${o.id}`)} />
              <Button label="Copy text" onClick={copy} />
              <Button
                label="Share on WhatsApp (simulated)"
                variant="primary"
                onClick={() => notify(`Report ${o.id} queued to ${p.phone} on WhatsApp (simulated, nothing was sent)`)}
              />
            </>
          ) : (
            <>
              <Button label="Edit results" variant="ghost" onClick={onEdit} />
              <Button label="Verify and release" variant="primary" onClick={verify} />
            </>
          )}
        </HStack>
      </VStack>
    </Dialog>
  );
}

/** New lab order: one LabOrder per test and a Lab bill, paid now or left due. */
export function NewOrderDialog({onClose}: {onClose: () => void}) {
  const {S, update, openPatient} = useStore();
  const [pid, setPid] = useState<string | null>(null);
  const [codes, setCodes] = useState<string[]>([]);
  const [doc, setDoc] = useState(S.doctors[0]?.id || '');
  const [src, setSrc] = useState<'OPD' | 'IPD'>('OPD');
  const [pay, setPay] = useState<string>('Cash');
  const inBed = occupiedBeds(S);
  const admittedPids = new Set([...inBed.values()].map(a => a.pid));
  const chosen = S.tests.filter(t => codes.includes(t.code));
  const total = sum(chosen.map(t => t.price));
  const canSave = !!pid && chosen.length > 0 && !!doc;

  const pickPatient = (id: string) => {
    setPid(id);
    const adm = [...inBed.values()].find(a => a.pid === id);
    setSrc(adm ? 'IPD' : 'OPD');
    if (adm) {
      setDoc(adm.doc);
      setPay('later');
    }
  };
  const toggle = (code: string, on: boolean) => setCodes(c => (on ? [...c, code] : c.filter(x => x !== code)));

  const save = () => {
    if (!pid) return;
    const p = patientOf(S, pid);
    const billId = 'B' + S.seq.bn;
    const paid = pay !== 'later';
    update(`${chosen.length} lab order${chosen.length === 1 ? '' : 's'} for ${p.name} · bill ${billId}${paid ? ` paid by ${pay}` : ', payment due'}`, d => {
      const t = Date.now();
      const bid = nextId(d, 'bn', 'B');
      for (const test of chosen) {
        const o: LabOrder = {id: nextId(d, 'lab', 'L'), day: today(), t, pid, test: test.code, doc, src, status: 'Ordered', bill: bid};
        d.labs.unshift(o);
      }
      const b: Bill = {
        id: bid, day: today(), t, kind: 'Lab', pid, disc: 0, cover: 0,
        items: chosen.map(x => ({d: x.name, q: 1, r: x.price, g: 0})),
        pays: paid ? [{a: total, m: pay as PayMode, t, day: today()}] : [],
      };
      d.bills.unshift(b);
    });
    onClose();
  };

  return (
    <Dialog isOpen onOpenChange={x => !x && onClose()} width={600} purpose="form">
      <VStack gap={4}>
        <DialogHeader title="New lab order" subtitle="Orders go to the sample collection worklist." onOpenChange={x => !x && onClose()} />
        <FormLayout>
          <PatientPicker value={pid} onChange={pickPatient} />
          {pid && admittedPids.has(pid) ? (
            <HStack gap={2} vAlign="center" wrap="wrap">
              <Token label={`Admitted · ${[...inBed.values()].find(a => a.pid === pid)?.bed}`} size="sm" color="purple" />
              <Button label="Open profile" variant="ghost" size="sm" onClick={() => openPatient(pid)} />
            </HStack>
          ) : null}
          <VStack gap={2}>
            <Text type="label">Tests</Text>
            {S.tests.map(t => (
              <CheckboxInput
                key={t.code}
                label={`${t.name} · ${inr(t.price)}`}
                description={t.p.map(([n]) => n).join(', ')}
                value={codes.includes(t.code)}
                onChange={on => toggle(t.code, on)}
              />
            ))}
          </VStack>
          <HStack gap={3} wrap="wrap" vAlign="end">
            <StackItem size="fill">
              <Selector
                label="Ordered by"
                width="100%"
                value={doc}
                onChange={v => v && setDoc(v)}
                options={S.doctors.map(d => ({value: d.id, label: d.name, description: d.dept}))}
              />
            </StackItem>
            <VStack gap={1}>
              <Text type="label">Source</Text>
              <SegmentedControl label="Source" value={src} onChange={v => setSrc(v as 'OPD' | 'IPD')}>
                <SegmentedControlItem value="OPD" label="OPD" />
                <SegmentedControlItem value="IPD" label="IPD" />
              </SegmentedControl>
            </VStack>
          </HStack>
          <VStack gap={1}>
            <Text type="label">Payment</Text>
            <SegmentedControl label="Payment" value={pay} onChange={setPay}>
              <SegmentedControlItem value="Cash" label="Cash" />
              <SegmentedControlItem value="UPI" label="UPI" />
              <SegmentedControlItem value="Card" label="Card" />
              <SegmentedControlItem value="later" label="Bill as due" />
            </SegmentedControl>
          </VStack>
        </FormLayout>
        <HStack gap={3} vAlign="center" wrap="wrap">
          <StackItem size="fill">
            <VStack gap={0.5}>
              <Heading level={3}>{inr(total)}</Heading>
              <Text type="supporting" color="secondary">
                {chosen.length ? `${chosen.length} test${chosen.length === 1 ? '' : 's'} · lab tests are GST exempt` : 'Select at least one test'}
              </Text>
            </VStack>
          </StackItem>
          <Button label="Cancel" variant="ghost" onClick={onClose} />
          <Button label={pay === 'later' ? 'Create order' : 'Create order & collect'} variant="primary" onClick={save} isDisabled={!canSave} />
        </HStack>
      </VStack>
    </Dialog>
  );
}
