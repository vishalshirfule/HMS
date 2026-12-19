// App frame from the Astryx shell-nav template: top bar with patient search, side navigation, page area.
import {useEffect, useMemo, useState, type ComponentType} from 'react';
import * as stylex from '@stylexjs/stylex';
import {AppShell} from '@astryxdesign/core/AppShell';
import {TopNav, TopNavHeading} from '@astryxdesign/core/TopNav';
import {SideNav, SideNavItem, SideNavSection} from '@astryxdesign/core/SideNav';
import {CommandPalette} from '@astryxdesign/core/CommandPalette';
import {createStaticSource} from '@astryxdesign/core/Typeahead';
import {TextInput} from '@astryxdesign/core/TextInput';
import {IconButton} from '@astryxdesign/core/IconButton';
import {Icon} from '@astryxdesign/core/Icon';
import {Badge} from '@astryxdesign/core/Badge';
import {Token} from '@astryxdesign/core/Token';
import {StackItem} from '@astryxdesign/core/Stack';
import {DropdownMenu, DropdownMenuItem} from '@astryxdesign/core/DropdownMenu';
import {useHotkeys} from '@astryxdesign/core/hooks';
import {
  Squares2X2Icon, UsersIcon, ClipboardDocumentListIcon, BuildingOffice2Icon, BanknotesIcon, ShieldCheckIcon,
  ArchiveBoxIcon, BeakerIcon, LinkIcon, ChartBarIcon, AdjustmentsHorizontalIcon, MagnifyingGlassIcon, ArrowUturnLeftIcon,
  UserGroupIcon,
} from '@heroicons/react/24/outline';
import {ADMIN, ROLES, useStore, type Route} from './store';
import {ChangePasswordDialog, ConfirmResetDialog} from './components/AccountDialogs';
import Users from './pages/Users';
import {PatientDrawer} from './components/PatientDrawer';
import Dashboard from './pages/Dashboard';
import Patients from './pages/Patients';
import Opd from './pages/Opd';
import Ipd from './pages/Ipd';
import Billing from './pages/Billing';
import Claims from './pages/Claims';
import Pharmacy from './pages/Pharmacy';
import Lab from './pages/Lab';
import Abdm from './pages/Abdm';
import Reports from './pages/Reports';
import Masters from './pages/Masters';
import {billDue, billRefund, today} from './lib/util';

const searchStyles = stylex.create({field: {width: 280}});

const PAGES: Record<Route, {label: string; icon: ComponentType; page: ComponentType; group: string}> = {
  dashboard: {label: 'Dashboard', icon: Squares2X2Icon, page: Dashboard, group: 'Today'},
  patients: {label: 'Patients', icon: UsersIcon, page: Patients, group: 'Today'},
  opd: {label: 'OPD queue', icon: ClipboardDocumentListIcon, page: Opd, group: 'Care'},
  ipd: {label: 'Wards & IPD', icon: BuildingOffice2Icon, page: Ipd, group: 'Care'},
  lab: {label: 'Laboratory', icon: BeakerIcon, page: Lab, group: 'Care'},
  pharmacy: {label: 'Pharmacy', icon: ArchiveBoxIcon, page: Pharmacy, group: 'Care'},
  billing: {label: 'Billing', icon: BanknotesIcon, page: Billing, group: 'Money'},
  claims: {label: 'Insurance & claims', icon: ShieldCheckIcon, page: Claims, group: 'Money'},
  abdm: {label: 'ABDM', icon: LinkIcon, page: Abdm, group: 'Compliance'},
  reports: {label: 'Reports', icon: ChartBarIcon, page: Reports, group: 'Compliance'},
  masters: {label: 'Masters', icon: AdjustmentsHorizontalIcon, page: Masters, group: 'Compliance'},
  users: {label: 'Users & activity', icon: UserGroupIcon, page: Users, group: 'Admin'},
};
const GROUPS = ['Today', 'Care', 'Money', 'Compliance', 'Admin'];
const SYNC = {live: {label: 'Live', color: 'green'}, saving: {label: 'Saving…', color: 'gray'}, offline: {label: 'Offline · retrying', color: 'orange'}} as const;

export default function App() {
  const {S, route, go, role, me, isAdmin, logout, sync, undo, canUndo, openPatient} = useStore();
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isPasswordOpen, setIsPasswordOpen] = useState(false);
  const [isResetOpen, setIsResetOpen] = useState(false);
  const allowed = ROLES[role] || ROLES[ADMIN].filter(r => r !== 'users' && r !== 'masters');
  const current: Route = allowed.includes(route) ? route : allowed[0];
  const Current = PAGES[current].page;
  useEffect(() => {
    document.title = `${PAGES[current].label} · ${S.hosp.name}`;
  }, [current, S.hosp.name]);

  const source = useMemo(
    () => createStaticSource(S.patients.map(p => ({id: p.id, label: `${p.name} · ${p.id} · ${p.phone}${p.abha ? ' · ABHA ' + p.abha : ''}`}))),
    [S.patients],
  );
  const open = () => setIsSearchOpen(true);
  useHotkeys([
    {keys: 'meta+k', onPress: open, allowInInputs: true},
    {keys: 'ctrl+k', onPress: open, allowInInputs: true},
  ]);

  // Counts that need someone's attention, shown beside the nav items.
  const t = today();
  const counts: Partial<Record<Route, number>> = {
    opd: S.visits.filter(v => v.day === t && v.status === 'Waiting').length,
    claims: S.claims.filter(c => ['Pre-auth sent', 'Query raised', 'Discharge approval'].includes(c.stage)).length,
    lab: S.labs.filter(o => o.status !== 'Verified').length,
    pharmacy: S.visits.filter(v => v.rxStatus === 'Pending').length,
    billing: S.bills.filter(b => billDue(b) > 0 || billRefund(b) > 0).length,
  };

  return (
    <>
      <AppShell
        contentPadding={0}
        topNav={
          <TopNav
            label="Hospital top bar"
            heading={<TopNavHeading heading={S.hosp.name} subheading={S.hosp.tag} headerEndContent={<Token label="Sample data" size="sm" color="yellow" />} />}
            endContent={
              <>
                <StackItem size="fill" xstyle={searchStyles.field} onClick={open}>
                  <TextInput
                    label="Search patients"
                    isLabelHidden
                    size="sm"
                    width="100%"
                    startIcon={MagnifyingGlassIcon}
                    placeholder="Search patient, UHID, phone, ABHA  (Ctrl K)"
                    value=""
                    onChange={() => {}}
                  />
                </StackItem>
                <Token label={SYNC[sync].label} size="sm" color={SYNC[sync].color} />
                <IconButton
                  label="Undo last change"
                  tooltip="Undo last change"
                  variant="ghost"
                  isDisabled={!canUndo}
                  icon={<Icon icon={ArrowUturnLeftIcon} size="sm" />}
                  onClick={undo}
                />
                <DropdownMenu button={{label: `${me.name} · ${role}`, size: 'sm', variant: 'ghost'}} alignment="end">
                  <DropdownMenuItem label="Change password" onClick={() => setIsPasswordOpen(true)} />
                  {isAdmin ? (
                    <DropdownMenuItem label="Reset to sample data" description="Replaces every record for all users" onClick={() => setIsResetOpen(true)} />
                  ) : null}
                  <DropdownMenuItem label="Sign out" onClick={logout} />
                </DropdownMenu>
              </>
            }
          />
        }
        sideNav={
          <SideNav resizable={{defaultWidth: 248, minWidth: 200, maxWidth: 360}}>
            {GROUPS.map(g => {
              const items = (Object.keys(PAGES) as Route[]).filter(r => PAGES[r].group === g && allowed.includes(r));
              if (!items.length) return null;
              return (
                <SideNavSection key={g} title={g}>
                  {items.map(r => (
                    <SideNavItem
                      key={r}
                      label={PAGES[r].label}
                      icon={PAGES[r].icon}
                      href={'#' + r}
                      isSelected={r === current}
                      onClick={e => {
                        e.preventDefault();
                        go(r);
                      }}
                      endContent={counts[r] ? <Badge label={String(counts[r])} variant={r === 'claims' ? 'warning' : 'neutral'} /> : undefined}
                    />
                  ))}
                </SideNavSection>
              );
            })}
          </SideNav>
        }>
        <Current />
      </AppShell>
      <CommandPalette
        isOpen={isSearchOpen}
        onOpenChange={setIsSearchOpen}
        searchSource={source}
        label="Search patients"
        emptyBootstrapText="Type a name, UHID, phone or ABHA number"
        onValueChange={id => {
          setIsSearchOpen(false);
          openPatient(id);
        }}
      />
      <PatientDrawer />
      <ChangePasswordDialog isOpen={isPasswordOpen} onOpenChange={setIsPasswordOpen} />
      {isAdmin ? <ConfirmResetDialog isOpen={isResetOpen} onOpenChange={setIsResetOpen} /> : null}
    </>
  );
}
