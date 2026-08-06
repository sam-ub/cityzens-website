import {redirect} from '@/i18n/navigation';
import type {Locale} from '@/i18n/routing';
import {can, getSession} from '@/lib/auth';
import {PeopleView} from '@/components/dashboard/DashboardViews';

export default async function Page({params}: {params: Promise<{locale: string}>}) {
  const locale = (await params).locale as Locale;
  const user = await getSession();
  if (!user || !(can(user, 'view-hub-people') || can(user, 'manage-people'))) {
    redirect({href: '/dashboard', locale});
    return null;
  }
  return <PeopleView user={user} />;
}
