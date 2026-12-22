// Doctor cards for the public booking page: who they are, fee, OPD hours and when they are next free.
import {Card} from '@astryxdesign/core/Card';
import {VStack} from '@astryxdesign/core/VStack';
import {HStack} from '@astryxdesign/core/HStack';
import {StackItem} from '@astryxdesign/core/Stack';
import {Text} from '@astryxdesign/core/Text';
import {Token} from '@astryxdesign/core/Token';
import {Avatar} from '@astryxdesign/core/Avatar';
import {Button} from '@astryxdesign/core/Button';
import {Divider} from '@astryxdesign/core/Divider';
import {addDays, fmtDay, inr, today} from '../lib/util';
import {fmt12, hoursText} from '../lib/slots.js';
import type {PortalDoctor, PublicDoctor} from './api';

/** "Meera Kulkarni" from "Dr. Meera Kulkarni", for initials. */
export const personName = (n: string) => n.replace(/^Dr\.?\s+/i, '');

/** When the doctor is next free, in words, with a colour for how soon. */
export function nextFreeText(d: PublicDoctor): {label: string; color: 'green' | 'blue' | 'gray'} {
  const t0 = today();
  if (d.freeToday > 0) return {label: `Available today · ${d.freeToday} slot${d.freeToday > 1 ? 's' : ''}`, color: 'green'};
  if (!d.next) return {label: 'No free slots in the next 2 weeks', color: 'gray'};
  const when = d.next.date === addDays(t0, 1) ? 'Tomorrow' : fmtDay(d.next.date);
  return {label: `Next free: ${when}, ${fmt12(d.next.slot)}`, color: 'blue'};
}

export function DoctorLine({d, size = 'lg'}: {d: PortalDoctor; size?: 'md' | 'lg'}) {
  return (
    <HStack gap={3} vAlign="center">
      <Avatar name={personName(d.name)} size={size} tooltip={false} />
      <StackItem size="fill">
        <VStack gap={0}>
          <Text weight="semibold" type={size === 'lg' ? 'large' : undefined}>
            {d.name}
          </Text>
          <Text color="secondary">{d.dept}</Text>
        </VStack>
      </StackItem>
    </HStack>
  );
}

export function DoctorCard({d, onBook}: {d: PublicDoctor; onBook: () => void}) {
  const next = nextFreeText(d);
  return (
    <Card padding={4} height="100%">
      <VStack gap={3} height="100%">
        <DoctorLine d={d} />
        <HStack gap={2} wrap="wrap" vAlign="center">
          <Token label={next.label} color={next.color} size="sm" />
        </HStack>
        <Divider />
        <VStack gap={1}>
          <HStack gap={2} hAlign="between">
            <Text color="secondary">Consultation</Text>
            <Text weight="semibold" hasTabularNumbers>
              {inr(d.fee)}
            </Text>
          </HStack>
          <HStack gap={2} hAlign="between">
            <Text color="secondary">OPD hours</Text>
            <Text justify="end">{hoursText(d.hours)}</Text>
          </HStack>
          <HStack gap={2} hAlign="between">
            <Text color="secondary">Room</Text>
            <Text>{d.room}</Text>
          </HStack>
        </VStack>
        <StackItem size="fill">{null}</StackItem>
        <Button label={d.next ? 'Book appointment' : 'Call reception to book'} variant={d.next ? 'primary' : 'secondary'} size="lg" width="100%" onClick={onBook} isDisabled={!d.next} />
      </VStack>
    </Card>
  );
}
