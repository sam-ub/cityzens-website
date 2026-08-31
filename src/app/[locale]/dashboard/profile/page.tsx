import {setRequestLocale} from 'next-intl/server';
import type {Locale} from '@/i18n/routing';
import {ProfileView} from '@/components/dashboard/DashboardViews';
import {getSession} from '@/lib/auth';
import {getHubs} from '@/lib/content';

export default async function Page({params}: {params: Promise<{locale: string}>}) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const [user, hubs] = await Promise.all([getSession(), getHubs(locale)]);
  return user ? <ProfileView user={user} hubs={hubs} /> : null;
}
