import type {Locale} from '@/i18n/routing';
import {redirect} from '@/i18n/navigation';
import {getSession, can} from '@/lib/auth';
import {getHubs} from '@/lib/content';
import {HostView} from '@/components/dashboard/DashboardViews';

export default async function Page({params}: {params: Promise<{locale: string}>}) {
  const locale = (await params).locale as Locale;
  const [user, hubs] = await Promise.all([getSession(), getHubs(locale)]);
  if (!user || !can(user, 'create-run')) redirect({href: '/dashboard', locale});
  return <HostView hubs={hubs} />;
}
