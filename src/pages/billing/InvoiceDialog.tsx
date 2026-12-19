// Tax invoice for one bill, with payment collection, copy and a simulated WhatsApp send.
import {useState} from 'react';
import {Dialog, DialogHeader} from '@astryxdesign/core/Dialog';
import {Table} from '@astryxdesign/core/Table';
import {Heading} from '@astryxdesign/core/Heading';
import {Text} from '@astryxdesign/core/Text';
import {Token} from '@astryxdesign/core/Token';
import {Button} from '@astryxdesign/core/Button';
import {HStack} from '@astryxdesign/core/HStack';
import {VStack} from '@astryxdesign/core/VStack';
import {StackItem} from '@astryxdesign/core/Stack';
import {Divider} from '@astryxdesign/core/Divider';
import {Banner} from '@astryxdesign/core/Banner';
import {NumberInput} from '@astryxdesign/core/NumberInput';
import {FormLayout} from '@astryxdesign/core/FormLayout';
import {SegmentedControl, SegmentedControlItem} from '@astryxdesign/core/SegmentedControl';
import {useStore} from '../../store';
import type {Bill, PayMode} from '../../lib/types';
import {
  ageSex, billDue, billGross, billGst, billPaid, billRefund, billTaxable, claimOf, fmtDay, fmtDayYear, fmtTime, inr, lineTotal, patientOf, payerLabel, today,
} from '../../lib/util';
import {BillStatusToken, MODES, inr2, invoiceText, kindColor, modeColor} from './shared';
import {printDialogOf} from '../../lib/print';

function TotalRow({label, value, isStrong}: {label: string; value: string; isStrong?: boolean}) {
  return (
    <HStack gap={4} hAlign="between">
      <Text color={isStrong ? 'primary' : 'secondary'} weight={isStrong ? 'semibold' : undefined}>
        {label}
      </Text>
      <Text hasTabularNumbers weight={isStrong ? 'semibold' : undefined}>
        {value}
      </Text>
    </HStack>
  );
}

export function InvoiceDialog({billId, onClose}: {billId: string | null; onClose: () => void}) {
  const {S, update, notify} = useStore();
  const [isCollectOpen, setIsCollectOpen] = useState(false);
  const [isRefund, setIsRefund] = useState(false);
  const [amount, setAmount] = useState<number | null>(null);
  const [mode, setMode] = useState<PayMode>('UPI');
  const b = billId ? S.bills.find(x => x.id === billId) : undefined;
  if (!b) return <Dialog isOpen={false} onOpenChange={onClose}>{null}</Dialog>;

  const p = patientOf(S, b.pid);
  const gst = billGst(b);
  const due = billDue(b);
  const refund = billRefund(b);
  const limit = isRefund ? refund : due;
  const claim = claimOf(S, b.claim);
  const rows = b.items.map((x, i) => ({...x, id: String(i + 1), taxable: x.q * x.r, gstAmt: (x.q * x.r * x.g) / 100, total: lineTotal(x.q, x.r, x.g)}));

  const openCollect = (refunding: boolean) => {
    setIsRefund(refunding);
    setAmount(refunding ? refund : due);
    setMode(refunding ? 'Cash' : 'UPI');
    setIsCollectOpen(true);
  };
  const collect = () => {
    const a = Math.round(amount || 0);
    update(isRefund ? `Refunded ${inr(a)} by ${mode} on ${b.id}` : `Collected ${inr(a)} by ${mode} on ${b.id}`, d => {
      const bill = d.bills.find(x => x.id === b.id);
      bill?.pays.push(isRefund ? {a: -a, m: mode, t: Date.now(), day: today(), refund: true} : {a, m: mode, t: Date.now(), day: today()});
    });
    setIsCollectOpen(false);
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(invoiceText(S, b));
      notify(`Invoice ${b.id} copied as text`);
    } catch {
      notify('Copy is blocked in this browser');
    }
  };
  const tooMuch = (amount || 0) > limit;

  return (
    <>
      <Dialog isOpen onOpenChange={o => !o && onClose()} width={820} maxHeight="90dvh">
        <VStack gap={5}>
          <DialogHeader
            title={gst > 0 ? 'Tax invoice' : 'Bill of supply'}
            subtitle={`${b.id} · ${b.kind} · ${fmtDayYear(b.day)}, ${fmtTime(b.t)}`}
            endContent={<BillStatusToken bill={b} />}
            onOpenChange={o => !o && onClose()}
            hasDivider
          />

          <HStack gap={6} wrap="wrap" vAlign="start">
            <StackItem size="fill">
              <VStack gap={1}>
                <Heading level={3}>{S.hosp.name}</Heading>
                <Text type="supporting" color="secondary">
                  {S.hosp.tag}
                </Text>
                <Text type="supporting" color="secondary">
                  {S.hosp.addr} · {S.hosp.phone}
                </Text>
                <Text type="supporting" hasTabularNumbers>
                  GSTIN {S.hosp.gstin} · HFR {S.hosp.hfr}
                </Text>
              </VStack>
            </StackItem>
            <StackItem size="fill">
              <VStack gap={1}>
                <Text type="label" color="secondary">
                  Billed to
                </Text>
                <Text weight="semibold">{p.name}</Text>
                <Text type="supporting" color="secondary">
                  {p.id} · {ageSex(p)} · {p.phone}
                </Text>
                <Text type="supporting" color="secondary">
                  Payer: {payerLabel(p)}
                  {p.policy ? ` · Policy ${p.policy}` : ''}
                  {p.pmjay ? ` · PM-JAY ${p.pmjay}` : ''}
                </Text>
                {claim ? (
                  <Text type="supporting" color="secondary">
                    Claim {claim.id} · {claim.stage}
                  </Text>
                ) : null}
              </VStack>
            </StackItem>
          </HStack>

          <Table
            idKey="id"
            density="compact"
            data={rows}
            columns={[
              {key: 'id', header: '#'},
              {key: 'd', header: 'Description'},
              {key: 'q', header: 'Qty', align: 'end'},
              {key: 'r', header: 'Rate', align: 'end', renderCell: x => <Text hasTabularNumbers>{inr2(x.r)}</Text>},
              {key: 'taxable', header: 'Taxable', align: 'end', renderCell: x => <Text hasTabularNumbers>{inr2(x.taxable)}</Text>},
              {key: 'g', header: 'GST %', align: 'end', renderCell: x => (x.g ? `${x.g}%` : 'Exempt')},
              {key: 'gstAmt', header: 'GST ₹', align: 'end', renderCell: x => <Text hasTabularNumbers>{inr2(x.gstAmt)}</Text>},
              {key: 'total', header: 'Total', align: 'end', renderCell: x => <Text hasTabularNumbers weight="medium">{inr2(x.total)}</Text>},
            ]}
          />

          <HStack gap={6} wrap="wrap" vAlign="start">
            <StackItem size="fill">
              <VStack gap={3}>
                <Text type="label" color="secondary">
                  Payments
                </Text>
                {b.pays.length ? (
                  b.pays.map((x, i) => (
                    <HStack key={i} gap={2} vAlign="center">
                      <Token label={x.refund ? `Refund · ${x.m}` : x.m} size="sm" color={x.refund ? 'orange' : modeColor(x.m)} />
                      <StackItem size="fill">
                        <Text type="supporting" color="secondary">
                          {fmtDay(x.day)}, {fmtTime(x.t)}
                        </Text>
                      </StackItem>
                      <Text hasTabularNumbers>{inr2(x.a)}</Text>
                    </HStack>
                  ))
                ) : (
                  <Text color="secondary">No payment received yet</Text>
                )}
                <Text type="supporting" color="secondary">
                  Healthcare services by a clinical establishment are GST-exempt (SAC 9993). Room rent above ₹5,000 a day
                  (non-ICU) is taxed at 5%; medicines at 5%.
                </Text>
              </VStack>
            </StackItem>
            <StackItem size="fill">
              <VStack gap={2}>
                <TotalRow label="Taxable value" value={inr2(billTaxable(b))} />
                {gst > 0 ? (
                  <>
                    <TotalRow label="CGST" value={inr2(gst / 2)} />
                    <TotalRow label="SGST" value={inr2(gst / 2)} />
                  </>
                ) : (
                  <TotalRow label="GST" value={inr2(0)} />
                )}
                {b.disc ? <TotalRow label="Discount" value={`−${inr2(b.disc)}`} /> : null}
                <Divider />
                <TotalRow label="Invoice total" value={inr2(billGross(b))} isStrong />
                {b.cover ? <TotalRow label={p.payer === 'PM-JAY' ? 'PM-JAY cover' : 'Insurer cover'} value={`−${inr2(b.cover)}`} /> : null}
                <TotalRow label="Paid (net of refunds)" value={`−${inr2(billPaid(b))}`} />
                <Divider />
                {refund > 0 ? <TotalRow label="Refund due to patient" value={inr(refund)} isStrong /> : <TotalRow label="Balance due" value={inr(due)} isStrong />}
              </VStack>
            </StackItem>
          </HStack>

          <HStack gap={2} wrap="wrap" vAlign="center">
            <Token label={b.kind} size="sm" color={kindColor(b.kind)} />
            <StackItem size="fill">
              <Text type="supporting" color="secondary">
                WhatsApp sending is simulated in this demo.
              </Text>
            </StackItem>
            <Button label="Print" onClick={e => printDialogOf(e.currentTarget as Element, `${b.id} · ${p.name}`)} />
            <Button label="Copy as text" onClick={copy} />
            <Button label="Send on WhatsApp" onClick={() => notify(`Invoice ${b.id} sent to ${p.phone} on WhatsApp (simulated)`)} />
            {due > 0 ? <Button label="Collect payment" variant="primary" onClick={() => openCollect(false)} /> : null}
            {refund > 0 ? <Button label={`Refund ${inr(refund)}`} variant="primary" onClick={() => openCollect(true)} /> : null}
          </HStack>
        </VStack>
      </Dialog>

      <Dialog isOpen={isCollectOpen} onOpenChange={setIsCollectOpen} width={440} purpose="form">
        <VStack gap={4}>
          <DialogHeader
            title={isRefund ? 'Refund to patient' : 'Collect payment'}
            subtitle={`${b.id} · ${p.name} · ${isRefund ? `refund due ${inr(refund)}` : `due ${inr(due)}`}`}
            onOpenChange={setIsCollectOpen}
          />
          <FormLayout>
            <NumberInput
              label="Amount"
              value={amount}
              onChange={setAmount}
              min={1}
              units="₹"
              hasAutoFocus
              status={tooMuch ? {type: 'error', message: isRefund ? `More than the refund due of ${inr(refund)}` : `More than the balance due of ${inr(due)}`} : undefined}
            />
            <VStack gap={1}>
              <Text type="label">Mode</Text>
              <SegmentedControl label="Payment mode" value={mode} onChange={v => setMode(v as PayMode)}>
                {MODES.map(m => (
                  <SegmentedControlItem key={m} value={m} label={m} />
                ))}
              </SegmentedControl>
            </VStack>
          </FormLayout>
          {mode === 'UPI' && !isRefund ? (
            <Banner
              status="info"
              title="UPI collect request simulated"
              description={`A request for ${inr(amount || 0)} would go to ${p.phone}. Record it once the patient approves.`}
              collapsible={false}
            />
          ) : null}
          <HStack gap={2} hAlign="end">
            <Button label="Cancel" variant="ghost" onClick={() => setIsCollectOpen(false)} />
            <Button label={isRefund ? `Record refund ${inr(amount || 0)}` : `Record ${inr(amount || 0)}`} variant="primary" onClick={collect} isDisabled={!amount || amount <= 0 || tooMuch} />
          </HStack>
        </VStack>
      </Dialog>
    </>
  );
}
