import {redirect} from 'next/navigation';
import {setRequestLocale} from 'next-intl/server';
import type {Locale} from '@/i18n/routing';
import {DashboardShell} from '@/components/dashboard/DashboardShell';
import {SharedRunJoin} from '@/components/dashboard/RunsManagement';
import {getSession, navFor, needsHub} from '@/lib/auth';
import {getHubs} from '@/lib/content';
import {NotificationProvider} from '@/lib/notifications-store';

export default async function SharedRunPage({
  params,
}: {
  params: Promise<{locale: string; slug: string}>;
}) {
  const {locale: localeValue, slug} = await params;
  const locale = localeValue as Locale;
  setRequestLocale(locale);

  const user = await getSession();
  if (!user) {
    const next = encodeURIComponent(`/run/${slug}`);
    redirect(`/${locale}/login?next=${next}`);
  }
  if (needsHub(user)) {
    redirect(`/${locale}/choose-hub?next=${encodeURIComponent(`/run/${slug}`)}`);
  }

  const hubs = await getHubs(locale);
  const hub = user.hubId ? hubs.find((item) => item.id === user.hubId) : null;

  // Shared run links land outside /dashboard, but they are still an
  // authenticated page, so they get the same chrome as the rest of it.
  return (
    <NotificationProvider>
      <DashboardShell user={user} hubName={hub?.name ?? null} navKeys={navFor(user)}>
        <div className="mx-auto max-w-4xl">
          <SharedRunJoin slug={slug} />
        </div>
      </DashboardShell>
    </NotificationProvider>
  );
}
