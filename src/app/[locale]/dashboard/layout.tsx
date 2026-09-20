import {setRequestLocale} from 'next-intl/server';
import {redirect} from '@/i18n/navigation';
import type {Locale} from '@/i18n/routing';
import {getSession, navFor, needsHub} from '@/lib/auth';
import {getHubs} from '@/lib/content';
import {DashboardShell} from '@/components/dashboard/DashboardShell';
import {NotificationProvider} from '@/lib/notifications-store';

export default async function DashboardLayout({
  children,
  params
}: {
  children: React.ReactNode;
  params: Promise<{locale: string}>;
}) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);

  const user = await getSession();
  if (!user) {
    redirect({href: '/login', locale});
    return null;
  }
  if (needsHub(user)) {
    redirect({href: '/choose-hub', locale});
    return null;
  }

  const hubs = await getHubs(locale);
  const keys = navFor(user);
  const hub = user.hubId ? hubs.find((item) => item.id === user.hubId) : null;

  return (
    <NotificationProvider>
      <DashboardShell user={user} hubName={hub?.name ?? null} navKeys={keys}>
        {children}
      </DashboardShell>
    </NotificationProvider>
  );
}
