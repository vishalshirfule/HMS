// Mobile number + 6-digit OTP, used by the sign-in page and inside booking ("verify your mobile").
import {useEffect, useState} from 'react';
import {VStack} from '@astryxdesign/core/VStack';
import {HStack} from '@astryxdesign/core/HStack';
import {Text} from '@astryxdesign/core/Text';
import {TextInput} from '@astryxdesign/core/TextInput';
import {Button} from '@astryxdesign/core/Button';
import {Banner} from '@astryxdesign/core/Banner';
import {Card} from '@astryxdesign/core/Card';
import {PhoneIcon, KeyIcon} from '@heroicons/react/24/outline';
import {portal, type PortalMe} from './api';
import {errorText} from './common';

const RESEND_SECONDS = 30;

/** 10-digit mobile from what was typed (spaces, dashes, +91/91/0 prefix allowed; may not start with 0), or '' when invalid. */
export function mobileOf(raw: string) {
  let d = raw.replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  else if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return /^[1-9]\d{9}$/.test(d) ? d : '';
}

export const prettyMobile = (m: string) => `+91 ${m.slice(0, 5)} ${m.slice(5)}`;

// The sample number for demo sites, fetched once per page load ('' until known or when not in demo mode).
let demoPhoneCache = '';
const spaced = (m: string) => `${m.slice(0, 5)} ${m.slice(5)}`;

/** Two steps in one block: the mobile number, then the OTP sent to it. `sendLabel` names the first button. */
export function OtpSignIn({onSignedIn, sendLabel = 'Send OTP', hasAutoFocus = true}: {onSignedIn: (me: PortalMe) => void; sendLabel?: string; hasAutoFocus?: boolean}) {
  const [phone, setPhone] = useState('');
  const [sentTo, setSentTo] = useState(''); // the 10-digit mobile the OTP went to; '' while on step 1
  const [otp, setOtp] = useState('');
  const [demoOtp, setDemoOtp] = useState('');
  const [demoPhone, setDemoPhone] = useState(demoPhoneCache);
  useEffect(() => {
    if (demoPhoneCache !== '') return;
    portal
      .demoPhone()
      .then(p => {
        demoPhoneCache = p;
        setDemoPhone(p);
      })
      .catch(() => {});
  }, []);
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [error, setError] = useState('');
  const [isPhoneTouched, setIsPhoneTouched] = useState(false);
  const [isBusy, setIsBusy] = useState(false);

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

  const verify = async (code = otp) => {
    if (code.length !== 6 || isBusy) return;
    setIsBusy(true);
    setError('');
    try {
      onSignedIn(await portal.verify(sentTo, code));
    } catch (e) {
      setError(errorText(e));
      setIsBusy(false);
    }
  };

  if (!sentTo) {
    return (
      <VStack gap={3}>
        {error ? <Banner status="error" title={error} collapsible={false} /> : null}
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
          description="We send a one-time code (OTP) to this number."
          autoComplete="tel-national"
          enterKeyHint="send"
          size="lg"
          hasAutoFocus={hasAutoFocus}
          onEnter={send}
          status={isPhoneTouched && phone && !mobile ? {type: 'error', message: 'Enter a 10-digit mobile number'} : undefined}
        />
        <Button label={isBusy ? 'Sending OTP…' : sendLabel} variant="primary" size="lg" width="100%" onClick={send} isDisabled={!phone || isBusy} />
        {demoPhone ? (
          <VStack gap={2}>
            <Text type="supporting" color="secondary">
              Demo site: no SMS is sent, and any 10-digit number works.
            </Text>
            {mobileOf(phone) !== demoPhone ? (
              <Button label={`Try a sample patient: ${spaced(demoPhone)}`} variant="secondary" width="100%" onClick={() => setPhone(spaced(demoPhone))} />
            ) : null}
          </VStack>
        ) : null}
      </VStack>
    );
  }

  return (
    <VStack gap={3}>
      <Text color="secondary">{`Enter the 6-digit code sent to ${prettyMobile(sentTo)}. It is valid for 5 minutes.`}</Text>
      {demoOtp ? (
        <Card variant="blue" padding={3}>
          <VStack gap={2}>
            <Text>
              Demo site, so no SMS is sent. Your code is <Text weight="semibold" hasTabularNumbers>{demoOtp}</Text>.
            </Text>
            {otp !== demoOtp ? (
              <Button
                label="Fill in the code"
                variant="secondary"
                width="100%"
                onClick={() => {
                  setOtp(demoOtp);
                  verify(demoOtp);
                }}
              />
            ) : null}
          </VStack>
        </Card>
      ) : null}
      {error ? <Banner status="error" title={error} collapsible={false} /> : null}
      <TextInput
        label="One-time code (OTP)"
        value={otp}
        onChange={v => {
          const code = v.replace(/\D/g, '').slice(0, 6);
          setOtp(code);
          setError('');
          if (code.length === 6) verify(code);
        }}
        startIcon={KeyIcon}
        inputMode="numeric"
        autoComplete="one-time-code"
        enterKeyHint="done"
        placeholder="6 digits"
        size="lg"
        hasAutoFocus
        onEnter={() => verify()}
      />
      <Button label={isBusy ? 'Checking…' : 'Verify'} variant="primary" size="lg" width="100%" onClick={() => verify()} isDisabled={otp.length !== 6 || isBusy} />
      <HStack gap={2} hAlign="between" vAlign="center" wrap="wrap">
        <Button
          label="Change number"
          variant="ghost"
          onClick={() => {
            setSentTo('');
            setOtp('');
            setDemoOtp('');
            setError('');
          }}
        />
        <Button label={waitSec > 0 ? `Resend in ${waitSec} s` : 'Resend OTP'} variant="ghost" onClick={send} isDisabled={waitSec > 0 || isBusy} />
      </HStack>
    </VStack>
  );
}
