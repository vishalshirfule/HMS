// Patient self-service portal (opened at /portal): sign in with mobile + OTP, then book OPD appointments and see
// visits, prescriptions, lab reports and bills for the patients registered on that mobile.
import {useCallback, useEffect, useMemo, useState} from 'react';
import {VStack} from '@astryxdesign/core/VStack';
import {HStack} from '@astryxdesign/core/HStack';
import {StackItem} from '@astryxdesign/core/Stack';
import {Center} from '@astryxdesign/core/Center';
import {Section} from '@astryxdesign/core/Section';
import {Text} from '@astryxdesign/core/Text';
import {Button} from '@astryxdesign/core/Button';
import {Banner} from '@astryxdesign/core/Banner';
import {Spinner} from '@astryxdesign/core/Spinner';
import {DropdownMenu, DropdownMenuDivider, DropdownMenuItem} from '@astryxdesign/core/DropdownMenu';
import {HospitalMark} from '../components/Brand';
import {portal, type PortalMe} from './api';
import {errorText, firstName, isUnauthorised, PortalContext, type PortalSession} from './common';
import {PortalLogin} from './PortalLogin';
import {ChooseProfile, PortalRegister} from './PortalRegister';
import {PortalHome} from './PortalHome';

const PID_KEY = 'hms-portal-pid';
const readPid = () => {
  try {
    return sessionStorage.getItem(PID_KEY) || '';
  } catch {
    return '';
  }
};
const writePid = (pid: string) => {
  try {
    if (pid) sessionStorage.setItem(PID_KEY, pid);
    else sessionStorage.removeItem(PID_KEY);
  } catch {
    // Private browsing may block storage; the choice then lasts until reload.
  }
};

type View = {k: 'loading'} | {k: 'offline'; msg: string} | {k: 'login'} | {k: 'register'; isFirst: boolean} | {k: 'choose'} | {k: 'home'; pid: string};

export default function PortalApp() {
  const [me, setMe] = useState<PortalMe | null>(null);
  const [view, setView] = useState<View>({k: 'loading'});
  const [pid, setPid] = useState(readPid);
  const [newUhid, setNewUhid] = useState('');

  const choose = useCallback((id: string) => {
    setPid(id);
    writePid(id);
    setView({k: 'home', pid: id});
  }, []);

  /** Where to go once we know who is signed in. */
  const route = useCallback(
    (m: PortalMe) => {
      setMe(m);
      if (m.hosp?.name) document.title = `${m.hosp.name} · Patient portal`;
      const stored = readPid();
      if (!m.profiles.length) setView({k: 'register', isFirst: true});
      else if (stored && m.profiles.some(p => p.id === stored)) choose(stored);
      else if (m.profiles.length === 1) choose(m.profiles[0].id);
      else setView({k: 'choose'});
    },
    [choose],
  );

  const toLogin = useCallback(() => {
    setMe(null);
    setPid('');
    writePid('');
    setNewUhid('');
    setView({k: 'login'});
  }, []);

  const check = useCallback(() => {
    setView({k: 'loading'});
    portal
      .me()
      .then(route)
      .catch(e => (isUnauthorised(e) ? toLogin() : setView({k: 'offline', msg: errorText(e)})));
  }, [route, toLogin]);

  useEffect(check, [check]);

  const fail = useCallback(
    (e: unknown) => {
      if (isUnauthorised(e)) toLogin();
      return errorText(e);
    },
    [toLogin],
  );

  const signOut = async () => {
    try {
      await portal.logout();
    } catch {
      // Signing out locally is enough if the server cannot be reached.
    }
    toLogin();
  };

  const session = useMemo<PortalSession | null>(() => (me ? {me, fail} : null), [me, fail]);

  if (view.k === 'loading') {
    return (
      <Center minHeight="100vh">
        <Spinner size="xl" label="Opening the patient portal…" />
      </Center>
    );
  }
  if (view.k === 'offline') {
    return (
      <Center minHeight="100vh" padding={4}>
        <VStack gap={3} maxWidth={480} width="100%">
          <Banner status="error" title="The patient portal is not reachable" description={view.msg} collapsible={false} />
          <Button label="Try again" variant="primary" size="lg" onClick={check} />
        </VStack>
      </Center>
    );
  }
  if (view.k === 'login' || !session || !me) return <PortalLogin onSignedIn={route} />;

  const current = me.profiles.find(p => p.id === pid);
  const addMember = () => setView({k: 'register', isFirst: false});

  return (
    <PortalContext.Provider value={session}>
      <VStack minHeight="100vh">
        <Section dividers={['bottom']} padding={3}>
          <Center axis="horizontal">
            <HStack gap={3} vAlign="center" wrap="wrap" width="100%" maxWidth={1080}>
              <HospitalMark size={36} />
              <StackItem size="fill">
                <VStack gap={0}>
                  <Text weight="semibold" maxLines={1}>
                    {me.hosp?.name || 'Hospital'}
                  </Text>
                  <Text type="supporting" color="secondary">
                    Patient portal
                  </Text>
                </VStack>
              </StackItem>
              <HStack gap={1} vAlign="center">
                {me.profiles.length ? (
                  <DropdownMenu button={{label: current ? firstName(current.name) : 'Patients', size: 'sm', variant: 'ghost'}} alignment="end">
                    {me.profiles.map(p => (
                      <DropdownMenuItem
                        key={p.id}
                        label={p.id === pid ? `${p.name} (viewing)` : p.name}
                        description={`${p.age} y · ${p.sex} · ${p.id}`}
                        onClick={() => choose(p.id)}
                      />
                    ))}
                    <DropdownMenuDivider />
                    <DropdownMenuItem label="Add family member" description="Register someone else on this mobile" onClick={addMember} />
                  </DropdownMenu>
                ) : null}
                <Button label="Sign out" variant="ghost" size="sm" onClick={signOut} />
              </HStack>
            </HStack>
          </Center>
        </Section>

        <Center axis="horizontal" paddingInline={4} paddingBlock={5}>
          <VStack gap={5} width="100%" maxWidth={1080}>
            {view.k === 'register' ? (
              <Center axis="horizontal">
                <PortalRegister
                  isFirst={view.isFirst}
                  onCancel={view.isFirst ? undefined : () => (current ? setView({k: 'home', pid}) : setView({k: 'choose'}))}
                  onDone={(p, profiles) => {
                    setMe({...me, profiles});
                    setNewUhid(p.id);
                    choose(p.id);
                  }}
                />
              </Center>
            ) : null}
            {view.k === 'choose' ? <ChooseProfile profiles={me.profiles} onChoose={choose} onAdd={addMember} /> : null}
            {view.k === 'home' ? <PortalHome pid={view.pid} newUhid={newUhid} onDismissNew={() => setNewUhid('')} /> : null}
          </VStack>
        </Center>

        <Center axis="horizontal" paddingInline={4} paddingBlockEnd={6}>
          <Text type="supporting" color="secondary" justify="center">
            {`${me.hosp?.name || 'Hospital'}${me.hosp?.phone ? ` · Reception ${me.hosp.phone}` : ''} · Signed in as ${me.phone} · In an emergency, come straight to the hospital or call 108.`}
          </Text>
        </Center>
      </VStack>
    </PortalContext.Provider>
  );
}
