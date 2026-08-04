'use client';

import {useState} from 'react';
import Image from 'next/image';
import {
  Bell, CalendarDays, CheckSquare, Database, Flag, GraduationCap,
  Home, ImageIcon, Menu, Network, Settings, Users, X
} from 'lucide-react';
import {useTranslations} from 'next-intl';
import {Link, usePathname, useRouter} from '@/i18n/navigation';
import {DEMO_PERSONAS, NOTIFICATIONS} from '@/data/dashboard';
import type {SessionUser} from '@/data/types';
import type {NavKey} from '@/lib/permissions';
import {cn} from '@/lib/utils';
import {useDashboardStore} from '@/lib/dashboard-store';

const NAV: Record<NavKey, {href: string; icon: typeof Home}> = {
  dashboard: {href: '/dashboard', icon: Home},
  runs: {href: '/dashboard/runs', icon: CalendarDays},
  training: {href: '/dashboard/training', icon: GraduationCap},
  host: {href: '/dashboard/host', icon: Flag},
  approvals: {href: '/dashboard/approvals', icon: CheckSquare},
  hubs: {href: '/dashboard/hubs', icon: Network},
  media: {href: '/dashboard/media', icon: ImageIcon},
  people: {href: '/dashboard/people', icon: Users},
  data: {href: '/data', icon: Database},
  notifications: {href: '/dashboard/notifications', icon: Bell},
  settings: {href: '/dashboard/settings', icon: Settings},
};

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
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const {state} = useDashboardStore();
  const unread = NOTIFICATIONS.filter((item) =>
    item.audience.some((role) => audienceFor(user).includes(role))
      && !state.readNotifications.includes(item.id),
  ).length;

  const labels = [
    t(`roles.${user.earnedLevel}`),
    ...user.staffRoles.map((role) => t(`roles.${role}`)),
  ];

  const navigation = (
    <nav className="flex-1 overflow-y-auto px-3">
      <ul className="space-y-1">
        {navKeys.map((key) => {
          const item = NAV[key];
          const Icon = item.icon;
          const active =
            key === 'dashboard'
              ? pathname === '/dashboard'
              : pathname.startsWith(item.href);
          return (
            <li key={key}>
              <Link
                href={item.href}
                onClick={() => setOpen(false)}
                className={cn(
                  'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors',
                  active
                    ? 'bg-orange text-white'
                    : 'text-navy/70 hover:bg-orange-50 hover:text-navy',
                )}
              >
                <Icon size={17} aria-hidden />
                <span className="flex-1">{t(`nav.${key}`)}</span>
                {key === 'notifications' && unread > 0 ? (
                  <span className={cn('rounded-full px-2 py-0.5 text-[10px]', active ? 'bg-white/20' : 'bg-orange text-white')}>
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

  return (
    <div className="min-h-screen bg-[#f7f8fb] md:flex">
      <aside className="hidden w-64 shrink-0 flex-col border-r border-navy/10 bg-white py-5 md:flex">
        <Link href="/" className="mb-7 block px-6">
          <Image src="/logos/cityzens_logo.png" alt="Cityzens" width={988} height={414} className="h-auto w-32" priority />
        </Link>
        {navigation}
        <div className="mx-4 mt-5 rounded-xl bg-navy p-3 text-white">
          <label htmlFor="persona-desktop" className="text-[10px] uppercase tracking-eyebrow text-ink-muted">
            {t('demoPersona')}
          </label>
          <select
            id="persona-desktop"
            value={user.id}
            onChange={(event) => {
              document.cookie = `cityzens-persona=${event.target.value}; path=/; max-age=31536000; samesite=lax`;
              router.refresh();
            }}
            className="mt-2 w-full rounded-lg border border-white/15 bg-navy-800 px-2 py-2 text-xs"
          >
            {DEMO_PERSONAS.map((persona) => (
              <option key={persona.id} value={persona.id}>{persona.name} — {t(`roles.${persona.staffRoles[0] ?? persona.earnedLevel}`)}</option>
            ))}
          </select>
        </div>
      </aside>

      {open ? (
        <div className="fixed inset-0 z-50 bg-navy/40 md:hidden" onClick={() => setOpen(false)}>
          <aside className="flex h-full w-72 flex-col bg-white py-5" onClick={(event) => event.stopPropagation()}>
            <div className="mb-6 flex items-center justify-between px-5">
              <Image src="/logos/cityzens_logo.png" alt="Cityzens" width={988} height={414} className="h-auto w-28" />
              <button onClick={() => setOpen(false)} aria-label={t('closeMenu')}><X /></button>
            </div>
            {navigation}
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
          <div className="flex items-center gap-3">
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
