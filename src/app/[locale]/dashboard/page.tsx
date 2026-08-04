import {setRequestLocale} from 'next-intl/server';
import type {Locale} from '@/i18n/routing';
import {getSession} from '@/lib/auth';
import {getHubs} from '@/lib/content';
import {DashboardHome as DashboardHomeView} from '@/components/dashboard/DashboardHome';

export default async function DashboardHome({
  params
}: {
  params: Promise<{locale: string}>;
}) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);

  const [user, hubs] = await Promise.all([
    getSession(),
    getHubs(locale),
  ]);
  if (!user) return null;
  const hubName = user.hubId ? hubs.find((hub) => hub.id === user.hubId)?.name ?? null : null;
  return <DashboardHomeView user={user} hubName={hubName} />;
}
