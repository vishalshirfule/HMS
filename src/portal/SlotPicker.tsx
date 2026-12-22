// Date strip (each day shows how many slots are free) and time slots grouped into morning, afternoon and evening.
import {SelectableCard} from '@astryxdesign/core/SelectableCard';
import {ScrollableArea} from '@astryxdesign/core/ScrollableArea';
import {Grid} from '@astryxdesign/core/Grid';
import {VStack} from '@astryxdesign/core/VStack';
import {HStack} from '@astryxdesign/core/HStack';
import {Text} from '@astryxdesign/core/Text';
import {Heading} from '@astryxdesign/core/Heading';
import {Button} from '@astryxdesign/core/Button';
import {Token} from '@astryxdesign/core/Token';
import {addDays, parseDay, today} from '../lib/util';
import {DAY_NAMES, fmt12, partOfDay} from '../lib/slots.js';
import type {AvailDay, Slot} from './api';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Today", "Tomorrow" or "Wed". */
export function dayWord(date: string) {
  const t0 = today();
  if (date === t0) return 'Today';
  if (date === addDays(t0, 1)) return 'Tomorrow';
  return DAY_NAMES[parseDay(date).getDay()];
}

/** "Wed, 24 Dec" (or "Today, 22 Dec"). */
export function longDay(date: string) {
  const d = parseDay(date);
  return `${dayWord(date)}, ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

function freeText(day: AvailDay) {
  if (!day.isOpd) return 'No OPD';
  // No free time left: "Full" only when people booked it; otherwise the OPD hours are simply over.
  if (!day.free) return day.booked ? 'Full' : 'Closed';
  return `${day.free} free`;
}

export function DateStrip({days, value, onChange}: {days: AvailDay[]; value: string; onChange: (date: string) => void}) {
  return (
    <ScrollableArea axis="inline" label="Choose a day" isFullBleed paddingInline={4} paddingBlock={1}>
      <HStack gap={2}>
        {days.map(day => {
          const d = parseDay(day.date);
          const isOff = !day.free;
          const word = dayWord(day.date);
          return (
            <SelectableCard
              key={day.date}
              label={`${longDay(day.date)}: ${freeText(day)}`}
              isSelected={day.date === value}
              isDisabled={isOff}
              onChange={() => onChange(day.date)}
              variant={day.date === value ? 'teal' : 'default'}
              padding={2}
              width={84}
            >
              <VStack gap={0} hAlign="center">
                <Text type="supporting" color="secondary">
                  {word === 'Today' || word === 'Tomorrow' ? word : `${word} · ${MONTHS[d.getMonth()]}`}
                </Text>
                <Text type="large" weight="semibold" hasTabularNumbers>
                  {String(d.getDate())}
                </Text>
                <Text type="supporting" color={isOff ? 'secondary' : 'accent'} weight={isOff ? undefined : 'medium'}>
                  {freeText(day)}
                </Text>
              </VStack>
            </SelectableCard>
          );
        })}
      </HStack>
    </ScrollableArea>
  );
}

const PARTS = ['Morning', 'Afternoon', 'Evening'] as const;

/** Free times as buttons; booked ones stay visible but disabled, so the patient sees how busy the day is. */
export function TimeSlots({slots, value, onChange}: {slots: Slot[]; value: string; onChange: (slot: string) => void}) {
  const shown = slots.filter(s => s.state !== 'past');
  const passed = slots.length - shown.length;
  return (
    <VStack gap={5}>
      <Text type="supporting" color="secondary">
        Tap a time to choose it. Greyed-out times are already booked.
      </Text>
      {PARTS.map(part => {
        const inPart = shown.filter(s => partOfDay(s.slot) === part);
        if (!inPart.length) return null;
        const free = inPart.filter(s => s.free).length;
        return (
          <VStack key={part} gap={2}>
            <HStack gap={2} vAlign="center">
              <Heading level={4}>{part}</Heading>
              <Token label={free ? `${free} of ${inPart.length} free` : 'Fully booked'} size="sm" color={free ? 'green' : 'gray'} />
            </HStack>
            <Grid columns={{minWidth: 96, max: 6}} gap={2}>
              {inPart.map(s => (
                <Button
                  key={s.slot}
                  label={fmt12(s.slot)}
                  tooltip={s.free ? undefined : 'Already booked'}
                  variant={s.slot === value ? 'primary' : 'secondary'}
                  size="lg"
                  width="100%"
                  isDisabled={!s.free}
                  onClick={() => onChange(s.slot)}
                />
              ))}
            </Grid>
          </VStack>
        );
      })}
      {passed ? (
        <Text type="supporting" color="secondary">{`${passed} earlier time${passed > 1 ? 's' : ''} today ${passed > 1 ? 'have' : 'has'} passed. Online booking closes 30 minutes before each time.`}</Text>
      ) : null}
    </VStack>
  );
}
