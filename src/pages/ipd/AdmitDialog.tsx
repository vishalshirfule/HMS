// Admission: patient, bed, consultant and provisional diagnosis; advance deposit for cash, or package and pre-auth for PM-JAY / insurance.
import {useState} from 'react';
import {Dialog, DialogHeader} from '@astryxdesign/core/Dialog';
import {FormLayout} from '@astryxdesign/core/FormLayout';
import {Selector} from '@astryxdesign/core/Selector';
import {TextInput} from '@astryxdesign/core/TextInput';
import {NumberInput} from '@astryxdesign/core/NumberInput';
import {CheckboxInput} from '@astryxdesign/core/CheckboxInput';
import {SegmentedControl, SegmentedControlItem} from '@astryxdesign/core/SegmentedControl';
import {Button} from '@astryxdesign/core/Button';
import {Banner} from '@astryxdesign/core/Banner';
import {Card} from '@astryxdesign/core/Card';
import {Text} from '@astryxdesign/core/Text';
import {Token} from '@astryxdesign/core/Token';
import {HStack} from '@astryxdesign/core/HStack';
import {VStack} from '@astryxdesign/core/VStack';
import {StackItem} from '@astryxdesign/core/Stack';
import {nextId, useStore} from '../../store';
import {PatientPicker, RegisterPatientDialog} from '../../components/PatientForms';
import type {Admission, Claim, PayMode} from '../../lib/types';
import {bedFitsSex, bedIds, inr, occupiedBeds, patientOf, payerColor, payerLabel, today, wardOfBed} from '../../lib/util';
import {DOC_KEYS} from './common';

const estimateFor = (rate: number, payer: string) => (payer === 'Insurance' ? Math.round((rate * 2.2) / 100) * 100 : rate);

export function AdmitDialog({initialBed, onClose, onAdmitted}: {initialBed?: string; onClose: () => void; onAdmitted: (ip: string) => void}) {
  const {S, update, me} = useStore();
  const occ = occupiedBeds(S);
  const admittedPids = new Set([...occ.values()].map(a => a.pid));
  const freeBeds = bedIds(S).filter(b => !occ.has(b));

  const [pid, setPid] = useState<string | null>(null);
  const [bed, setBed] = useState<string | null>(initialBed && freeBeds.includes(initialBed) ? initialBed : null);
  // No default consultant: it must be chosen (or comes from the patient's last OPD visit).
  const [doc, setDoc] = useState<string>('');
  const [dx, setDx] = useState('');
  const [deposit, setDeposit] = useState<number | null>(10000);
  const [mode, setMode] = useState<PayMode>('UPI');
  const [pkg, setPkg] = useState<string | null>(null);
  const [est, setEst] = useState<number | null>(null);
  const [sendPreauth, setSendPreauth] = useState(true);
  const [isRegOpen, setIsRegOpen] = useState(false);

  const p = pid ? patientOf(S, pid) : null;
  const insured = !!p && p.payer !== 'Cash';
  const ward = bed ? wardOfBed(S, bed) : undefined;
  const pk = S.packages.find(x => x.code === pkg);
  const close = (o: boolean) => !o && onClose();

  const pickPatient = (id: string) => {
    setPid(id);
    const pt = S.patients.find(x => x.id === id);
    if (pt && bed && !bedFitsSex(bed, pt.sex)) setBed(null);
    // Default the consultant to whoever saw the patient most recently in OPD.
    const last = S.visits.filter(v => v.pid === id && v.dx).sort((a, b) => b.t - a.t)[0];
    if (last) {
      setDoc(last.doc);
      if (!dx) setDx(last.dx || '');
    }
    if (pk && pt) setEst(estimateFor(pk.rate, pt.payer));
  };
  const pickPackage = (code: string) => {
    setPkg(code);
    const x = S.packages.find(y => y.code === code);
    if (x && p) setEst(estimateFor(x.rate, p.payer));
  };

  const canSave = !!p && !!bed && !!doc && dx.trim().length > 1 && (!insured || !sendPreauth || (!!pk && !!est));

  const save = () => {
    if (!p || !bed) return;
    const ipId = 'IP' + S.seq.ip;
    const parts = [`Admitted ${p.name} to ${bed}`];
    if (!insured && deposit) parts.push(`deposit ${inr(deposit)} received`);
    if (insured && sendPreauth) parts.push(`pre-auth sent to ${p.payer === 'PM-JAY' ? 'PM-JAY' : p.tpa || p.ins}`);
    update(parts.join(' · '), d => {
      const t = Date.now();
      const day = today();
      const a: Admission = {
        id: nextId(d, 'ip', 'IP'), pid: p.id, bed, doc, dx: dx.trim(), adm: day, admT: t, status: 'Admitted', payer: p.payer,
        notes: [{t, by: me.name, txt: `Admitted to ${bed}`}], charges: [], deps: [], rate: wardOfBed(d, bed)?.rate,
      };
      if (!insured && deposit && deposit > 0) a.deps.push({a: deposit, m: mode, t, day});
      if (insured && pk) a.days = pk.days;
      if (insured && sendPreauth && pk && est) {
        const c: Claim = {
          id: nextId(d, 'cl', 'CL'), ip: a.id, pid: p.id, scheme: p.payer,
          payer: p.payer === 'PM-JAY' ? 'State Health Agency (PM-JAY)' : p.ins || 'Insurer',
          tpa: p.tpa || 'Direct (TMS)', member: p.policy || p.pmjay || '—', pkg: pk.code,
          est, approved: 0, stage: 'Pre-auth sent', preT: t, nhcx: false,
          docs: Object.fromEntries(DOC_KEYS.map((k, i) => [k, i < 4])),
          log: [{t, txt: 'Pre-auth submitted with estimate ' + est}],
        };
        d.claims.unshift(c);
        a.claim = c.id;
      }
      d.adms.unshift(a);
    });
    onAdmitted(ipId);
  };

  return (
    <>
      <Dialog isOpen onOpenChange={close} width={640} maxHeight="90dvh" purpose="form">
        <VStack gap={4}>
          <DialogHeader title="Admit patient" subtitle="Allots a bed and opens the IPD case" onOpenChange={close} />
          <FormLayout>
            <HStack gap={2} vAlign="end">
              <StackItem size="fill">
                <PatientPicker value={pid} onChange={pickPatient} filter={x => !admittedPids.has(x.id)} label="Patient (outpatients only)" />
              </StackItem>
              <Button label="New patient" onClick={() => setIsRegOpen(true)} />
            </HStack>
            {p ? (
              <HStack gap={2} wrap="wrap" vAlign="center">
                <Token label={payerLabel(p)} size="sm" color={payerColor(p.payer)} />
                <Text type="supporting" color="secondary">
                  {`${p.id} · ${p.age} y · ${p.sex}`}
                  {p.payer === 'Insurance' ? ` · ${p.tpa ?? 'No TPA'} · policy ${p.policy ?? '—'}` : ''}
                  {p.payer === 'PM-JAY' ? ` · beneficiary ${p.pmjay ?? '—'}` : ''}
                  {p.abha ? ' · ABHA linked' : ' · no ABHA'}
                </Text>
              </HStack>
            ) : null}
            <HStack gap={3} wrap="wrap">
              <StackItem size="fill">
                <Selector
                  label="Bed"
                  hasSearch
                  width="100%"
                  placeholder={freeBeds.length ? 'Choose a free bed' : 'No free beds'}
                  value={bed ?? undefined}
                  onChange={v => v && setBed(v)}
                  description={ward ? `${ward.name} · ${inr(ward.rate)} per day` : `${freeBeds.length} beds free`}
                  options={S.wards
                    .map(w => ({
                      type: 'section' as const,
                      title: `${w.name} · ${inr(w.rate)}/day`,
                      options: freeBeds.filter(b => b.startsWith(w.id + '-') && (!p || bedFitsSex(b, p.sex))).map(b => ({value: b, label: b})),
                    }))
                    .filter(s => s.options.length)}
                />
              </StackItem>
              <StackItem size="fill">
                <Selector
                  label="Consultant"
                  width="100%"
                  placeholder="Choose the consultant"
                  value={doc || undefined}
                  onChange={v => v && setDoc(v)}
                  options={S.doctors.map(d => ({value: d.id, label: d.name, description: d.dept}))}
                />
              </StackItem>
            </HStack>
            <TextInput label="Provisional diagnosis" placeholder="e.g. Acute appendicitis" value={dx} onChange={setDx} />
          </FormLayout>

          {p && !insured ? (
            <Card variant="muted" padding={4}>
              <VStack gap={3}>
                <Text weight="semibold">Advance deposit (cash patient)</Text>
                <HStack gap={3} wrap="wrap" vAlign="end">
                  <StackItem size="fill">
                    <NumberInput label="Amount" units="₹" value={deposit} onChange={setDeposit} min={0} step={1000} isIntegerOnly />
                  </StackItem>
                  <VStack gap={1}>
                    <SegmentedControl label="Mode" value={mode} onChange={v => setMode(v as PayMode)}>
                      <SegmentedControlItem value="Cash" label="Cash" />
                      <SegmentedControlItem value="UPI" label="UPI" />
                      <SegmentedControlItem value="Card" label="Card" />
                    </SegmentedControl>
                  </VStack>
                </HStack>
                {ward ? (
                  <Text type="supporting" color="secondary">
                    {`Covers about ${Math.max(0, Math.floor((deposit || 0) / (ward.rate + 500)))} days of room and nursing at ${inr(ward.rate + 500)} a day.`}
                  </Text>
                ) : null}
              </VStack>
            </Card>
          ) : null}

          {p && insured ? (
            <Card variant="muted" padding={4}>
              <VStack gap={3}>
                <Text weight="semibold">{p.payer === 'PM-JAY' ? 'PM-JAY package and pre-auth' : `Cashless pre-auth · ${p.ins ?? 'Insurer'}`}</Text>
                <HStack gap={3} wrap="wrap" vAlign="end">
                  <StackItem size="fill">
                    <Selector
                      label="Package"
                      hasSearch
                      width="100%"
                      placeholder="Choose a package"
                      value={pkg ?? undefined}
                      onChange={v => v && pickPackage(v)}
                      options={S.packages.map(x => ({value: x.code, label: x.name, description: `${x.code} · ${inr(x.rate)} · ${x.days} day${x.days > 1 ? 's' : ''}`}))}
                    />
                  </StackItem>
                  <NumberInput
                    label="Estimate"
                    units="₹"
                    width={170}
                    value={est}
                    onChange={setEst}
                    min={0}
                    step={500}
                    isIntegerOnly
                    description={p.payer === 'Insurance' ? '2.2 × package rate' : 'Package rate'}
                  />
                </HStack>
                <CheckboxInput
                  label="Send pre-auth now"
                  description={`To ${p.payer === 'PM-JAY' ? 'the State Health Agency via TMS' : p.tpa ?? 'the insurer'} with ID proof, payer card, signed form and doctor notes (simulated)`}
                  value={sendPreauth}
                  onChange={setSendPreauth}
                />
                {p.payer === 'Insurance' && sendPreauth ? (
                  <Text type="supporting" color="secondary">
                    IRDAI expects a cashless decision within 1 hour of the request.
                  </Text>
                ) : null}
              </VStack>
            </Card>
          ) : null}

          {p?.payer === 'PM-JAY' && !p.abha ? (
            <Banner status="warning" title="No ABHA linked" description="PM-JAY pre-auth needs beneficiary verification. Link ABHA from the patient profile." collapsible={false} />
          ) : null}

          <HStack gap={2} hAlign="end">
            <Button label="Cancel" variant="ghost" onClick={onClose} />
            <Button label="Admit" variant="primary" onClick={save} isDisabled={!canSave} />
          </HStack>
        </VStack>
      </Dialog>
      <RegisterPatientDialog isOpen={isRegOpen} onOpenChange={setIsRegOpen} onDone={id => pickPatient(id)} />
    </>
  );
}
