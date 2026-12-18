// Sign-in screen shown until the user has a session.
import {useState} from 'react';
import {Center} from '@astryxdesign/core/Center';
import {Card} from '@astryxdesign/core/Card';
import {VStack} from '@astryxdesign/core/VStack';
import {Heading} from '@astryxdesign/core/Heading';
import {Text} from '@astryxdesign/core/Text';
import {TextInput} from '@astryxdesign/core/TextInput';
import {Button} from '@astryxdesign/core/Button';
import {Banner} from '@astryxdesign/core/Banner';
import {api} from '../lib/api';

export function LoginScreen({onSignedIn}: {onSignedIn: () => void}) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isBusy, setIsBusy] = useState(false);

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

  return (
    <Center minHeight="100vh" padding={6}>
      <Card width="100%" maxWidth={400} padding={8}>
        <VStack gap={6}>
          <VStack gap={1}>
            <Heading level={1}>WardWise HMS</Heading>
            <Text color="secondary">Sign in with the account your hospital admin gave you.</Text>
          </VStack>
          {error ? <Banner status="error" title={error} collapsible={false} /> : null}
          <VStack gap={4}>
            <TextInput
              label="Username"
              value={username}
              onChange={setUsername}
              autoComplete="username"
              htmlName="username"
              hasAutoFocus
              onEnter={submit}
            />
            <TextInput
              label="Password"
              type="password"
              value={password}
              onChange={setPassword}
              autoComplete="current-password"
              htmlName="password"
              onEnter={submit}
            />
          </VStack>
          <Button label={isBusy ? 'Signing in…' : 'Sign in'} variant="primary" onClick={submit} isDisabled={!username || !password || isBusy} />
        </VStack>
      </Card>
    </Center>
  );
}
