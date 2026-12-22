// Patient sign-in: mobile number, then a 6-digit OTP. Shown inside the portal frame, form first on every screen size.
import {Card} from '@astryxdesign/core/Card';
import {Center} from '@astryxdesign/core/Center';
import {VStack} from '@astryxdesign/core/VStack';
import {HStack} from '@astryxdesign/core/HStack';
import {Heading} from '@astryxdesign/core/Heading';
import {Text} from '@astryxdesign/core/Text';
import {Icon} from '@astryxdesign/core/Icon';
import {Link} from '@astryxdesign/core/Link';
import {Button} from '@astryxdesign/core/Button';
import {ShieldCheckIcon} from '@heroicons/react/24/outline';
import type {PortalMe} from './api';
import {OtpSignIn} from './OtpSignIn';

export {mobileOf} from './OtpSignIn';

export function PortalLogin({onSignedIn, onBook}: {onSignedIn: (me: PortalMe) => void; onBook: () => void}) {
  return (
    <Center axis="horizontal">
      <VStack gap={5} width="100%" maxWidth={440}>
        <VStack gap={1}>
          <Heading level={1}>Sign in</Heading>
          <Text color="secondary">See your appointments, prescriptions, lab reports and bills. First time here? Sign in with your mobile and register in the next step.</Text>
        </VStack>
        <Card padding={5}>
          <OtpSignIn onSignedIn={onSignedIn} />
        </Card>
        <HStack gap={2} vAlign="start">
          <Icon icon={ShieldCheckIcon} size="sm" color="secondary" />
          <Text type="supporting" color="secondary">
            You only see patients registered on your mobile number. Never share your OTP, not even with hospital staff.
          </Text>
        </HStack>
        <HStack gap={2} hAlign="between" vAlign="center" wrap="wrap">
          <Button label="Book without signing in" variant="ghost" onClick={onBook} />
          <Text type="supporting" color="secondary">
            Hospital staff? <Link href="/staff">Staff sign-in</Link>
          </Text>
        </HStack>
      </VStack>
    </Center>
  );
}
