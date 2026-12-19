// IPD case drawer: running bill, charges, nursing notes, bed transfer and discharge for one admission.
import {useState, type ComponentProps} from 'react';
import {Drawer, DrawerHeader} from '@astryxdesign/core/Drawer';
import {Layout, LayoutContent} from '@astryxdesign/core/Layout';
import {TabList, Tab} from '@astryxdesign/core/TabList';
import {MetadataList, MetadataListItem} from '@astryxdesign/core/MetadataList';
import {Table} from '@astryxdesign/core/Table';
import {FormLayout} from '@astryxdesign/core/FormLayout';
import {Selector} from '@astryxdesign/core/Selector';
import {TextInput} from '@astryxdesign/core/TextInput';
import {NumberInput} from '@astryxdesign/core/NumberInput';
import {TextArea} from '@astryxdesign/core/TextArea';
import {DateInput} from '@astryxdesign/core/DateInput';
import {Button} from '@astryxdesign/core/Button';
import {Banner} from '@astryxdesign/core/Banner';
import {Card} from '@astryxdesign/core/Card';
import {Divider} from '@astryxdesign/core/Divider';
import {Heading} from '@astryxdesign/core/Heading';
import {Text} from '@astryxdesign/core/Text';
import {Token} from '@astryxdesign/core/Token';
import {EmptyState} from '@astryxdesign/core/EmptyState';
import {HStack} from '@astryxdesign/core/HStack';
import {VStack} from '@astryxdesign/core/VStack';
import {StackItem} from '@astryxdesign/core/Stack';
import {nextId, useStore} from '../../store';
import type {Admission, Bill} from '../../lib/types';
import {
  addDays, admissionLines, bedFitsSex, bedIds, claimOf, doctorOf, fmtDay, fmtTime, inr, lineTotal, occupiedBeds, patientOf, payerColor, payerLabel,
  stayDays, sum, today, wardOfBed, ymd,
} from '../../lib/util';
import {CONDITIONS, dayOfStay, packageOf, runningBill, stageColor} from './common';
import {ADMIN} from '../../store';

type IsoDay = NonNullable<ComponentProps<typeof DateInput>['value']>;

export function CaseDrawer({admId, onClose, onDischarged}: {admId: string | null; onClose: () => void; onDischarged: (id: string) => void}) {
  const {S} = useStore();
  const a = admId ? S.adms.find(x => x.id === admId && x.status === 'Admitted') : undefined;
  const close = (o: boolean) => !o && onClose();
  const name = a ? patientOf(S, a.pid).name : '';
  return (
    <Drawer isOpen={!!a} onOpenChange={close} label={a ? `IPD case, ${name}` : 'IPD case'} width={640}>
      {a ? <CaseBody key={a.id} a={a} onClose={onClose} onDischarged={onDischarged} /> : null}
    </Drawer>
  );
}

function SumRow({label, value, isStrong}: {label: string; value: string; isStrong?: boolean}) {
  return (
    <HStack gap={2} vAlign="center">
      <StackItem size="fill">
        <Text weight={isStrong ? 'semibold' : 'normal'} color={isStrong ? 'primary' : 'secondary'}>
          {label}
        </Text>
      </StackItem>
      <Text weight={isStrong ? 'semibold' : 'normal'} hasTabularNumbers>
        {value}
      </Text>
    </HStack>
  );
}

function CaseBody({a, onClose, onDischarged}: {a: Admission; onClose: () => void; onDischarged: (id: string) => void}) {
  const {S, openPatient, role} = useStore();
  const [tab, setTab] = useState('bill');
  // Discharge raises the final bill: the consultant, the front desk or the billing desk do it, not nursing.
  const canDischarge = [ADMIN, 'Doctor', 'Front desk', 'Billing & TPA desk'].includes(role);
  const p = patientOf(S, a.pid);
  const ward = wardOfBed(S, a.bed);
  const doctor = doctorOf(S, a.doc);
  const claim = claimOf(S, a.claim);
  const pk = packageOf(S, a);
  const close = (o: boolean) => !o && onClose();

  return (
    <Layout
      header={
        <DrawerHeader
          title={p.name}
          subtitle={`${a.id} · bed ${a.bed} · ${ward?.name ?? ''} · ${p.age} y ${p.sex}`}
          onOpenChange={close}
          hasDivider
          endContent={<Button label="Profile" size="sm" variant="ghost" onClick={() => openPatient(p.id)} />}
        />
      }
      content={
        <LayoutContent>
          <VStack gap={5}>
            <HStack gap={2} wrap="wrap" vAlign="center">
              <Token label={`Day ${dayOfStay(a)}`} size="sm" />
              <Token label={payerLabel(p)} size="sm" color={payerColor(a.payer)} />
              {claim ? <Token label={claim.stage} size="sm" color={stageColor(claim.stage)} /> : a.payer !== 'Cash' ? <Token label="No pre-auth" size="sm" color="orange" /> : null}
              {p.abha ? <Token label="ABHA linked" size="sm" color="green" /> : null}
            </HStack>
            <MetadataList columns="multi">
              <MetadataListItem label="Consultant">{doctor ? `${doctor.name}, ${doctor.dept}` : '—'}</MetadataListItem>
              <MetadataListItem label="Admitted">{`${fmtDay(a.adm)}, ${fmtTime(a.admT)}`}</MetadataListItem>
              <MetadataListItem label="Diagnosis">{a.dx}</MetadataListItem>
              {claim ? (
                <MetadataListItem label="Claim">{`${claim.id} · ${claim.tpa}${claim.query ? ` · query: ${claim.query}` : ''}`}</MetadataListItem>
              ) : null}
              {pk ? <MetadataListItem label="Package">{`${pk.name} · ${pk.days} day${pk.days > 1 ? 's' : ''}`}</MetadataListItem> : null}
            </MetadataList>

            <TabList value={tab} onChange={setTab} hasDivider overflow="scroll">
              <Tab value="bill" label="Running bill" />
              <Tab value="charge" label="Add charge" />
              <Tab value="notes" label="Nursing notes" />
              <Tab value="transfer" label="Transfer" />
              {canDischarge ? <Tab value="discharge" label="Discharge" /> : null}
            </TabList>

            {tab === 'bill' ? <BillTab a={a} /> : null}
            {tab === 'charge' ? <ChargeTab a={a} /> : null}
            {tab === 'notes' ? <NotesTab a={a} /> : null}
            {tab === 'transfer' ? <TransferTab a={a} /> : null}
            {tab === 'discharge' && canDischarge ? <DischargeTab a={a} onDischarged={onDischarged} /> : null}
          </VStack>
        </LayoutContent>
      }
    />
  );
}

function BillSummary({a}: {a: Admission}) {
  const {S} = useStore();
  const b = runningBill(S, a);
  const c = b.claim;
  const pkgName = c ? S.packages.find(p => p.code === c.pkg)?.name : undefined;
  const coverLabel =
    a.payer === 'PM-JAY'
      ? `PM-JAY package${pkgName ? ` · ${pkgName}` : ''}`
      : a.payer === 'Insurance'
        ? c
          ? c.approved
            ? `Insurer cover (approved ${inr(c.approved)} of est. ${inr(c.est)})`
            : `Insurer cover (pre-auth pending, est. ${inr(c.est)})`
          : 'Insurer cover (no pre-auth yet)'
        : '';
  return (
    <Card variant="muted" padding={4}>
      <VStack gap={2}>
        <SumRow label={`Gross bill${b.gst ? ` (incl. GST ${inr(b.gst)})` : ''}`} value={inr(b.gross)} />
        {a.payer !== 'Cash' ? <SumRow label={coverLabel} value={`− ${inr(b.cover)}`} /> : null}
        {b.writeOff ? <SumRow label="Above package, not chargeable to patient" value={`− ${inr(b.writeOff)}`} /> : null}
        <SumRow label={`Deposits received (${a.deps.length})`} value={`− ${inr(b.deps)}`} />
        <Divider />
        <SumRow label={b.balance >= 0 ? 'Patient balance' : 'Refund due to patient'} value={inr(Math.abs(b.balance))} isStrong />
      </VStack>
    </Card>
  );
}

function BillTab({a}: {a: Admission}) {
  const {S} = useStore();
  const b = runningBill(S, a);
  const c = b.claim;
  const rows = b.lines.map((l, i) => ({...l, id: String(i)}));
  const over = a.payer === 'Insurance' && c?.approved ? b.gross - c.approved : 0;
  return (
    <VStack gap={4}>
      <Table
        idKey="id"
        density="compact"
        data={rows}
        columns={[
          {key: 'd', header: 'Item'},
          {key: 'q', header: 'Qty', align: 'end'},
          {key: 'r', header: 'Rate', align: 'end', renderCell: l => inr(l.r)},
          {key: 'g', header: 'GST', align: 'end', renderCell: l => (l.g ? `${l.g}%` : 'Exempt')},
          {key: 'amt', header: 'Amount', align: 'end', renderCell: l => <Text hasTabularNumbers>{inr(lineTotal(l.q, l.r, l.g))}</Text>},
        ]}
      />
      <BillSummary a={a} />
      {over > 0 ? (
        <Banner
          status="warning"
          title={`Bill is ${inr(over)} above the approved amount`}
          description="Send an enhancement request to the TPA from Insurance & claims before discharge."
          collapsible={false}
        />
      ) : null}
    </VStack>
  );
}

function ChargeTab({a}: {a: Admission}) {
  const {S, update} = useStore();
  const [code, setCode] = useState<string | null>(null);
  const [qty, setQty] = useState<number | null>(1);
  const item = S.tariff.find(t => t.code === code);
  const p = patientOf(S, a.pid);
  const day = today();
  const todays = a.charges.map((c, i) => ({...c, id: String(i)})).filter(c => c.day === day).reverse();

  const add = () => {
    if (!item || !qty) return;
    update(`Added ${item.name} × ${qty} to ${p.name}'s bill`, d => {
      const x = d.adms.find(y => y.id === a.id);
      x?.charges.push({day: today(), code: item.code, d: item.name, q: qty, r: item.rate});
    });
    setCode(null);
    setQty(1);
  };

  return (
    <VStack gap={5}>
      <FormLayout>
        <HStack gap={3} wrap="wrap" vAlign="end">
          <StackItem size="fill">
            <Selector
              label="Tariff item"
              hasSearch
              width="100%"
              placeholder="Search services"
              value={code ?? undefined}
              onChange={v => v && setCode(v)}
              options={S.tariff.map(t => ({value: t.code, label: t.name, description: `${t.code} · ${inr(t.rate)}`}))}
            />
          </StackItem>
          <NumberInput label="Quantity" width={120} value={qty} onChange={setQty} min={1} max={99} isIntegerOnly />
        </HStack>
        <HStack gap={2} vAlign="center" wrap="wrap">
          <StackItem size="fill">
            <Text color="secondary" hasTabularNumbers>
              {item && qty ? `${qty} × ${inr(item.rate)} = ${inr(qty * item.rate)} · posted to ${fmtDay(day)}` : 'Choose a service to post to the running bill'}
            </Text>
          </StackItem>
          <Button label="Add to bill" variant="primary" onClick={add} isDisabled={!item || !qty} />
        </HStack>
      </FormLayout>
      <VStack gap={2}>
        <Heading level={3}>Posted today</Heading>
        <Table
          idKey="id"
          density="compact"
          data={todays}
          emptyState={<Text color="secondary">Nothing posted today yet</Text>}
          columns={[
            {key: 'd', header: 'Item'},
            {key: 'q', header: 'Qty', align: 'end'},
            {key: 'amt', header: 'Amount', align: 'end', renderCell: c => inr(c.q * c.r)},
          ]}
        />
      </VStack>
    </VStack>
  );
}

function NotesTab({a}: {a: Admission}) {
  const {S, update, me} = useStore();
  const [txt, setTxt] = useState('');
  // Notes are always signed by the person signed in.
  const by = me.name;
  const p = patientOf(S, a.pid);
  const notes = [...a.notes].sort((x, y) => y.t - x.t);

  const add = () => {
    update(`Nursing note added for ${p.name}`, d => {
      d.adms.find(y => y.id === a.id)?.notes.push({t: Date.now(), by, txt: txt.trim()});
    });
    setTxt('');
  };

  return (
    <VStack gap={5}>
      <FormLayout>
        <TextArea label="New note" placeholder="Vitals, intake/output, medication given, patient complaints" value={txt} onChange={setTxt} rows={3} />
        <HStack gap={3} wrap="wrap" vAlign="end">
          <Text type="supporting" color="secondary">{`Signed as ${by}`}</Text>
          <StackItem size="fill">
            <HStack hAlign="end">
              <Button label="Add note" variant="primary" onClick={add} isDisabled={txt.trim().length < 3} />
            </HStack>
          </StackItem>
        </HStack>
      </FormLayout>
      {notes.length ? (
        <VStack gap={3}>
          {notes.map((n, i) => (
            <VStack key={n.t + ':' + i} gap={3}>
              {i ? <Divider /> : null}
              <VStack gap={1}>
                <Text>{n.txt}</Text>
                <Text type="supporting" color="secondary">{`${n.by} · ${fmtDay(ymd(new Date(n.t)))}, ${fmtTime(n.t)}`}</Text>
              </VStack>
            </VStack>
          ))}
        </VStack>
      ) : (
        <EmptyState title="No nursing notes" description="Notes recorded on rounds appear here, newest first." isCompact />
      )}
    </VStack>
  );
}

function TransferTab({a}: {a: Admission}) {
  const {S, update, me} = useStore();
  const [bed, setBed] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const p = patientOf(S, a.pid);
  const occ = occupiedBeds(S);
  const free = bedIds(S).filter(b => !occ.has(b));
  const from = wardOfBed(S, a.bed);
  const to = bed ? wardOfBed(S, bed) : undefined;

  const move = () => {
    if (!bed) return;
    update(`Moved ${p.name} from ${a.bed} to ${bed}`, d => {
      const x = d.adms.find(y => y.id === a.id);
      if (!x) return;
      x.notes.push({t: Date.now(), by: me.name, txt: `Transferred from ${x.bed} to ${bed}${reason.trim() ? `: ${reason.trim()}` : ''}`});
      x.bed = bed;
      const w = wardOfBed(d, bed);
      if (w) x.rate = w.rate;
    });
    setBed(null);
    setReason('');
  };

  return (
    <VStack gap={4}>
      <Text color="secondary">{`Currently in ${a.bed}, ${from?.name ?? ''} at ${inr(from?.rate ?? 0)} per day.`}</Text>
      <FormLayout>
        <Selector
          label="Move to bed"
          hasSearch
          placeholder={free.length ? 'Choose a free bed' : 'No free beds'}
          value={bed ?? undefined}
          onChange={v => v && setBed(v)}
          options={S.wards
            .map(w => ({
              type: 'section' as const,
              title: `${w.name} · ${inr(w.rate)}/day`,
              options: free.filter(b => b.startsWith(w.id + '-') && bedFitsSex(b, p.sex)).map(b => ({value: b, label: b})),
            }))
            .filter(s => s.options.length)}
        />
        <TextInput label="Reason" placeholder="e.g. Stepped down from ICU, patient request" value={reason} onChange={setReason} isOptional />
      </FormLayout>
      {to && from && to.id !== from.id ? (
        <Banner
          status="info"
          title={`Room rent changes to ${inr(to.rate)} per day`}
          description="This demo bills the whole stay at the current ward's rate."
          collapsible={false}
        />
      ) : null}
      <HStack hAlign="end">
        <Button label="Transfer patient" variant="primary" onClick={move} isDisabled={!bed} />
      </HStack>
    </VStack>
  );
}

function DischargeTab({a, onDischarged}: {a: Admission; onDischarged: (id: string) => void}) {
  const {S, update, me, role} = useStore();
  const p = patientOf(S, a.pid);
  const doctor = doctorOf(S, a.doc);
  const claim = claimOf(S, a.claim);
  const b = runningBill(S, a);
  const [finalDx, setFinalDx] = useState(a.dx);
  // Only facts the system knows are filled in; the clinician writes the treatment, response and advice.
  const opening = `Admitted on ${fmtDay(a.adm)} under ${doctor?.name ?? 'the consultant'} with ${a.dx}. Stay of ${stayDays(a)} day${stayDays(a) > 1 ? 's' : ''}.`;
  const [course, setCourse] = useState(opening + ' ');
  const [condition, setCondition] = useState<string | null>(null);
  const [advice, setAdvice] = useState('');
  const courseWritten = course.trim().length >= opening.length + 20;
  const [followUp, setFollowUp] = useState<IsoDay | undefined>(addDays(today(), 7) as IsoDay);
  const moves = claim && (claim.stage === 'Pre-auth approved' || claim.stage === 'Query raised');

  const discharge = () => {
    update(`Discharged ${p.name} from ${a.bed} · final bill raised`, d => {
      const x = d.adms.find(y => y.id === a.id);
      if (!x) return;
      const t = Date.now();
      const day = today();
      x.status = 'Discharged';
      x.dis = day;
      x.summary = {finalDx: finalDx.trim() || x.dx, course: course.trim(), condition: condition ?? '', advice: advice.trim(), followUp: followUp ?? '', by: me.name, byRole: role};
      const lines = admissionLines(d, x);
      const gross = sum(lines.map(l => lineTotal(l.q, l.r, l.g)));
      const c = x.claim ? d.claims.find(y => y.id === x.claim) : undefined;
      const pkg = c ? c.approved || c.est : gross;
      const cover = x.payer === 'PM-JAY' ? Math.min(gross, pkg) : x.payer === 'Insurance' && c ? Math.min(gross, c.approved || c.est) : 0;
      // Under PM-JAY the amount above the package is written off on the bill, not charged to the patient.
      const writeOff = x.payer === 'PM-JAY' ? Math.max(0, Math.round(gross - pkg)) : 0;
      const bill: Bill = {
        id: nextId(d, 'bn', 'B'), day, t, kind: 'IPD', pid: x.pid, disc: writeOff, cover: Math.round(cover), ref: x.id,
        items: lines.map(l => ({d: l.d, q: l.q, r: l.r, g: l.g})),
        // Deposits move onto the final bill as its payments, so they are not counted twice.
        pays: x.deps.map(dep => ({...dep})),
      };
      if (x.claim) bill.claim = x.claim;
      x.deps = [];
      d.bills.unshift(bill);
      if (c) {
        c.docs['Discharge summary'] = true;
        c.docs['Final bill & receipts'] = true;
        if (c.stage === 'Pre-auth approved' || c.stage === 'Query raised') {
          c.stage = 'Discharge approval';
          c.disT = t;
          c.log.push({t, txt: 'Discharge approval requested with final bill ' + Math.round(gross)});
        }
      }
    });
    onDischarged(a.id);
  };

  return (
    <VStack gap={4}>
      <FormLayout>
        <TextInput label="Final diagnosis" value={finalDx} onChange={setFinalDx} />
        <TextArea
          label="Course in hospital"
          description="Add the treatment given, procedures and response. Nothing here is written for you."
          value={course}
          onChange={setCourse}
          rows={4}
        />
        <Selector label="Condition at discharge" placeholder="Choose the condition" value={condition ?? undefined} onChange={v => v && setCondition(v)} options={CONDITIONS} />
        <TextArea
          label="Advice on discharge"
          placeholder="Medicines to continue, diet, activity, warning signs to return for"
          value={advice}
          onChange={setAdvice}
          rows={3}
        />
        <DateInput label="Follow-up" value={followUp} onChange={setFollowUp} min={today() as IsoDay} hasClear isOptional />
      </FormLayout>
      <BillSummary a={a} />
      {moves ? (
        <Banner
          status="info"
          title={`Claim ${claim.id} moves to discharge approval`}
          description={claim.scheme === 'PM-JAY' ? `${claim.payer} · sent for discharge approval.` : `${claim.payer} · the IRDAI 3-hour discharge clock starts now.`}
          collapsible={false}
        />
      ) : claim?.stage === 'Pre-auth sent' ? (
        <Banner status="warning" title="Pre-auth is not approved yet" description="The claim stays at pre-auth sent; cover on the bill uses the estimate." collapsible={false} />
      ) : null}
      {b.balance > 0 ? (
        <Text color="secondary">{`${inr(b.balance)} is collected from the patient at the billing counter after discharge.`}</Text>
      ) : b.balance < 0 ? (
        <Banner
          status="warning"
          title={`Refund ${inr(-b.balance)} to the patient`}
          description="Deposits are more than the final bill. The bill will show the refund due; record it at the billing counter when paid back."
          collapsible={false}
        />
      ) : null}
      <HStack gap={3} hAlign="end" vAlign="center">
        {!courseWritten || !condition || advice.trim().length < 5 ? (
          <Text type="supporting" color="secondary">
            Write the course in hospital, choose the condition and add advice to discharge.
          </Text>
        ) : null}
        <Button
          label="Discharge and raise final bill"
          variant="primary"
          onClick={discharge}
          isDisabled={finalDx.trim().length < 2 || !courseWritten || !condition || advice.trim().length < 5}
        />
      </HStack>
    </VStack>
  );
}
