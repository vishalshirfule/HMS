// Patient sign-in: mobile number, then a 6-digit OTP. Same split look as the staff sign-in page.
import {useEffect, useState} from 'react';
import {Center} from '@astryxdesign/core/Center';
import {Card} from '@astryxdesign/core/Card';
import {Grid} from '@astryxdesign/core/Grid';
import {VStack} from '@astryxdesign/core/VStack';
import {HStack} from '@astryxdesign/core/HStack';
import {Heading} from '@astryxdesign/core/Heading';
import {Text} from '@astryxdesign/core/Text';
import {TextInput} from '@astryxdesign/core/TextInput';
import {Button} from '@astryxdesign/core/Button';
import {Icon} from '@astryxdesign/core/Icon';
import {Banner} from '@astryxdesign/core/Banner';
import {Divider} from '@astryxdesign/core/Divider';
import {Link} from '@astryxdesign/core/Link';
import {
  PhoneIcon, MapPinIcon, IdentificationIcon, ShieldCheckIcon, CalendarDaysIcon, DocumentTextIcon, BeakerIcon, BanknotesIcon,
  KeyIcon,
} from '@heroicons/react/24/outline';
import {api} from '../lib/api';
import {HospitalIllustration, HospitalMark} from '../components/Brand';
import {portal, type Branding, type PortalMe} from './api';
import {errorText} from './common';

const RESEND_SECONDS = 30;

/** 10-digit mobile from what was typed (spaces, dashes, +91/91/0 prefix allowed; may not start with 0), or '' when invalid. */
export function mobileOf(raw: string) {
  let d = raw.replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  else if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return /^[1-9]\d{9}$/.test(d) ? d : '';
}

const pretty = (m: string) => `+91 ${m.slice(0, 5)} ${m.slice(5)}`;

function InfoRow({icon, children}: {icon: typeof MapPinIcon; children: string}) {
  return (
    <HStack gap={2} vAlign="center">
      <Icon icon={icon} size="sm" color="secondary" />
      <Text color="secondary">{children}</Text>
    </HStack>
  );
}

const CAN_DO: [typeof MapPinIcon, string][] = [
  [CalendarDaysIcon, 'Book an OPD appointment with our doctors'],
  [DocumentTextIcon, 'See your visits and prescriptions'],
  [BeakerIcon, 'See lab reports as soon as the lab verifies them'],
  [BanknotesIcon, 'Check and pay your hospital bills'],
];

export function PortalLogin({onSignedIn}: {onSignedIn: (me: PortalMe) => void}) {
  const [brand, setBrand] = useState<Partial<Branding>>({});
  const [phone, setPhone] = useState('');
  const [sentTo, setSentTo] = useState(''); // the 10-digit mobile the OTP went to; '' while on step 1
  const [otp, setOtp] = useState('');
  const [demoOtp, setDemoOtp] = useState('');
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [error, setError] = useState('');
  const [isPhoneTouched, setIsPhoneTouched] = useState(false);
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    api<Branding>('/branding')
      .then(b => {
        setBrand(b);
        if (b.name) document.title = `${b.name} · Patient portal`;
      })
      .catch(() => {});
  }, []);

  // Countdown for "Resend OTP".
  useEffect(() => {
    if (!sentTo) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [sentTo]);

  const mobile = mobileOf(phone);
  const waitSec = Math.max(0, Math.ceil((resendAt - now) / 1000));

  const send = async () => {
    if (!mobile || isBusy) {
      setIsPhoneTouched(true);
      return;
    }
    setIsBusy(true);
    setError('');
    try {
      const r = await portal.sendOtp(mobile);
      setSentTo(mobile);
      setDemoOtp(r.demoOtp || '');
      setOtp('');
      setResendAt(Date.now() + RESEND_SECONDS * 1000);
      setNow(Date.now());
    } catch (e) {
      setError(errorText(e));
    } finally {
      setIsBusy(false);
    }
  };

  const verify = async () => {
    if (otp.length !== 6 || isBusy) return;
    setIsBusy(true);
    setError('');
    try {
      const me = await portal.verify(sentTo, otp);
      onSignedIn(me);
    } catch (e) {
      setError(errorText(e));
      setIsBusy(false);
    }
  };

  const changeNumber = () => {
    setSentTo('');
    setOtp('');
    setDemoOtp('');
    setError('');
  };

  const name = brand.name || 'Hospital';

  return (
    <Center minHeight="100vh" padding={4}>
      <Card width="100%" maxWidth={1080} padding={0}>
        <Grid columns={{minWidth: 340, max: 2}} gap={0}>
          {/* Hospital brand panel */}
          <Card variant="teal" padding={6}>
            <VStack gap={5}>
              <HStack gap={3} vAlign="center">
                <HospitalMark />
                <VStack gap={0.5}>
                  <Heading level={2}>{name}</Heading>
                  {brand.tag ? <Text color="secondary">{brand.tag}</Text> : null}
                </VStack>
              </HStack>
              <HospitalIllustration />
              <VStack gap={2}>
                <Text weight="semibold">With the patient portal you can</Text>
                {CAN_DO.map(([icon, txt]) => (
                  <InfoRow key={txt} icon={icon}>
                    {txt}
                  </InfoRow>
                ))}
              </VStack>
              <Divider />
              <VStack gap={2}>
                {brand.addr ? <InfoRow icon={MapPinIcon}>{brand.addr}</InfoRow> : null}
                {brand.phone ? <InfoRow icon={PhoneIcon}>{`Reception ${brand.phone}`}</InfoRow> : null}
                {brand.hfr ? <InfoRow icon={IdentificationIcon}>{`ABDM facility ID ${brand.hfr}`}</InfoRow> : null}
              </VStack>
            </VStack>
          </Card>

          {/* Sign-in form */}
          <Center padding={6}>
            <VStack gap={6} width="100%">
              <VStack gap={1}>
                <Text type="label" color="secondary">
                  Patient portal
                </Text>
                <Heading level={1}>{sentTo ? 'Enter the OTP' : 'Sign in with your mobile'}</Heading>
                <Text color="secondary">
                  {sentTo
                    ? `We sent a 6-digit code to ${pretty(sentTo)}. It is valid for 5 minutes.`
                    : 'Use the mobile number you gave at the hospital. New here? You can register after signing in.'}
                </Text>
              </VStack>

              {error ? <Banner status="error" title={error} collapsible={false} /> : null}

              {!sentTo ? (
                <VStack gap={4}>
                  <TextInput
                    label="Mobile number"
                    type="tel"
                    inputMode="tel"
                    value={phone}
                    onChange={v => {
                      setPhone(v);
                      setError('');
                    }}
                    startIcon={PhoneIcon}
                    placeholder="10-digit mobile number"
                    description="Demo: use a sample patient's number, e.g. 55500 25617"
                    autoComplete="tel-national"
                    enterKeyHint="send"
                    size="lg"
                    hasAutoFocus
                    onEnter={send}
                    status={isPhoneTouched && phone && !mobile ? {type: 'error', message: 'Enter a 10-digit mobile number'} : undefined}
                  />
                  <Button label={isBusy ? 'Sending OTP…' : 'Send OTP'} variant="primary" size="lg" onClick={send} isDisabled={!phone || isBusy} />
                </VStack>
              ) : (
                <VStack gap={4}>
                  {demoOtp ? (
                    <Banner
                      status="info"
                      title={`Demo mode: no SMS is sent. Your OTP is ${demoOtp}.`}
                      collapsible={false}
                      endContent={otp !== demoOtp ? <Button label="Fill it in" size="sm" onClick={() => setOtp(demoOtp)} /> : undefined}
                    />
                  ) : null}
                  <TextInput
                    label="6-digit OTP"
                    value={otp}
                    onChange={v => {
                      setOtp(v.replace(/\D/g, '').slice(0, 6));
                      setError('');
                    }}
                    startIcon={KeyIcon}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    enterKeyHint="done"
                    placeholder="● ● ● ● ● ●"
                    size="lg"
                    hasAutoFocus
                    onEnter={verify}
                  />
                  <Button label={isBusy ? 'Checking…' : 'Verify and continue'} variant="primary" size="lg" onClick={verify} isDisabled={otp.length !== 6 || isBusy} />
                  <HStack gap={2} hAlign="between" vAlign="center" wrap="wrap">
                    <Button label="Change number" variant="ghost" onClick={changeNumber} />
                    <Button label={waitSec > 0 ? `Resend OTP in ${waitSec} s` : 'Resend OTP'} variant="ghost" onClick={send} isDisabled={waitSec > 0 || isBusy} />
                  </HStack>
                </VStack>
              )}

              <Divider />

              <HStack gap={2} vAlign="start">
                <Icon icon={ShieldCheckIcon} size="sm" color="secondary" />
                <Text type="supporting" color="secondary">
                  You will only see records of patients registered on this mobile number. Never share your OTP with anyone, including hospital staff.
                </Text>
              </HStack>
              <Text type="supporting" color="secondary">
                Hospital staff? <Link href="/staff">Sign in here</Link>
              </Text>
              <Text type="supporting" color="secondary">
                {`© ${new Date().getFullYear()} ${name} · Powered by WardWise HMS`}
              </Text>
            </VStack>
          </Center>
        </Grid>
      </Card>
    </Center>
  );
}
