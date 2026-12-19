// App-wide state: the hospital's records (kept on the server), the signed-in user, undo, routing and the open patient.
// Pages read `S` and change it only through `update(message, draft => { ...mutate draft... })`.
//
// How saving works: an update shows at once, then is sent to the server as an item-level change made
// against the version this browser last saw. If someone else saved first, the server answers 409; we fetch
// their changes and run the update again on top of them. Other users' changes arrive live over /api/events.
import {createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode} from 'react';
import {useToast} from '@astryxdesign/core/Toast';
import {Button} from '@astryxdesign/core/Button';
import {Center} from '@astryxdesign/core/Center';
import {Spinner} from '@astryxdesign/core/Spinner';
import {VStack} from '@astryxdesign/core/VStack';
import {Heading} from '@astryxdesign/core/Heading';
import {Text} from '@astryxdesign/core/Text';
import type {HospitalState} from './lib/types';
import {applyOps, diff, type Ops} from './lib/ops.js';
import {api, ApiError, type User} from './lib/api';
import {LoginScreen} from './components/LoginScreen';

export const ROUTES = [
  'dashboard', 'patients', 'opd', 'ipd', 'billing', 'claims', 'pharmacy', 'lab', 'abdm', 'reports', 'masters', 'users',
] as const;
export type Route = (typeof ROUTES)[number];

export const ADMIN = 'Owner / Admin';
export const ROLES: Record<string, Route[]> = {
  [ADMIN]: [...ROUTES],
  'Front desk': ['opd', 'patients', 'ipd', 'billing'],
  Doctor: ['opd', 'ipd', 'patients', 'lab'],
  Nurse: ['ipd', 'patients'],
  'Billing & TPA desk': ['billing', 'claims', 'patients', 'ipd'],
  Pharmacist: ['pharmacy', 'patients'],
  'Lab technician': ['lab', 'patients'],
};

/** Take the next number from a sequence inside an update: nextId(d, 'bn', 'B') → 'B30731'. */
export function nextId(d: HospitalState, key: keyof HospitalState['seq'], prefix: string) {
  const n = d.seq[key] ?? 1;
  d.seq[key] = n + 1;
  return prefix + n;
}

function routeFromHash(): Route {
  const h = location.hash.replace('#', '') as Route;
  return ROUTES.includes(h) ? h : 'dashboard';
}

export type SyncStatus = 'live' | 'saving' | 'offline';

interface StoreValue {
  S: HospitalState;
  update: (message: string, fn: (draft: HospitalState) => void) => void;
  undo: () => void;
  canUndo: boolean;
  /** Owner/admin only: replace every record with fresh sample data. */
  reset: () => Promise<void>;
  route: Route;
  go: (r: Route) => void;
  me: User;
  role: string;
  isAdmin: boolean;
  logout: () => void;
  sync: SyncStatus;
  /** Opens the patient profile drawer from any page. */
  openPatient: (id: string | null) => void;
  patientId: string | null;
  /** Ticks every 30 s so timers (IRDAI clocks, waiting times) stay current. */
  now: number;
  notify: (message: string) => void;
}

type Pending =
  | {kind: 'edit'; message: string; fn: (d: HospitalState) => void; from: HospitalState; next: HospitalState}
  | {kind: 'undo'};
type UndoEntry = {message: string; inverse: Ops};
type Phase = 'loading' | 'login' | 'ready' | 'error';

const Ctx = createContext<StoreValue | null>(null);

export function StoreProvider({children}: {children: ReactNode}) {
  const showToast = useToast();
  const [phase, setPhase] = useState<Phase>('loading');
  const [me, setMe] = useState<User | null>(null);
  const [view, setView] = useState<HospitalState | null>(null);
  const viewRef = useRef<HospitalState | null>(null);
  /** The server's state at version v, as far as this browser knows. */
  const base = useRef<{v: number; S: HospitalState} | null>(null);
  const pending = useRef<Pending[]>([]);
  const inFlight = useRef(false);
  const needPull = useRef(false);
  const undoStack = useRef<UndoEntry[]>([]);
  const [canUndo, setCanUndo] = useState(false);
  const [sync, setSync] = useState<SyncStatus>('live');
  const [route, setRoute] = useState<Route>(routeFromHash);
  const [patientId, setPatientId] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());

  const notify = useCallback((message: string) => showToast({body: message}), [showToast]);

  const show = useCallback((s: HospitalState) => {
    viewRef.current = s;
    setView(s);
  }, []);

  /** What the user sees: the server state with their unsaved edits on top. */
  const recompute = useCallback(() => {
    let s = base.current!.S;
    for (const p of pending.current) {
      if (p.kind !== 'edit') continue;
      const d = structuredClone(s);
      try {
        p.fn(d);
        s = d;
      } catch {
        /* an edit that no longer applies is dropped when it is sent */
      }
    }
    show(s);
  }, [show]);

  const signedOut = useCallback(() => {
    pending.current = [];
    undoStack.current = [];
    setCanUndo(false);
    setMe(null);
    setPhase('login');
  }, []);

  const boot = useCallback(async () => {
    try {
      const m = await api<{user: User}>('/me');
      const st = await api<{v: number; state: HospitalState}>('/state');
      base.current = {v: st.v, S: st.state};
      pending.current = [];
      undoStack.current = [];
      setCanUndo(false);
      setMe(m.user);
      show(st.state);
      setSync('live');
      setPhase('ready');
    } catch (e) {
      setPhase(e instanceof ApiError && e.status === 401 ? 'login' : 'error');
    }
  }, [show]);

  useEffect(() => {
    boot();
  }, [boot]);

  /** Brings `base` up to the server's latest version. */
  const pull = useCallback(async () => {
    const b = base.current!;
    const r = await api<{v: number; changes?: {v: number; ops: Ops}[]; state?: HospitalState}>(`/changes?since=${b.v}`);
    if (r.state) {
      base.current = {v: r.v, S: r.state};
      undoStack.current = []; // after a full reload, older undo steps may no longer fit
      setCanUndo(false);
    } else {
      let S = b.S;
      for (const c of r.changes || []) S = applyOps(S, c.ops);
      base.current = {v: r.v, S};
    }
    recompute();
  }, [recompute]);

  const flush = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    let conflicts = 0;
    try {
      while (pending.current.length) {
        setSync('saving');
        const p = pending.current[0];
        const b = base.current!;
        let next: HospitalState;
        let message: string;
        let undoEntry: UndoEntry | undefined;
        if (p.kind === 'undo') {
          undoEntry = undoStack.current.pop();
          setCanUndo(undoStack.current.length > 0);
          if (!undoEntry) {
            pending.current.shift();
            continue;
          }
          next = applyOps(b.S, undoEntry.inverse);
          message = `Undo: ${undoEntry.message}`;
        } else {
          message = p.message;
          if (p.from === b.S) next = p.next;
          else {
            next = structuredClone(b.S);
            try {
              p.fn(next);
            } catch (e) {
              console.error(e);
              pending.current.shift();
              notify(`Not saved: "${p.message}" no longer fits the latest data`);
              recompute();
              continue;
            }
          }
        }
        const ops = diff(b.S, next);
        if (!ops) {
          pending.current.shift();
          continue;
        }
        try {
          const r = await api<{v: number}>('/changes', {method: 'POST', body: {base: b.v, ops, message}});
          base.current = {v: r.v, S: next};
          pending.current.shift();
          conflicts = 0;
          if (p.kind === 'edit') {
            undoStack.current.push({message, inverse: diff(next, b.S)!});
            if (undoStack.current.length > 25) undoStack.current.shift();
            setCanUndo(true);
          } else {
            recompute();
            notify(message);
          }
        } catch (e) {
          if (undoEntry) {
            undoStack.current.push(undoEntry);
            setCanUndo(true);
          }
          if (e instanceof ApiError && e.status === 409 && conflicts++ < 5) {
            await pull();
            continue;
          }
          if (e instanceof ApiError && e.status === 401) {
            signedOut();
            notify('Your session ended, so your last change was not saved. Sign in again.');
            return;
          }
          if (e instanceof ApiError && e.status === 0) {
            setSync('offline');
            setTimeout(() => flush(), 4000);
            return;
          }
          pending.current.shift();
          recompute();
          notify(`Not saved: ${e instanceof Error ? e.message : 'server error'}`);
        }
      }
      setSync('live');
      if (needPull.current) {
        needPull.current = false;
        await pull();
      }
    } catch {
      setSync('offline');
    } finally {
      inFlight.current = false;
    }
  }, [notify, pull, recompute, signedOut]);

  const undo = useCallback(() => {
    if (!undoStack.current.length && !pending.current.some(p => p.kind === 'edit')) return;
    pending.current.push({kind: 'undo'});
    flush();
  }, [flush]);

  const update = useCallback(
    (message: string, fn: (draft: HospitalState) => void) => {
      const from = viewRef.current!;
      const next = structuredClone(from);
      fn(next);
      pending.current.push({kind: 'edit', message, fn, from, next});
      show(next);
      if (message)
        showToast({
          body: message,
          uniqueID: 'update',
          autoHideDuration: 8000,
          endContent: <Button label="Undo" variant="ghost" size="sm" onClick={() => undo()} />,
        });
      flush();
    },
    [show, showToast, undo, flush],
  );

  // Live updates from other users.
  useEffect(() => {
    if (phase !== 'ready') return;
    const es = new EventSource('/api/events');
    const onVersion = (ev: MessageEvent) => {
      const d = JSON.parse(ev.data) as {v: number};
      setSync(s => (s === 'offline' ? 'live' : s));
      if (!base.current || d.v <= base.current.v) return;
      if (inFlight.current) needPull.current = true;
      else
        pull().catch(e => {
          if (e instanceof ApiError && e.status === 401) signedOut();
        });
    };
    es.addEventListener('change', onVersion);
    es.addEventListener('hello', onVersion);
    es.onerror = () => {
      setSync(s => (s === 'saving' ? s : 'offline'));
      if (es.readyState === EventSource.CLOSED)
        api('/me').catch(e => {
          if (e instanceof ApiError && e.status === 401) signedOut();
        });
    };
    return () => es.close();
  }, [phase, pull, signedOut]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    const onHash = () => setRoute(routeFromHash());
    addEventListener('hashchange', onHash);
    return () => {
      clearInterval(t);
      removeEventListener('hashchange', onHash);
    };
  }, []);

  const reset = useCallback(async () => {
    try {
      await api('/reset', {method: 'POST'});
      pending.current = [];
      await pull();
      showToast({body: 'All records reset to the sample hospital', uniqueID: 'update'});
    } catch (e) {
      notify(`Reset failed: ${e instanceof Error ? e.message : 'error'}`);
    }
  }, [pull, showToast, notify]);

  const logout = useCallback(() => {
    api('/logout', {method: 'POST'}).catch(() => {});
    signedOut();
  }, [signedOut]);

  const go = useCallback((r: Route) => {
    location.hash = r;
    setRoute(r);
  }, []);

  const role = me?.role ?? '';
  const value = useMemo<StoreValue | null>(
    () =>
      view && me
        ? {S: view, update, undo, canUndo, reset, route, go, me, role, isAdmin: role === ADMIN, logout, sync, openPatient: setPatientId, patientId, now, notify}
        : null,
    [view, me, update, undo, canUndo, reset, route, go, role, logout, sync, patientId, now, notify],
  );

  if (phase === 'login') return <LoginScreen onSignedIn={boot} />;
  if (phase === 'error')
    return (
      <Center height="100vh" padding={6}>
        <VStack gap={3} hAlign="center">
          <Heading level={2}>Cannot reach the hospital server</Heading>
          <Text color="secondary">Check that the server is running, then try again.</Text>
          <Button
            label="Try again"
            variant="primary"
            onClick={() => {
              setPhase('loading');
              boot();
            }}
          />
        </VStack>
      </Center>
    );
  if (phase === 'loading' || !value)
    return (
      <Center height="100vh">
        <Spinner size="lg" label="Loading hospital records" />
      </Center>
    );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useStore outside StoreProvider');
  return v;
}
