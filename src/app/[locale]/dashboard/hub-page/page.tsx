import {redirect} from '@/i18n/navigation';
import type {Locale} from '@/i18n/routing';
import {can, getSession} from '@/lib/auth';
import {HubPageEditor} from '@/components/dashboard/HubPageEditor';

export default async function Page({params}: {params: Promise<{locale: string}>}) {
  const locale = (await params).locale as Locale;
  const user = await getSession();
  if (!user || !can(user, 'edit-hub-page')) {
    redirect({href: '/dashboard', locale});
    return null;
  }
  return <HubPageEditor user={user} />;
}
