import {redirect} from '@/i18n/navigation';
import type {Locale} from '@/i18n/routing';
import {can, getSession} from '@/lib/auth';
import {DevicesManagement} from '@/components/dashboard/DevicesManagement';

export default async function Page({params}: {params: Promise<{locale: string}>}) {
  const locale = (await params).locale as Locale;
  const user = await getSession();
  if (!user || !can(user, 'manage-devices')) {
    redirect({href: '/dashboard', locale});
    return null;
  }
  return <DevicesManagement user={user} />;
}
