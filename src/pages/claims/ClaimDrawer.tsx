// One claim: next action for its stage, details, documents, NHCX and FHIR bundle, and its timeline.
import {useState} from 'react';
import {Drawer, DrawerHeader} from '@astryxdesign/core/Drawer';
import {Layout, LayoutContent} from '@astryxdesign/core/Layout';
import {MetadataList, MetadataListItem} from '@astryxdesign/core/MetadataList';
import {List, ListItem} from '@astryxdesign/core/List';
import {Heading} from '@astryxdesign/core/Heading';
import {Text} from '@astryxdesign/core/Text';
import {Token} from '@astryxdesign/core/Token';
import {Button} from '@astryxdesign/core/Button';
import {HStack} from '@astryxdesign/core/HStack';
import {VStack} from '@astryxdesign/core/VStack';
import {StackItem} from '@astryxdesign/core/Stack';
import {Card} from '@astryxdesign/core/Card';
import {Banner} from '@astryxdesign/core/Banner';
import {Divider} from '@astryxdesign/core/Divider';
import {CheckboxInput} from '@astryxdesign/core/CheckboxInput';
import {Switch} from '@astryxdesign/core/Switch';
import {CodeBlock} from '@astryxdesign/core/CodeBlock';
import {ProgressBar} from '@astryxdesign/core/ProgressBar';
import {NumberInput} from '@astryxdesign/core/NumberInput';
import {TextArea} from '@astryxdesign/core/TextArea';
import {TextInput} from '@astryxdesign/core/TextInput';
import {Selector} from '@astryxdesign/core/Selector';
import {FormLayout} from '@astryxdesign/core/FormLayout';
import {PatientLink} from '../../components/PatientLink';
import {useStore} from '../../store';
import type {Claim, HospitalState} from '../../lib/types';
import {billGross, fmtDay, fmtDayYear, fmtTime, inr, patientOf, payerColor, today, ymd} from '../../lib/util';
import {REASONS, admOf, fhirClaim, irdaiClock, pkgOf, prettyLog, stageColor} from './shared';

type Action = 'approve' | 'query' | 'reply' | 'enhance' | 'discharge' | 'final' | 'settle' | null;

export function ClaimDrawer({claimId, onClose}: {claimId: string | null; onClose: () => void}) {
  const {S, update, openPatient, notify, now} = useStore();
  const [action, setAction] = useState<Action>(null);
  const [amount, setAmount] = useState<number | null>(null);
  const [text, setText] = useState('');
  const [reason, setReason] = useState('None');
  const [utr, setUtr] = useState('');
  const [isFhirOpen, setIsFhirOpen] = useState(false);
  const c = claimId ? S.claims.find(x => x.id === claimId) : undefined;
  const close = (o: boolean) => {
    if (o) return;
    setAction(null);
    setIsFhirOpen(false);
    onClose();
  };
  if (!c) return <Drawer isOpen={false} onOpenChange={close} label="Claim">{null}</Drawer>;

  const p = patientOf(S, c.pid);
  const a = admOf(S, c);
  const pk = pkgOf(S, c);
  // A claim is filed only after discharge, against the final bill.
  const finalBill = S.bills.find(b => b.claim === c.id) || S.bills.find(b => b.kind === 'IPD' && b.ref === c.ip);
  const stillAdmitted = a?.status === 'Admitted';
  const canFile = !stillAdmitted && !!finalBill;
  const clock = irdaiClock(c, now);
  const docKeys = Object.keys(c.docs);
  const ready = docKeys.filter(k => c.docs[k]).length;

  const start = (x: Action) => {
    setAction(x);
    setText('');
    setReason('None');
    setUtr('UTR' + Math.floor(100000000 + Math.random() * 899999999));
    setAmount(x === 'approve' ? c.est : x === 'enhance' ? Math.round((c.approved || c.est) * 1.15 / 100) * 100 : x === 'final' || x === 'settle' ? c.approved || c.est : null);
  };

  /** Change the claim, append a log line, close the form. */
  const act = (message: string, logTxt: string, fn: (cl: Claim, d: HospitalState) => void) => {
    update(message, d => {
      const cl = d.claims.find(x => x.id === c.id);
      if (!cl) return;
      fn(cl, d);
      cl.log.push({t: Date.now(), txt: logTxt});
    });
    setAction(null);
  };

  const amt = Math.round(amount || 0);
  const submit = () => {
    switch (action) {
      case 'approve':
        return act(`Pre-auth approved for ${inr(amt)} on ${c.id}`, `Pre-auth approved for ${inr(amt)}`, cl => {
          cl.stage = 'Pre-auth approved';
          cl.approved = amt;
        });
      case 'query':
        return act(`Query recorded on ${c.id}`, `Query: ${text.trim()}`, cl => {
          cl.stage = 'Query raised';
          cl.query = text.trim();
        });
      case 'reply':
        return act(`Query answered on ${c.id}`, `Query answered: ${text.trim()}`, cl => {
          delete cl.query;
          if (!cl.approved) {
            cl.stage = 'Pre-auth sent';
            cl.preT = Date.now();
          } else if (stillAdmitted) {
            // A query during the stay goes back to the approved pre-auth; the claim is filed after discharge.
            cl.stage = 'Pre-auth approved';
          } else {
            cl.stage = 'Claim submitted';
            cl.sub = cl.sub || today();
          }
        });
      case 'enhance':
        return act(`Enhancement to ${inr(amt)} requested on ${c.id}`, `Enhancement requested to ${inr(amt)}${text.trim() ? ` (${text.trim()})` : ''}`, cl => {
          cl.est = amt;
        });
      case 'discharge':
        return act(`Discharge approval requested on ${c.id}`, 'Discharge approval requested', cl => {
          cl.stage = 'Discharge approval';
          cl.disT = Date.now();
          for (const k of Object.keys(cl.docs).slice(0, 8)) cl.docs[k] = true;
        });
      case 'final':
        return act(`Final approval ${inr(amt)} recorded, claim submitted`, `Final approval for ${inr(amt)}; claim submitted`, cl => {
          cl.approved = amt;
          cl.stage = 'Claim submitted';
          cl.sub = today();
        });
      case 'settle': {
        const ded = Math.max(0, (c.approved || c.est) - amt);
        const why = reason === 'None' ? '' : reason;
        const bill = S.bills.find(b => b.claim === c.id) || S.bills.find(b => b.kind === 'IPD' && b.pid === c.pid && (b.ref === c.ip || !b.ref));
        return act(
          `Settled ${inr(amt)}${bill ? ` and posted to ${bill.id}` : ''}`,
          `Settled ${inr(amt)}${ded ? `, deducted ${inr(ded)}${why ? ` (${why})` : ''}` : ''} · ${utr.trim()}`,
          (cl, d) => {
            cl.stage = 'Settled';
            cl.settled = amt;
            cl.ded = ded;
            cl.reason = ded ? why : '';
            cl.setDay = today();
            cl.utr = utr.trim();
            const b = bill && d.bills.find(x => x.id === bill.id);
            if (b) {
              b.pays.push({a: amt, m: 'Insurance', t: Date.now(), day: today()});
              b.cover = Math.max(0, (b.cover || 0) - amt);
            }
          },
        );
      }
    }
  };

  const toggleDoc = (k: string, v: boolean) =>
    update(`${k}: ${v ? 'ready' : 'marked missing'}`, d => {
      const cl = d.claims.find(x => x.id === c.id);
      if (cl) cl.docs[k] = v;
    });
  const toggleNhcx = (v: boolean) =>
    update(v ? `${c.id} will go via NHCX (simulated)` : `${c.id} back to the insurer portal`, d => {
      const cl = d.claims.find(x => x.id === c.id);
      if (!cl) return;
      cl.nhcx = v;
      cl.log.push({t: Date.now(), txt: v ? 'Routed via NHCX (simulated)' : 'Routed via insurer/TPA portal'});
    });

  const needsText = action === 'query' || action === 'reply';
  const needsAmount = action === 'approve' || action === 'enhance' || action === 'final' || action === 'settle';
  const overApproved = action === 'settle' && amt > (c.approved || c.est);
  const canSubmit = (!needsText || text.trim().length > 2) && (!needsAmount || amt > 0) && !overApproved && (action !== 'settle' || utr.trim().length > 3);
  const formTitle: Record<Exclude<Action, null>, string> = {
    approve: 'Record pre-auth approval',
    query: 'Record query from insurer',
    reply: 'Reply to query',
    enhance: 'Request enhancement',
    discharge: 'Request discharge approval',
    final: 'Record final approval',
    settle: 'Record settlement',
  };

  return (
    <Drawer isOpen onOpenChange={close} label={`Claim ${c.id}`} width={640}>
      <Layout
        header={
          <DrawerHeader
            title={`Claim ${c.id}`}
            subtitle={`${p.name} · ${pk?.name || c.pkg}`}
            endContent={<Token label={c.stage} color={stageColor(c.stage)} />}
            onOpenChange={close}
            hasDivider
          />
        }
        content={
          <LayoutContent>
            <VStack gap={6}>
              {c.stage === 'Query raised' && c.query ? <Banner status="warning" title="Query from insurer" description={c.query} collapsible={false} /> : null}
              {clock ? (
                <Banner
                  status={clock.isOver ? 'error' : 'info'}
                  title={
                    clock.isOver
                      ? `${c.stage === 'Pre-auth sent' ? 'Pre-auth' : 'Discharge approval'} waiting ${clock.text}, past the IRDAI ${clock.limitText} limit`
                      : `${clock.text} of the IRDAI ${clock.limitText} limit used`
                  }
                  description={clock.isOver ? 'Escalate to the TPA or insurer desk and note the delay in the log.' : undefined}
                  collapsible={false}
                />
              ) : null}

              <Card variant="muted">
                {action ? (
                  <VStack gap={4}>
                    <Heading level={3}>{formTitle[action]}</Heading>
                    <FormLayout>
                      {needsAmount ? (
                        <NumberInput
                          label={action === 'settle' ? 'Amount settled' : action === 'enhance' ? 'New estimate' : 'Approved amount'}
                          units="₹"
                          min={0}
                          value={amount}
                          onChange={setAmount}
                          hasAutoFocus
                          description={
                            action === 'settle'
                              ? `Approved ${inr(c.approved || c.est)}. Any shortfall is recorded as a deduction.`
                              : action === 'final' && finalBill
                                ? `Final bill ${finalBill.id}: ${inr(billGross(finalBill))} · estimate ${inr(c.est)}`
                                : `Estimate ${inr(c.est)}`
                          }
                          status={overApproved ? {type: 'error', message: 'More than the approved amount'} : undefined}
                        />
                      ) : null}
                      {action === 'settle' ? (
                        <>
                          <Selector label="Deduction reason" value={reason} onChange={setReason} options={[...REASONS, 'None']} />
                          <TextInput label="UTR / bank reference" value={utr} onChange={setUtr} />
                        </>
                      ) : null}
                      {needsText || action === 'enhance' ? (
                        <TextArea
                          label={action === 'query' ? 'Query text' : action === 'reply' ? 'Reply' : 'Reason for enhancement'}
                          isOptional={action === 'enhance'}
                          value={text}
                          onChange={setText}
                          rows={3}
                          hasAutoFocus={needsText}
                        />
                      ) : null}
                      {action === 'discharge' ? (
                        <Text color="secondary">Starts the 3-hour IRDAI clock and marks the discharge summary and final bill ready to send.</Text>
                      ) : null}
                    </FormLayout>
                    <HStack gap={2} hAlign="end">
                      <Button label="Cancel" variant="ghost" onClick={() => setAction(null)} />
                      <Button label="Save" variant="primary" onClick={submit} isDisabled={!canSubmit} />
                    </HStack>
                  </VStack>
                ) : (
                  <VStack gap={3}>
                    <Text type="label" color="secondary">
                      Next step
                    </Text>
                    <HStack gap={2} wrap="wrap">
                      {c.stage === 'Pre-auth sent' ? (
                        <>
                          <Button label="Record approval" variant="primary" onClick={() => start('approve')} />
                          <Button label="Record query" onClick={() => start('query')} />
                        </>
                      ) : null}
                      {c.stage === 'Query raised' ? <Button label="Reply to query" variant="primary" onClick={() => start('reply')} /> : null}
                      {c.stage === 'Pre-auth approved' ? (
                        <>
                          <Button label="Request discharge approval" variant="primary" onClick={() => start('discharge')} />
                          <Button label="Request enhancement" onClick={() => start('enhance')} />
                        </>
                      ) : null}
                      {c.stage === 'Discharge approval' ? (
                        <Button label="Record final approval" variant="primary" onClick={() => start('final')} isDisabled={!canFile} />
                      ) : null}
                      {c.stage === 'Discharge approval' && !canFile ? (
                        <Text type="supporting" color="secondary">
                          {stillAdmitted
                            ? 'The patient is still admitted. Discharge from Wards & IPD first: that raises the final bill the claim is filed against.'
                            : 'No final bill found for this admission yet.'}
                        </Text>
                      ) : null}
                      {c.stage === 'Claim submitted' ? (
                        <>
                          <Button label="Record settlement" variant="primary" onClick={() => start('settle')} />
                          <Button label="Record query" onClick={() => start('query')} />
                        </>
                      ) : null}
                      {c.stage === 'Settled' ? (
                        <Text>
                          Settled {inr(c.settled || 0)} on {fmtDayYear(c.setDay)}
                          {c.ded ? ` with ${inr(c.ded)} deducted` : ' in full'}.
                        </Text>
                      ) : null}
                    </HStack>
                  </VStack>
                )}
              </Card>

              <MetadataList columns="multi">
                <MetadataListItem label="Patient">
                  <VStack gap={0.5} hAlign="start">
                    <PatientLink id={p.id} name={p.name} />
                    <Text type="supporting" color="secondary">
                      {p.id}
                      {p.abha ? ` · ABHA ${p.abha}` : ''}
                    </Text>
                  </VStack>
                </MetadataListItem>
                <MetadataListItem label="IP no.">{c.ip}</MetadataListItem>
                <MetadataListItem label="Bed">{a ? (a.status === 'Admitted' ? a.bed : `Discharged ${fmtDay(a.dis)}`) : '—'}</MetadataListItem>
                <MetadataListItem label="Diagnosis">{a?.dx || '—'}</MetadataListItem>
                <MetadataListItem label="Admitted">{fmtDayYear(a?.adm)}</MetadataListItem>
                <MetadataListItem label="Scheme">
                  <Token label={c.scheme} size="sm" color={payerColor(c.scheme)} />
                </MetadataListItem>
                <MetadataListItem label="Payer">{c.payer}</MetadataListItem>
                <MetadataListItem label="TPA">{c.tpa}</MetadataListItem>
                <MetadataListItem label="Member ID">{c.member || '—'}</MetadataListItem>
                <MetadataListItem label="Package">{pk ? `${pk.code} · ${pk.name} · ${inr(pk.rate)}${pk.days > 1 ? ` for ${pk.days} days` : ' a day'}` : c.pkg}</MetadataListItem>
                <MetadataListItem label="Estimate">{inr(c.est)}</MetadataListItem>
                <MetadataListItem label="Approved">{c.approved ? inr(c.approved) : 'Awaiting'}</MetadataListItem>
                {c.sub ? <MetadataListItem label="Submitted">{fmtDayYear(c.sub)}</MetadataListItem> : null}
                {c.stage === 'Settled' ? (
                  <>
                    <MetadataListItem label="Settled">{`${inr(c.settled || 0)} on ${fmtDay(c.setDay)}`}</MetadataListItem>
                    <MetadataListItem label="Deduction">{c.ded ? `${inr(c.ded)} · ${c.reason || 'No reason given'}` : 'None'}</MetadataListItem>
                    <MetadataListItem label="UTR">{c.utr || '—'}</MetadataListItem>
                  </>
                ) : null}
              </MetadataList>

              <Divider />

              <VStack gap={3}>
                <HStack gap={2} vAlign="center">
                  <StackItem size="fill">
                    <Heading level={3}>Documents</Heading>
                  </StackItem>
                  <Text type="supporting" color="secondary" hasTabularNumbers>
                    {ready} of {docKeys.length} documents ready
                  </Text>
                </HStack>
                <ProgressBar label="Documents ready" isLabelHidden value={ready} max={docKeys.length || 1} variant={ready === docKeys.length ? 'success' : 'accent'} />
                <VStack gap={2}>
                  {docKeys.map(k => (
                    <CheckboxInput key={k} label={k} value={!!c.docs[k]} onChange={v => toggleDoc(k, v)} />
                  ))}
                </VStack>
              </VStack>

              <Divider />

              <VStack gap={3}>
                <Heading level={3}>Exchange</Heading>
                <Switch
                  label="Send via National Health Claims Exchange (simulated)"
                  description="NHCX carries the claim as a FHIR bundle to the payer. Nothing leaves this demo."
                  value={c.nhcx}
                  onChange={toggleNhcx}
                />
                <HStack gap={2}>
                  <Button label={isFhirOpen ? 'Hide FHIR claim bundle' : 'View FHIR claim bundle'} onClick={() => setIsFhirOpen(o => !o)} />
                </HStack>
                {isFhirOpen ? (
                  <CodeBlock
                    code={fhirClaim(S, c)}
                    language="json"
                    title={`Claim-${c.id}.json`}
                    width="100%"
                    maxHeight={360}
                    onCopy={() => notify('FHIR claim copied')}
                  />
                ) : null}
              </VStack>

              <Divider />

              <VStack gap={2}>
                <Heading level={3}>Timeline</Heading>
                {c.log.length ? (
                  <List hasDividers density="compact">
                    {[...c.log]
                      .sort((x, y) => y.t - x.t)
                      .map((e, i) => (
                        <ListItem
                          key={i}
                          label={<Text>{prettyLog(e.txt)}</Text>}
                          description={`${fmtDay(ymd(new Date(e.t)))}, ${fmtTime(e.t)}`}
                        />
                      ))}
                  </List>
                ) : (
                  <Text color="secondary">No activity yet</Text>
                )}
              </VStack>
            </VStack>
          </LayoutContent>
        }
      />
    </Drawer>
  );
}
