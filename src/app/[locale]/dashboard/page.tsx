import {setRequestLocale} from 'next-intl/server';
import {cookies} from 'next/headers';
import type {Locale} from '@/i18n/routing';
import {ACCESS_TOKEN_COOKIE, apiFetch, USERS} from '@/lib/api';
import type {UserStats} from '@/lib/api';
import {getSession} from '@/lib/auth';
import {getHubs} from '@/lib/content';
import {DashboardHome as DashboardHomeView} from '@/components/dashboard/DashboardHome';

async function loadStats(): Promise<UserStats | null> {
  const token = (await cookies()).get(ACCESS_TOKEN_COOKIE)?.value;
  if (!token) return null;
  try {
    return await apiFetch<UserStats>(USERS.meStats, {token});
  } catch {
    return null;
  }
}

export default async function DashboardHome({
  params
}: {
  params: Promise<{locale: string}>;
}) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);

  const [user, hubs, stats] = await Promise.all([
    getSession(),
    getHubs(locale),
    loadStats(),
  ]);
  if (!user) return null;
  const hubName = user.hubId ? hubs.find((hub) => hub.id === user.hubId)?.name ?? null : null;
  return <DashboardHomeView user={user} hubName={hubName} stats={stats} />;
}
