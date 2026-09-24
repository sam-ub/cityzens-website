import {redirect} from '@/i18n/navigation';
import type {Locale} from '@/i18n/routing';
import {can, getSession} from '@/lib/auth';
import {HubsView, NetworkStats} from '@/components/dashboard/DashboardViews';

export default async function Page({params}: {params: Promise<{locale: string}>}) {
  const locale = (await params).locale as Locale;
  const user = await getSession();
  if (!user || !can(user, 'manage-hubs')) redirect({href: '/dashboard', locale});
  return <div className="space-y-7"><NetworkStats /><HubsView /></div>;
}
