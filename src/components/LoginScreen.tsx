// Staff sign-in page, branded with the hospital's own name and details (from Masters › Hospital profile).
import {useEffect, useState} from 'react';
import {Center} from '@astryxdesign/core/Center';
import {Card} from '@astryxdesign/core/Card';
import {Grid} from '@astryxdesign/core/Grid';
import {VStack} from '@astryxdesign/core/VStack';
import {HStack} from '@astryxdesign/core/HStack';
import {StackItem} from '@astryxdesign/core/Stack';
import {Heading} from '@astryxdesign/core/Heading';
import {Text} from '@astryxdesign/core/Text';
import {TextInput} from '@astryxdesign/core/TextInput';
import {Selector} from '@astryxdesign/core/Selector';
import {Button} from '@astryxdesign/core/Button';
import {IconButton} from '@astryxdesign/core/IconButton';
import {Icon} from '@astryxdesign/core/Icon';
import {Banner} from '@astryxdesign/core/Banner';
import {Divider} from '@astryxdesign/core/Divider';
import {Link} from '@astryxdesign/core/Link';
import {
  UserIcon, LockClosedIcon, EyeIcon, EyeSlashIcon, MapPinIcon, PhoneIcon, IdentificationIcon, ShieldCheckIcon,
} from '@heroicons/react/24/outline';
import {api} from '../lib/api';
import {HospitalIllustration, HospitalMark} from './Brand';

type Branding = {name?: string; tag?: string; addr?: string; phone?: string; hfr?: string};

function InfoRow({icon, children}: {icon: typeof MapPinIcon; children: string}) {
  return (
    <HStack gap={2} vAlign="center">
      <Icon icon={icon} size="sm" color="secondary" />
      <Text color="secondary">{children}</Text>
    </HStack>
  );
}

export function LoginScreen({onSignedIn}: {onSignedIn: () => void}) {
  const [brand, setBrand] = useState<Branding>({});
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [isPasswordShown, setIsPasswordShown] = useState(false);
  const [error, setError] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [staff, setStaff] = useState<{username: string; name: string; role: string}[] | null>(null);

  useEffect(() => {
    api<Branding>('/branding')
      .then(b => {
        setBrand(b);
        if (b.name) document.title = `${b.name} · Staff sign in`;
      })
      .catch(() => {});
    api<{users: {username: string; name: string; role: string}[]}>('/login-users')
      .then(r => setStaff(r.users))
      .catch(() => setStaff([]));
  }, []);

  const submit = async () => {
    if (!username || !password || isBusy) return;
    setIsBusy(true);
    setError('');
    try {
      await api('/login', {method: 'POST', body: {username: username.trim().toLowerCase(), password}});
      // The password was right; check the browser kept the session cookie before moving on.
      try {
        await api('/me');
      } catch {
        setError(
          location.protocol === 'http:'
            ? 'Password accepted, but the browser refused the sign-in cookie. Open the site with https://, or set COOKIE_SECURE=false in .env and restart.'
            : 'Password accepted, but the browser did not keep the sign-in cookie. Allow cookies for this site and try again.',
        );
        return;
      }
      setPassword('');
      onSignedIn();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sign-in failed');
    } finally {
      setIsBusy(false);
    }
  };

  const name = brand.name || 'Hospital information system';

  return (
    <Center minHeight="100vh" padding={6}>
      <Card width="100%" maxWidth={1080} padding={0}>
        <Grid columns={{minWidth: 380, max: 2}} gap={0}>
          {/* Hospital brand panel */}
          <Card variant="teal" padding={8}>
            <VStack gap={6}>
              <HStack gap={3} vAlign="center">
                <HospitalMark />
                <VStack gap={0.5}>
                  <Heading level={2}>{name}</Heading>
                  {brand.tag ? <Text color="secondary">{brand.tag}</Text> : null}
                </VStack>
              </HStack>
              <HospitalIllustration />
              <VStack gap={2}>
                {brand.addr ? <InfoRow icon={MapPinIcon}>{brand.addr}</InfoRow> : null}
                {brand.phone ? <InfoRow icon={PhoneIcon}>{`Reception ${brand.phone}`}</InfoRow> : null}
                {brand.hfr ? <InfoRow icon={IdentificationIcon}>{`ABDM facility ID ${brand.hfr}`}</InfoRow> : null}
              </VStack>
            </VStack>
          </Card>

          {/* Sign-in form */}
          <Center padding={8}>
            <VStack gap={6} width="100%">
              <VStack gap={1}>
                <Text type="label" color="secondary">
                  Staff portal
                </Text>
                <Heading level={1}>Sign in</Heading>
                <Text color="secondary">Use the username and password issued by your hospital admin.</Text>
              </VStack>

              {error ? <Banner status="error" title={error} collapsible={false} /> : null}

              <VStack gap={4}>
                {staff && staff.length ? (
                  <Selector
                    label="Username"
                    value={username || undefined}
                    onChange={v => setUsername(v ?? '')}
                    startIcon={UserIcon}
                    placeholder="Choose your name"
                    hasSearch={staff.length > 8}
                    options={staff.map(u => ({value: u.username, label: u.name, description: `${u.role} · ${u.username}`}))}
                  />
                ) : (
                  <TextInput
                    label="Username"
                    value={username}
                    onChange={setUsername}
                    startIcon={UserIcon}
                    placeholder="e.g. frontdesk"
                    autoComplete="username"
                    htmlName="username"
                    hasAutoFocus
                    onEnter={submit}
                  />
                )}
                <HStack gap={1} vAlign="end">
                  <StackItem size="fill">
                    <TextInput
                      label="Password"
                      type={isPasswordShown ? 'text' : 'password'}
                      value={password}
                      onChange={setPassword}
                      startIcon={LockClosedIcon}
                      autoComplete="current-password"
                      htmlName="password"
                      width="100%"
                      onEnter={submit}
                    />
                  </StackItem>
                  <IconButton
                    label={isPasswordShown ? 'Hide password' : 'Show password'}
                    tooltip={isPasswordShown ? 'Hide password' : 'Show password'}
                    variant="secondary"
                    icon={<Icon icon={isPasswordShown ? EyeSlashIcon : EyeIcon} size="sm" />}
                    onClick={() => setIsPasswordShown(v => !v)}
                  />
                </HStack>
              </VStack>

              <Button label={isBusy ? 'Signing in…' : 'Sign in'} variant="primary" size="lg" onClick={submit} isDisabled={!username || !password || isBusy} />

              <Text type="supporting" color="secondary">
                Forgot your password? Ask your hospital admin to reset it.
              </Text>
              <Text type="supporting" color="secondary">
                {'Are you a patient? '}
                <Link href="/">Book an appointment or see your reports</Link>
              </Text>

              <Divider />

              <HStack gap={2} vAlign="start">
                <Icon icon={ShieldCheckIcon} size="sm" color="secondary" />
                <Text type="supporting" color="secondary">
                  {`For authorised staff of ${name} only. Every change is recorded with your name and time.`}
                </Text>
              </HStack>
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
