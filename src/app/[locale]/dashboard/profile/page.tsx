import {setRequestLocale} from 'next-intl/server';
import type {Locale} from '@/i18n/routing';
import {ProfileView} from '@/components/dashboard/DashboardViews';
import {getSession} from '@/lib/auth';

export default async function Page({params}: {params: Promise<{locale: string}>}) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const user = await getSession();
  return user ? <ProfileView user={user} /> : null;
}
