// Owner/admin screen: staff accounts (add, edit role, disable, reset password) and the activity log of every saved change.
import {useCallback, useEffect, useState} from 'react';
import {Table, pixel} from '@astryxdesign/core/Table';
import {TabList, Tab} from '@astryxdesign/core/TabList';
import {Dialog, DialogHeader} from '@astryxdesign/core/Dialog';
import {FormLayout} from '@astryxdesign/core/FormLayout';
import {TextInput} from '@astryxdesign/core/TextInput';
import {Selector} from '@astryxdesign/core/Selector';
import {Switch} from '@astryxdesign/core/Switch';
import {Button} from '@astryxdesign/core/Button';
import {HStack} from '@astryxdesign/core/HStack';
import {VStack} from '@astryxdesign/core/VStack';
import {Banner} from '@astryxdesign/core/Banner';
import {Token} from '@astryxdesign/core/Token';
import {Text} from '@astryxdesign/core/Text';
import {EmptyState} from '@astryxdesign/core/EmptyState';
import {Page} from '../components/Page';
import {api, type User} from '../lib/api';
import {useStore} from '../store';
import {fmtDay, fmtTime, today, ymd} from '../lib/util';

type AuditEntry = {v: number; ts: number; username: string | null; name: string; role: string | null; message: string};

const when = (ts: number | null) => {
  if (!ts) return 'Never';
  const d = ymd(new Date(ts));
  return d === today() ? `Today, ${fmtTime(ts)}` : `${fmtDay(d)}, ${fmtTime(ts)}`;
};

export default function Users() {
  const {S, me, notify} = useStore();
  const [tab, setTab] = useState('users');
  const [users, setUsers] = useState<User[]>([]);
  const [roles, setRoles] = useState<string[]>([]);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [editing, setEditing] = useState<User | 'new' | null>(null);
  const [error, setError] = useState('');

  const loadUsers = useCallback(async () => {
    try {
      const r = await api<{users: User[]; roles: string[]}>('/users');
      setUsers(r.users);
      setRoles(r.roles);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load users');
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  // The log refreshes whenever the records change (yours or anyone else's).
  useEffect(() => {
    if (tab !== 'activity') return;
    api<{entries: AuditEntry[]}>('/audit?limit=300')
      .then(r => setAudit(r.entries))
      .catch(e => setError(e instanceof Error ? e.message : 'Could not load the activity log'));
  }, [tab, S]);

  const active = users.filter(u => u.active).length;

  return (
    <Page
      title="Users & activity"
      subtitle={`${active} active accounts · every saved change is logged with who made it`}
      actions={<Button label="Add user" variant="primary" onClick={() => setEditing('new')} />}>
      {error ? <Banner status="error" title={error} collapsible={false} /> : null}
      <TabList value={tab} onChange={setTab} hasDivider>
        <Tab value="users" label="Users" />
        <Tab value="activity" label="Activity log" />
      </TabList>

      {tab === 'users' ? (
        <Table
          idKey="id"
          data={users}
          hasHover
          columns={[
            {
              key: 'name',
              header: 'Name',
              width: pixel(220),
              renderCell: u => (
                <VStack gap={0.5}>
                  <Text weight="medium">{u.name}</Text>
                  {u.id === me.id ? <Text type="supporting" color="secondary">You</Text> : null}
                </VStack>
              ),
            },
            {key: 'username', header: 'Username'},
            {key: 'role', header: 'Role'},
            {key: 'active', header: 'Status', renderCell: u => <Token label={u.active ? 'Active' : 'Disabled'} size="sm" color={u.active ? 'green' : 'gray'} />},
            {key: 'lastLogin', header: 'Last sign-in', renderCell: u => when(u.lastLogin)},
            {key: 'act', header: '', align: 'end', renderCell: u => <Button label="Edit" size="sm" variant="ghost" onClick={() => setEditing(u)} />},
          ]}
        />
      ) : (
        <Table
          idKey="v"
          data={audit}
          emptyState={<EmptyState title="No changes yet" description="Saved changes appear here with who made them." isCompact />}
          columns={[
            {key: 'ts', header: 'When', width: pixel(170), renderCell: a => <Text hasTabularNumbers textWrap="nowrap">{when(a.ts)}</Text>},
            {
              key: 'name',
              header: 'By',
              width: pixel(220),
              renderCell: a => (
                <VStack gap={0.5}>
                  <Text weight="medium">{a.name}</Text>
                  {a.role ? <Text type="supporting" color="secondary">{a.role}</Text> : null}
                </VStack>
              ),
            },
            {key: 'message', header: 'Change'},
            {key: 'v', header: 'No.', align: 'end', width: pixel(80), renderCell: a => <Text hasTabularNumbers color="secondary">{a.v}</Text>},
          ]}
        />
      )}

      {editing ? (
        <UserDialog
          user={editing === 'new' ? null : editing}
          roles={roles}
          isSelf={editing !== 'new' && editing.id === me.id}
          onClose={() => setEditing(null)}
          onSaved={msg => {
            setEditing(null);
            notify(msg);
            loadUsers();
          }}
        />
      ) : null}
    </Page>
  );
}

function UserDialog({user, roles, isSelf, onClose, onSaved}: {user: User | null; roles: string[]; isSelf: boolean; onClose: () => void; onSaved: (msg: string) => void}) {
  const {S} = useStore();
  const [doc, setDoc] = useState<string>(user?.doc ?? '');
  const [name, setName] = useState(user?.name ?? '');
  const [username, setUsername] = useState(user?.username ?? '');
  const [role, setRole] = useState(user?.role ?? roles[1] ?? '');
  const [isActive, setIsActive] = useState(user?.active ?? true);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isBusy, setIsBusy] = useState(false);

  const isNew = !user;
  const badUsername = isNew && username.length > 0 && !/^[a-z0-9._-]{3,32}$/.test(username);
  const shortPassword = password.length > 0 && password.length < 8;
  const needsDoc = role === 'Doctor';
  const canSave = !isBusy && name.trim() && role && (!needsDoc || !!doc) && (!isNew || (/^[a-z0-9._-]{3,32}$/.test(username) && password.length >= 8)) && !shortPassword;

  const save = async () => {
    if (!canSave) return;
    setIsBusy(true);
    setError('');
    try {
      if (isNew) {
        await api('/users', {method: 'POST', body: {username, name: name.trim(), role, password, doc: needsDoc ? doc : null}});
        onSaved(`Added ${name.trim()} (${role})`);
      } else {
        const body: Record<string, unknown> = {name: name.trim(), role, active: isActive, doc: needsDoc ? doc : null};
        if (password) body.password = password;
        await api(`/users/${user.id}`, {method: 'PATCH', body});
        onSaved(`Saved ${name.trim()}${password ? '; their password was reset and they were signed out' : ''}`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save');
      setIsBusy(false);
    }
  };

  return (
    <Dialog isOpen onOpenChange={o => !o && onClose()} width={480} purpose="form">
      <VStack gap={4}>
        <DialogHeader
          title={isNew ? 'Add user' : `Edit ${user.name}`}
          subtitle={isNew ? 'They sign in with this username and password.' : `Username: ${user.username}`}
          onOpenChange={o => !o && onClose()}
        />
        {error ? <Banner status="error" title={error} collapsible={false} /> : null}
        <FormLayout>
          <TextInput label="Full name" value={name} onChange={setName} hasAutoFocus />
          {isNew ? (
            <TextInput
              label="Username"
              value={username}
              onChange={v => setUsername(v.toLowerCase())}
              autoComplete="off"
              status={badUsername ? {type: 'error', message: '3 to 32 lowercase letters, digits, dot, dash or underscore'} : undefined}
            />
          ) : null}
          <Selector label="Role" value={role} onChange={v => v && setRole(v)} options={roles} width="100%" isDisabled={isSelf} />
          {needsDoc ? (
            <Selector
              label="Which doctor is this?"
              description="Their OPD queue opens on this doctor's patients, and the activity log shows who they are."
              placeholder="Choose the doctor"
              value={doc || undefined}
              onChange={v => {
                if (!v) return;
                setDoc(v);
                const d = S.doctors.find(x => x.id === v);
                if (d && !name.trim()) setName(d.name);
              }}
              options={S.doctors.map(d => ({value: d.id, label: d.name, description: d.dept}))}
              width="100%"
            />
          ) : null}
          <TextInput
            label={isNew ? 'Password' : 'New password'}
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={setPassword}
            isOptional={!isNew}
            status={shortPassword ? {type: 'error', message: 'At least 8 characters'} : undefined}
          />
          {!isNew ? (
            <Switch
              label="Account active"
              description={isSelf ? 'You cannot disable your own account.' : 'Disabled users cannot sign in.'}
              value={isActive}
              onChange={setIsActive}
              isDisabled={isSelf}
            />
          ) : null}
        </FormLayout>
        <HStack gap={2} hAlign="end">
          <Button label="Cancel" variant="ghost" onClick={onClose} />
          <Button label={isNew ? 'Add user' : 'Save'} variant="primary" onClick={save} isDisabled={!canSave} />
        </HStack>
      </VStack>
    </Dialog>
  );
}
