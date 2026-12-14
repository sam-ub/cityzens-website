'use client';

import {useCallback, useEffect, useState} from 'react';
import Image from 'next/image';
import {
  Bell, BookOpen, CalendarDays, CheckSquare, Database, FileBarChart, FileText, FolderKanban, GraduationCap,
  Handshake, Home, ImageIcon, LayoutTemplate, LogOut, MailPlus, Menu, MessageSquareText, Network, Newspaper, PanelLeftClose, PanelLeftOpen,
  Radio, Settings, UserCircle, Users, X
} from 'lucide-react';
import {useLocale, useTranslations} from 'next-intl';
import {Link, usePathname} from '@/i18n/navigation';
import type {SessionUser} from '@/data/types';
import type {NavKey} from '@/lib/permissions';
import type {Locale} from '@/i18n/routing';
import {cn} from '@/lib/utils';
import {useNotifications} from '@/lib/notifications-store';
import {logoutAction} from '@/lib/session-actions';
import {apiFetch, RUNS, type RunOut} from '@/lib/api';
import {LanguageSwitcher} from '@/components/ui/Chrome';
import {BadgeScoreButton} from './BadgeScoreButton';

const NAV: Record<NavKey, {href: string; icon: typeof Home}> = {
  dashboard: {href: '/dashboard', icon: Home},
  runs: {href: '/dashboard/runs', icon: CalendarDays},
  projects: {href: '/dashboard/projects', icon: FolderKanban},
  partners: {href: '/dashboard/partners', icon: Handshake},
  insightBriefs: {href: '/dashboard/insight-briefs', icon: FileText},
  training: {href: '/dashboard/training', icon: GraduationCap},
  blog: {href: '/dashboard/blog', icon: Newspaper},
  approvals: {href: '/dashboard/approvals', icon: CheckSquare},
  hubs: {href: '/dashboard/hubs', icon: Network},
  hubPage: {href: '/dashboard/hub-page', icon: LayoutTemplate},
  devices: {href: '/dashboard/devices', icon: Radio},
  media: {href: '/dashboard/media', icon: ImageIcon},
  people: {href: '/dashboard/people', icon: Users},
  report: {href: '/dashboard/report', icon: FileBarChart},
  resources: {href: '/dashboard/resources', icon: BookOpen},
  invite: {href: '/dashboard/invite', icon: MailPlus},
  data: {href: '/data', icon: Database},
  feedback: {href: '/dashboard/feedback', icon: MessageSquareText},
  notifications: {href: '/dashboard/notifications', icon: Bell},
  profile: {href: '/dashboard/profile', icon: UserCircle},
  settings: {href: '/dashboard/settings', icon: Settings},
};

const SIDEBAR_PREFERENCE_KEY = 'cityzens.dashboard.sidebar-collapsed';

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
  const locale = useLocale() as Locale;
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const reportRoute = pathname.startsWith('/dashboard/report');
  const trainingRoute = pathname.startsWith('/dashboard/training');
  const [collapsed, setCollapsed] = useState(trainingRoute);
  const [pendingApprovals, setPendingApprovals] = useState(0);
  const {unread} = useNotifications();

  const labels = [
    t(`roles.${user.earnedLevel}`),
    ...user.staffRoles.map((role) => t(`roles.${role}`)),
  ];

  const loadPendingApprovals = useCallback(async () => {
    if (!navKeys.includes('approvals')) return;
    try {
      const runs = await apiFetch<RunOut[]>(RUNS.pending);
      setPendingApprovals(runs.length);
    } catch {
      setPendingApprovals(0);
    }
  }, [navKeys]);

  useEffect(() => {
    if (trainingRoute) {
      setCollapsed(true);
      return;
    }

    setCollapsed(window.localStorage.getItem(SIDEBAR_PREFERENCE_KEY) === 'true');
  }, [trainingRoute]);

  useEffect(() => {
    if (!navKeys.includes('approvals')) return;
    void loadPendingApprovals();
    const refresh = () => void loadPendingApprovals();
    window.addEventListener('focus', refresh);
    window.addEventListener('cityzens:approvals-changed', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      window.removeEventListener('cityzens:approvals-changed', refresh);
    };
  }, [loadPendingApprovals, navKeys]);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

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
                  {(key === 'notifications' ? unread : key === 'approvals' ? pendingApprovals : 0) > 0 ? (
                    <span className={cn(
                      'rounded-full text-[10px]',
                      compact ? 'absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center px-1' : 'px-2 py-0.5',
                      active ? 'bg-white/20' : 'bg-orange text-white',
                    )}>
                      {key === 'notifications' ? unread : pendingApprovals}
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

  // Report has its own full-height filter shell, matching the data portal.
  // Authentication and capability checks still happen in the dashboard
  // layout/page; only the standard dashboard chrome is replaced.
  if (reportRoute) return <>{children}</>;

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
            <button
              type="button"
              onClick={() => logoutAction(locale)}
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy text-xs font-semibold transition-colors hover:bg-navy-800"
              title={t('signOut')}
              aria-label={t('signOut')}
            >
              {user.initials}
            </button>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{user.name}</p>
                <p className="truncate text-xs text-ink-muted">
                  {t(`roles.${user.staffRoles[0] ?? user.earnedLevel}`)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => logoutAction(locale)}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/15 text-ink-muted transition-colors hover:border-orange/40 hover:text-orange"
                title={t('signOut')}
                aria-label={t('signOut')}
              >
                <LogOut size={16} />
              </button>
            </div>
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
            <div className="mt-4 border-t border-navy/10 px-5 pt-4">
              <p className="truncate text-sm font-semibold text-navy">{user.name}</p>
              <button
                type="button"
                onClick={() => logoutAction(locale)}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-full border border-navy/15 px-4 py-2 text-sm font-semibold text-navy"
              >
                <LogOut size={16} />
                {t('signOut')}
              </button>
            </div>
          </aside>
        </div>
      ) : null}

      {/* Fixed on small screens so the bar survives any scroll container the
          page content introduces; sticky once the sidebar layout kicks in. */}
      <div className="min-w-0 flex-1 pt-16 md:pt-0">
        <header className="fixed inset-x-0 top-0 z-40 flex h-16 items-center justify-between border-b border-navy/10 bg-white/95 px-4 backdrop-blur md:sticky md:z-30 md:h-auto md:py-4 md:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button className="md:hidden" onClick={() => setOpen(true)} aria-label={t('openMenu')}><Menu /></button>
            <div className="min-w-0">
              <h1 className="truncate text-base font-semibold text-navy">{t('welcome', {name: user.name})}</h1>
              <p className="hidden truncate text-xs text-navy/50 md:block">{labels.join(' · ')}{hubName ? ` · ${hubName}` : ''}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
            <LanguageSwitcher tone="light" />
            <BadgeScoreButton />
            <Link href="/dashboard/notifications" className="relative rounded-full border border-navy/10 p-2 text-navy" aria-label={t('nav.notifications')}>
              <Bell size={18} />
              {unread > 0 ? <span className="absolute -right-1 -top-1 rounded-full bg-orange px-1.5 text-[9px] text-white">{unread}</span> : null}
            </Link>
            <div className="hidden h-9 w-9 items-center justify-center rounded-full bg-orange text-xs font-semibold text-white sm:flex">{user.initials}</div>
          </div>
        </header>
        <main className="min-w-0 p-4 md:p-8">{children}</main>
      </div>
    </div>
  );
}
