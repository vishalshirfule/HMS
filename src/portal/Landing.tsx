// Public home of the patient portal: book with a doctor straight away, or sign in for reports, prescriptions and bills.
import {Card} from '@astryxdesign/core/Card';
import {ClickableCard} from '@astryxdesign/core/ClickableCard';
import {Grid} from '@astryxdesign/core/Grid';
import {VStack} from '@astryxdesign/core/VStack';
import {HStack} from '@astryxdesign/core/HStack';
import {StackItem} from '@astryxdesign/core/Stack';
import {Heading} from '@astryxdesign/core/Heading';
import {Text} from '@astryxdesign/core/Text';
import {Button} from '@astryxdesign/core/Button';
import {Icon} from '@astryxdesign/core/Icon';
import {Divider} from '@astryxdesign/core/Divider';
import {EmptyState} from '@astryxdesign/core/EmptyState';
import {
  BanknotesIcon, BeakerIcon, ChevronRightIcon, ClockIcon, DevicePhoneMobileIcon, DocumentTextIcon, MapPinIcon, PhoneIcon,
  ShieldCheckIcon,
} from '@heroicons/react/24/outline';
import type {Branding, PublicDoctor} from './api';
import {DoctorCard} from './Doctors';

const RECORDS: [typeof BeakerIcon, string, string][] = [
  [BeakerIcon, 'Lab reports', 'Open reports as soon as the lab verifies them'],
  [DocumentTextIcon, 'Prescriptions', 'Your visits and medicines, any time'],
  [BanknotesIcon, 'Bills', 'Check what is due and pay by UPI'],
];

const STEPS: [typeof ClockIcon, string][] = [
  [ClockIcon, 'Pick a doctor and a free time'],
  [DevicePhoneMobileIcon, 'Confirm with an OTP on your mobile'],
  [ShieldCheckIcon, 'Pay the fee at the hospital'],
];

export function Landing({hosp, doctors, onBook, onSignIn}: {hosp: Partial<Branding>; doctors: PublicDoctor[]; onBook: (docId?: string) => void; onSignIn: () => void}) {
  return (
    <VStack gap={8}>
      {/* Hero */}
      <Card variant="teal" padding={5}>
        <VStack gap={5}>
          <VStack gap={2}>
            <Heading level={1}>Book a doctor's appointment</Heading>
            <Text>{`See free times for ${hosp.name || 'our'} doctors and book in under a minute. No account or password needed.`}</Text>
          </VStack>
          <Grid columns={{minWidth: 200}} gap={2}>
            {STEPS.map(([icon, txt], i) => (
              <HStack key={txt} gap={2} vAlign="center">
                <Icon icon={icon} size="sm" />
                <Text weight="medium">{`${i + 1}. ${txt}`}</Text>
              </HStack>
            ))}
          </Grid>
          <HStack gap={2} wrap="wrap">
            <Button label="Book appointment" variant="primary" size="lg" onClick={() => onBook()} />
            <Button label="Sign in for reports and bills" size="lg" onClick={onSignIn} />
          </HStack>
        </VStack>
      </Card>

      {/* Doctors */}
      <VStack gap={3}>
        <VStack gap={0.5}>
          <Heading level={2}>Our doctors</Heading>
          <Text color="secondary">Free times update live. Choose a doctor to see every open slot.</Text>
        </VStack>
        {doctors.length ? (
          <Grid columns={{minWidth: 290}} gap={4}>
            {doctors.map(d => (
              <DoctorCard key={d.id} d={d} onBook={() => onBook(d.id)} />
            ))}
          </Grid>
        ) : (
          <EmptyState title="Online booking is not open right now" description="Please call the reception desk to book." isCompact />
        )}
      </VStack>

      {/* Records */}
      <VStack gap={3}>
        <VStack gap={0.5}>
          <Heading level={2}>Already a patient?</Heading>
          <Text color="secondary">Sign in with the mobile number you gave at the hospital.</Text>
        </VStack>
        <Grid columns={{minWidth: 240}} gap={3}>
          {RECORDS.map(([icon, title, txt]) => (
            <ClickableCard key={title} label={`${title}: sign in`} padding={4} onClick={onSignIn}>
              <HStack gap={3} vAlign="center">
                <Icon icon={icon} size="md" color="teal" />
                <StackItem size="fill">
                  <VStack gap={0}>
                    <Text weight="semibold">{title}</Text>
                    <Text type="supporting" color="secondary">
                      {txt}
                    </Text>
                  </VStack>
                </StackItem>
                <Icon icon={ChevronRightIcon} size="sm" color="secondary" />
              </HStack>
            </ClickableCard>
          ))}
        </Grid>
      </VStack>

      {/* Contact */}
      <Card variant="muted" padding={5}>
        <VStack gap={3}>
          <Heading level={3}>{hosp.name || 'Hospital'}</Heading>
          {hosp.addr ? (
            <HStack gap={2} vAlign="center">
              <Icon icon={MapPinIcon} size="sm" color="secondary" />
              <Text>{hosp.addr}</Text>
            </HStack>
          ) : null}
          {hosp.phone ? (
            <HStack gap={2} vAlign="center">
              <Icon icon={PhoneIcon} size="sm" color="secondary" />
              <Text>{`Reception ${hosp.phone}`}</Text>
            </HStack>
          ) : null}
          <Divider />
          <Text type="supporting" color="secondary">
            In an emergency, come straight to the hospital or call 108. Online booking is for OPD visits only.
          </Text>
        </VStack>
      </Card>
    </VStack>
  );
}
