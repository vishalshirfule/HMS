// Patient portal (the site's home page). Anyone can see doctors and free times and book (confirming with an OTP);
// signing in opens the patient's own appointments, prescriptions, lab reports and bills.
// Screens live in the URL hash (#/book, #/signin, #/account …) so the phone's Back button works.
import {useCallback, useEffect, useMemo, useState} from 'react';
import {Center} from '@astryxdesign/core/Center';
import {Button} from '@astryxdesign/core/Button';
import {Banner} from '@astryxdesign/core/Banner';
import {Spinner} from '@astryxdesign/core/Spinner';
import {DropdownMenu, DropdownMenuDivider, DropdownMenuItem} from '@astryxdesign/core/DropdownMenu';
import {api} from '../lib/api';
import {portal, type Branding, type PortalMe, type PublicDoctor} from './api';
import {errorText, firstName, isUnauthorised, PortalContext, type PortalSession} from './common';
import {PortalLogin} from './PortalLogin';
import {ChooseProfile, PortalRegister} from './PortalRegister';
import {PortalHome} from './PortalHome';
import {PortalShell} from './Shell';
import {Landing} from './Landing';
import {BookingFlow} from './BookingFlow';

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

type Route = {k: 'home'} | {k: 'book'; doc?: string} | {k: 'signin'} | {k: 'account'} | {k: 'register'} | {k: 'choose'};

function parseHash(): Route {
  const parts = location.hash.replace(/^#\/?/, '').split('/');
  switch (parts[0]) {
    case 'book':
      return {k: 'book', doc: parts[1] || undefined};
    case 'signin':
      return {k: 'signin'};
    case 'account':
      return {k: 'account'};
    case 'register':
      return {k: 'register'};
    case 'choose':
      return {k: 'choose'};
    default:
      return {k: 'home'};
  }
}

const hashOf = (r: Route) => (r.k === 'home' ? '#/' : r.k === 'book' ? `#/book${r.doc ? '/' + r.doc : ''}` : `#/${r.k}`);

export default function PortalApp() {
  const [route, setRoute] = useState<Route>(parseHash);
  const [me, setMe] = useState<PortalMe | null>(null);
  const [isChecking, setIsChecking] = useState(true);
  const [doctors, setDoctors] = useState<PublicDoctor[] | null>(null);
  const [hosp, setHosp] = useState<Partial<Branding>>({});
  const [loadError, setLoadError] = useState('');
  const [pid, setPid] = useState(readPid);
  const [newUhid, setNewUhid] = useState('');

  useEffect(() => {
    const onHash = () => setRoute(parseHash());
    addEventListener('hashchange', onHash);
    return () => removeEventListener('hashchange', onHash);
  }, []);

  const go = useCallback((r: Route) => {
    const h = hashOf(r);
    if (location.hash !== h) location.hash = h;
    setRoute(r);
  }, []);

  const loadDoctors = useCallback(() => {
    setLoadError('');
    portal
      .doctors()
      .then(r => {
        setDoctors(r.doctors);
        setHosp(r.hosp);
        if (r.hosp?.name) document.title = `${r.hosp.name} · Book an appointment`;
      })
      .catch(e => setLoadError(errorText(e)));
  }, []);

  // Fresh free times whenever the patient comes back to the home page or starts a booking.
  useEffect(() => {
    if (route.k === 'home' || route.k === 'book') loadDoctors();
  }, [route.k, loadDoctors]);

  // The hospital's name and contact details for the header on every screen, including sign-in.
  useEffect(() => {
    api<Branding>('/branding')
      .then(b => setHosp(h => ({...b, ...h})))
      .catch(() => {});
  }, []);

  useEffect(() => {
    portal
      .me()
      .then(setMe)
      .catch(() => setMe(null))
      .finally(() => setIsChecking(false));
  }, []);

  const choose = useCallback(
    (id: string) => {
      setPid(id);
      writePid(id);
      go({k: 'account'});
    },
    [go],
  );

  /** After signing in from the sign-in page: register, choose a patient, or open the account. */
  const afterSignIn = useCallback(
    (m: PortalMe) => {
      setMe(m);
      const stored = readPid();
      if (!m.profiles.length) go({k: 'register'});
      else if (stored && m.profiles.some(p => p.id === stored)) choose(stored);
      else if (m.profiles.length === 1) choose(m.profiles[0].id);
      else go({k: 'choose'});
    },
    [go, choose],
  );

  const toSignedOut = useCallback(() => {
    setMe(null);
    setPid('');
    writePid('');
    setNewUhid('');
  }, []);

  const fail = useCallback(
    (e: unknown) => {
      if (isUnauthorised(e)) {
        toSignedOut();
        go({k: 'signin'});
      }
      return errorText(e);
    },
    [toSignedOut, go],
  );

  const signOut = async () => {
    try {
      await portal.logout();
    } catch {
      // Signing out locally is enough if the server cannot be reached.
    }
    toSignedOut();
    go({k: 'home'});
  };

  const session = useMemo<PortalSession | null>(() => (me ? {me, fail} : null), [me, fail]);
  const current = me?.profiles.find(p => p.id === pid) ?? (me?.profiles.length === 1 ? me.profiles[0] : undefined);
  const hospName = hosp.name || me?.hosp?.name || 'Hospital';

  const actions = me ? (
    <DropdownMenu button={{label: current ? firstName(current.name) : 'My account', size: 'sm', variant: 'secondary'}} alignment="end">
      {me.profiles.map(p => (
        <DropdownMenuItem key={p.id} label={p.id === current?.id ? `${p.name} (open)` : p.name} description={`${p.age} y · ${p.sex} · ${p.id}`} onClick={() => choose(p.id)} />
      ))}
      {me.profiles.length ? <DropdownMenuDivider /> : null}
      <DropdownMenuItem label="Book an appointment" onClick={() => go({k: 'book'})} />
      <DropdownMenuItem label="Register a family member" onClick={() => go({k: 'register'})} />
      <DropdownMenuDivider />
      <DropdownMenuItem label="Sign out" description={me.phone} onClick={signOut} />
    </DropdownMenu>
  ) : route.k !== 'signin' ? (
    <Button label="Sign in" size="sm" variant="secondary" onClick={() => go({k: 'signin'})} />
  ) : null;

  let body;
  if (isChecking || ((route.k === 'home' || route.k === 'book') && !doctors && !loadError)) {
    body = (
      <Center padding={10}>
        <Spinner size="lg" label="Loading…" />
      </Center>
    );
  } else if ((route.k === 'home' || route.k === 'book') && loadError) {
    body = <Banner status="error" title="Could not load the doctors' free times" description={loadError} collapsible={false} endContent={<Button label="Try again" size="sm" onClick={loadDoctors} />} />;
  } else if (route.k === 'home') {
    body = <Landing hosp={hosp} doctors={doctors || []} onBook={doc => go({k: 'book', doc})} onSignIn={() => go(me ? {k: 'account'} : {k: 'signin'})} />;
  } else if (route.k === 'book') {
    body = (
      <BookingFlow
        key={route.doc || 'any'}
        doctors={doctors || []}
        initialDoc={route.doc}
        me={me}
        defaultPid={current?.id}
        onSignedIn={setMe}
        onDone={b => {
          setPid(b.pid);
          writePid(b.pid);
        }}
        onOpenAccount={choose}
      />
    );
  } else if (!me || !session) {
    body = <PortalLogin onSignedIn={afterSignIn} onBook={() => go({k: 'book'})} />;
  } else if (route.k === 'register') {
    body = (
      <Center axis="horizontal">
        <PortalRegister
          isFirst={!me.profiles.length}
          onCancel={me.profiles.length ? () => go({k: 'account'}) : undefined}
          onDone={(p, profiles) => {
            setMe({...me, profiles});
            setNewUhid(p.id);
            choose(p.id);
          }}
        />
      </Center>
    );
  } else if (route.k === 'choose' || !current) {
    body = me.profiles.length ? <ChooseProfile profiles={me.profiles} onChoose={choose} onAdd={() => go({k: 'register'})} /> : (
      <PortalRegister isFirst onDone={(p, profiles) => {
        setMe({...me, profiles});
        setNewUhid(p.id);
        choose(p.id);
      }} />
    );
  } else {
    body = <PortalHome pid={current.id} newUhid={newUhid} onDismissNew={() => setNewUhid('')} onBook={() => go({k: 'book'})} />;
  }

  return (
    <PortalShell hospName={hospName} onHome={() => go({k: 'home'})} actions={actions}>
      {/* One wrapper whether or not someone is signed in, so signing in mid-booking keeps the booking. */}
      <PortalContext.Provider value={session}>{body}</PortalContext.Provider>
    </PortalShell>
  );
}
