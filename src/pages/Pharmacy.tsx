// Pharmacy: stock register with batches and expiry, goods received, adjustments, and the OPD dispense queue.
import {useMemo, useState} from 'react';
import {Table, pixel} from '@astryxdesign/core/Table';
import {Toolbar} from '@astryxdesign/core/Toolbar';
import {TextInput} from '@astryxdesign/core/TextInput';
import {SegmentedControl, SegmentedControlItem} from '@astryxdesign/core/SegmentedControl';
import {TabList, Tab} from '@astryxdesign/core/TabList';
import {Button} from '@astryxdesign/core/Button';
import {Badge} from '@astryxdesign/core/Badge';
import {Token} from '@astryxdesign/core/Token';
import {Text} from '@astryxdesign/core/Text';
import {Grid} from '@astryxdesign/core/Grid';
import {HStack} from '@astryxdesign/core/HStack';
import {VStack} from '@astryxdesign/core/VStack';
import {EmptyState} from '@astryxdesign/core/EmptyState';
import {MagnifyingGlassIcon} from '@heroicons/react/24/outline';
import {DropdownMenu, DropdownMenuItem} from '@astryxdesign/core/DropdownMenu';
import {useStore} from '../store';
import {Page, Stat} from '../components/Page';
import {billGross, fmtDay, fmtDayYear, inr, sinceText, sum, today} from '../lib/util';
import {daysToExpiry, inr2, isExpired, isLow, isNearExpiry} from './pharmacy/helpers';
import {AdjustDialog, GrnDialog} from './pharmacy/StockDialogs';
import {DispenseQueue} from './pharmacy/DispenseQueue';

export default function Pharmacy() {
  const {S, now} = useStore();
  const [tab, setTab] = useState('stock');
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('all');
  const [grn, setGrn] = useState<{id: string | null} | null>(null);
  const [adjust, setAdjust] = useState<string | null>(null);

  const low = S.drugs.filter(isLow);
  const near = S.drugs.filter(isNearExpiry);
  const expired = S.drugs.filter(isExpired);
  const salesToday = S.bills.filter(b => b.kind === 'Pharmacy' && b.day === today());
  const waiting = S.visits.filter(v => v.rxStatus === 'Pending' && v.rx?.length);
  const oldest = waiting.length ? Math.min(...waiting.map(v => v.t)) : 0;

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return S.drugs
      .filter(d =>
        filter === 'low' ? isLow(d) : filter === 'near' ? isNearExpiry(d) : filter === 'expired' ? isExpired(d) : true,
      )
      .filter(d => !s || [d.name, d.batch, d.hsn, d.form].some(x => x.toLowerCase().includes(s)))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [S.drugs, q, filter]);

  return (
    <Page
      title="Pharmacy"
      subtitle="Stock, batches and expiry, and prescriptions waiting at the counter"
      actions={<Button label="Purchase entry (GRN)" variant="primary" onClick={() => setGrn({id: null})} />}>
      <Grid columns={{minWidth: 170}} gap={4}>
        <Stat label="Items in stock" value={S.drugs.filter(d => d.stock > 0).length} note={`of ${S.drugs.length} in the formulary`} />
        <Stat label="Low stock" value={low.length} note="Below reorder level" tone={low.length ? 'accent' : undefined} />
        <Stat
          label="Expiring in 90 days"
          value={near.length}
          note={expired.length ? `${expired.length} batch${expired.length === 1 ? '' : 'es'} already expired` : 'No expired batches'}
        />
        <Stat label="Sales today" value={inr(sum(salesToday.map(billGross)))} note={`${salesToday.length} pharmacy bills`} />
        <Stat
          label="Prescriptions to dispense"
          value={waiting.length}
          note={waiting.length ? `Oldest waiting ${sinceText(oldest, now)}` : 'Counter is clear'}
          tone={waiting.length ? 'accent' : undefined}
        />
      </Grid>

      <TabList value={tab} onChange={setTab} hasDivider>
        <Tab value="stock" label="Stock" />
        <Tab value="queue" label="Dispense queue" endContent={waiting.length ? <Badge label={waiting.length} variant="info" /> : undefined} />
      </TabList>

      {tab === 'queue' ? (
        <DispenseQueue />
      ) : (
        <VStack gap={4}>
          <Toolbar
            label="Stock filters"
            startContent={
              <TextInput
                label="Search stock"
                isLabelHidden
                startIcon={MagnifyingGlassIcon}
                placeholder="Item, batch or HSN"
                value={q}
                onChange={setQ}
                hasClear
                width={280}
              />
            }
            endContent={
              <SegmentedControl label="Filter stock" value={filter} onChange={setFilter}>
                <SegmentedControlItem value="all" label="All" />
                <SegmentedControlItem value="low" label={`Low stock (${low.length})`} />
                <SegmentedControlItem value="near" label={`Near expiry (${near.length})`} />
                <SegmentedControlItem value="expired" label={`Expired (${expired.length})`} />
              </SegmentedControl>
            }
          />
          <Table
            idKey="id"
            data={rows}
            hasHover
            density="compact"
            emptyState={<EmptyState title="No items match" description="Try another name or batch, or clear the filter." isCompact />}
            columns={[
              {key: 'name', header: 'Item', width: pixel(230), renderCell: d => <Text weight="medium">{d.name}</Text>},
              {key: 'form', header: 'Form'},
              {key: 'batch', header: 'Batch', renderCell: d => <Text hasTabularNumbers>{d.batch}</Text>},
              {
                key: 'exp',
                header: 'Expiry',
                renderCell: d =>
                  isExpired(d) ? (
                    <Token label={`Expired ${fmtDayYear(d.exp)}`} size="sm" color="red" />
                  ) : isNearExpiry(d) ? (
                    <Token label={`${fmtDayYear(d.exp)} · ${daysToExpiry(d)} d`} size="sm" color="orange" />
                  ) : (
                    fmtDayYear(d.exp)
                  ),
              },
              {
                key: 'stock',
                header: 'Stock',
                align: 'end',
                renderCell: d =>
                  isLow(d) ? <Token label={String(d.stock)} size="sm" color="red" /> : <Text hasTabularNumbers>{d.stock}</Text>,
              },
              {key: 'reorder', header: 'Reorder at', align: 'end', renderCell: d => <Text hasTabularNumbers>{d.reorder}</Text>},
              {key: 'mrp', header: 'MRP', align: 'end', renderCell: d => <Text hasTabularNumbers>{inr2(d.mrp)}</Text>},
              {key: 'gst', header: 'GST', align: 'end', renderCell: d => `${d.gst}%`},
              {key: 'hsn', header: 'HSN'},
              {
                key: 'act',
                header: '',
                align: 'end',
                width: pixel(130),
                renderCell: d => (
                  <DropdownMenu button={{label: "Manage", size: "sm", variant: "ghost"}} alignment="end">
                    <DropdownMenuItem label="Receive stock" description="Purchase entry (GRN) for this item" onClick={() => setGrn({id: d.id})} />
                    <DropdownMenuItem label="Adjust count" description="Set the physical stock with a reason" onClick={() => setAdjust(d.id)} />
                  </DropdownMenu>
                ),
              },
            ]}
          />
        </VStack>
      )}

      {grn ? <GrnDialog drugId={grn.id} onClose={() => setGrn(null)} /> : null}
      {adjust ? <AdjustDialog drugId={adjust} onClose={() => setAdjust(null)} /> : null}
    </Page>
  );
}
