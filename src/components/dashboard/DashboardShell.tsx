'use client';

import {useEffect, useState, useTransition} from 'react';
import Image from 'next/image';
import {
  Bell, BookOpen, CalendarDays, CheckSquare, Database, FileBarChart, Flag, GraduationCap,
  Home, ImageIcon, MailPlus, Menu, Network, PanelLeftClose, PanelLeftOpen, Settings, Users, X
} from 'lucide-react';
import {useTranslations} from 'next-intl';
import {Link, usePathname} from '@/i18n/navigation';
import {DEMO_PERSONAS, NOTIFICATIONS} from '@/data/dashboard';
import type {SessionUser} from '@/data/types';
import type {NavKey} from '@/lib/permissions';
import {cn} from '@/lib/utils';
import {useDashboardStore} from '@/lib/dashboard-store';
import {switchPersona} from '@/lib/session-actions';
import {LanguageSwitcher} from '@/components/ui/Chrome';
import {BadgeScoreButton} from './BadgeScoreButton';

const NAV: Record<NavKey, {href: string; icon: typeof Home}> = {
  dashboard: {href: '/dashboard', icon: Home},
  runs: {href: '/dashboard/runs', icon: CalendarDays},
  training: {href: '/dashboard/training', icon: GraduationCap},
  host: {href: '/dashboard/host', icon: Flag},
  approvals: {href: '/dashboard/approvals', icon: CheckSquare},
  hubs: {href: '/dashboard/hubs', icon: Network},
  media: {href: '/dashboard/media', icon: ImageIcon},
  people: {href: '/dashboard/people', icon: Users},
  report: {href: '/dashboard/report', icon: FileBarChart},
  resources: {href: '/dashboard/resources', icon: BookOpen},
  invite: {href: '/dashboard/invite', icon: MailPlus},
  data: {href: '/data', icon: Database},
  notifications: {href: '/dashboard/notifications', icon: Bell},
  settings: {href: '/dashboard/settings', icon: Settings},
};

const SIDEBAR_PREFERENCE_KEY = 'cityzens.dashboard.sidebar-collapsed';

function audienceFor(user: SessionUser) {
  return [user.earnedLevel, ...user.staffRoles, 'all'];
}

export function DashboardShell({
  user,
  hubName,
  navKeys,
  children,
}: {
  user: SessionUser;
  hubName: string | null;
  navKeys: NavKey[];
  children: React.ReactNode;
}) {
  const t = useTranslations('Dashboard');
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [switchingPersona, startPersonaSwitch] = useTransition();
  const trainingRoute = pathname.startsWith('/dashboard/training');
  const [collapsed, setCollapsed] = useState(trainingRoute);
  const {state} = useDashboardStore();
  const unread = NOTIFICATIONS.filter((item) =>
    item.audience.some((role) => audienceFor(user).includes(role))
      && !state.readNotifications.includes(item.id),
  ).length;

  const labels = [
    t(`roles.${user.earnedLevel}`),
    ...user.staffRoles.map((role) => t(`roles.${role}`)),
  ];

  useEffect(() => {
    if (trainingRoute) {
      setCollapsed(true);
      return;
    }

    setCollapsed(window.localStorage.getItem(SIDEBAR_PREFERENCE_KEY) === 'true');
  }, [trainingRoute]);

  function toggleSidebar() {
    setCollapsed((current) => {
      const next = !current;
      window.localStorage.setItem(SIDEBAR_PREFERENCE_KEY, String(next));
      return next;
    });
  }

  function renderNavigation(compact = false) {
    return (
      <nav
        className={cn('min-h-0 flex-1 overflow-y-auto overscroll-contain', compact ? 'px-2' : 'px-3')}
        aria-label={t('dashboardNavigation')}
      >
        <ul className="space-y-1">
          {navKeys.map((key) => {
            const item = NAV[key];
            const Icon = item.icon;
            const label = t(`nav.${key}`);
            const active =
              key === 'dashboard'
                ? pathname === '/dashboard'
                : pathname.startsWith(item.href);
            return (
              <li key={key}>
                <Link
                  href={item.href}
                  onClick={() => setOpen(false)}
                  aria-label={compact ? label : undefined}
                  title={compact ? label : undefined}
                  className={cn(
                    'relative flex min-h-10 items-center rounded-xl text-sm transition-colors',
                    compact ? 'justify-center px-2 py-2.5' : 'gap-3 px-3 py-2.5',
                    active
                      ? 'bg-orange text-white'
                      : 'text-navy/70 hover:bg-orange-50 hover:text-navy',
                  )}
                >
                  <Icon size={18} className="shrink-0" aria-hidden />
                  <span className={cn('flex-1', compact && 'sr-only')}>{label}</span>
                  {key === 'notifications' && unread > 0 ? (
                    <span className={cn(
                      'rounded-full text-[10px]',
                      compact ? 'absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center px-1' : 'px-2 py-0.5',
                      active ? 'bg-white/20' : 'bg-orange text-white',
                    )}>
                      {unread}
                    </span>
                  ) : null}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    );
  }

  return (
    <div className="min-h-screen bg-[#f7f8fb] md:flex">
      <aside className={cn(
        'sticky top-0 hidden h-dvh shrink-0 self-start flex-col overflow-hidden border-r border-navy/10 bg-white py-5 transition-[width] duration-300 ease-out md:flex',
        collapsed ? 'w-[76px]' : 'w-64',
      )}>
        <div className={cn('mb-6 flex h-10 shrink-0 items-center', collapsed ? 'justify-center px-2' : 'justify-between gap-3 px-5')}>
          <Link href="/" className={cn('min-w-0', collapsed && 'sr-only')} tabIndex={collapsed ? -1 : undefined}>
            <Image src="/logos/cityzens_logo.png" alt="Cityzens" width={988} height={414} className="h-auto w-32" priority />
          </Link>
          <button
            type="button"
            onClick={toggleSidebar}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-navy/10 text-navy/55 transition hover:border-orange/30 hover:bg-orange-50 hover:text-orange"
            aria-label={collapsed ? t('expandSidebar') : t('collapseSidebar')}
            aria-expanded={!collapsed}
            title={collapsed ? t('expandSidebar') : t('collapseSidebar')}
          >
            {collapsed ? <PanelLeftOpen size={17} aria-hidden /> : <PanelLeftClose size={17} aria-hidden />}
          </button>
        </div>
        {renderNavigation(collapsed)}
        <div className={cn('mt-5 shrink-0 text-white', collapsed ? 'mx-2' : 'mx-4 rounded-xl bg-navy p-3')}>
          {collapsed ? (
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy text-xs font-semibold" title={user.name} aria-label={user.name}>
              {user.initials}
            </div>
          ) : (
            <>
              <label htmlFor="persona-desktop" className="text-[10px] uppercase tracking-eyebrow text-ink-muted">
                {t('demoPersona')}
              </label>
              <select
                id="persona-desktop"
                key={user.id}
                defaultValue={user.id}
                disabled={switchingPersona}
                onChange={(event) => {
                  const personaId = event.target.value;
                  startPersonaSwitch(() => {
                    void switchPersona(personaId);
                  });
                }}
                className="mt-2 w-full rounded-lg border border-white/15 bg-navy-800 px-2 py-2 text-xs disabled:opacity-60"
              >
                {DEMO_PERSONAS.map((persona) => (
                  <option key={persona.id} value={persona.id}>{persona.name} — {t(`roles.${persona.staffRoles[0] ?? persona.earnedLevel}`)}</option>
                ))}
              </select>
            </>
          )}
        </div>
      </aside>

      {open ? (
        <div className="fixed inset-0 z-50 bg-navy/40 md:hidden" onClick={() => setOpen(false)}>
          <aside className="flex h-full w-72 flex-col bg-white py-5" onClick={(event) => event.stopPropagation()}>
            <div className="mb-6 flex items-center justify-between px-5">
              <Image src="/logos/cityzens_logo.png" alt="Cityzens" width={988} height={414} className="h-auto w-28" />
              <button onClick={() => setOpen(false)} aria-label={t('closeMenu')}><X /></button>
            </div>
            {renderNavigation()}
          </aside>
        </div>
      ) : null}

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-navy/10 bg-white/95 px-4 py-4 backdrop-blur md:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button className="md:hidden" onClick={() => setOpen(true)} aria-label={t('openMenu')}><Menu /></button>
            <div className="min-w-0">
              <h1 className="truncate text-base font-semibold text-navy">{t('welcome', {name: user.name})}</h1>
              <p className="truncate text-xs text-navy/50">{labels.join(' · ')}{hubName ? ` · ${hubName}` : ''}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <LanguageSwitcher tone="light" />
            <BadgeScoreButton />
            <Link href="/dashboard/notifications" className="relative rounded-full border border-navy/10 p-2 text-navy" aria-label={t('nav.notifications')}>
              <Bell size={18} />
              {unread > 0 ? <span className="absolute -right-1 -top-1 rounded-full bg-orange px-1.5 text-[9px] text-white">{unread}</span> : null}
            </Link>
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-orange text-xs font-semibold text-white">{user.initials}</div>
          </div>
        </header>
        <main className="p-4 md:p-8">{children}</main>
      </div>
    </div>
  );
}
