import type {Locale} from '@/i18n/routing';
import {getSession} from '@/lib/auth';
import {getHubs} from '@/lib/content';
import {SettingsView} from '@/components/dashboard/DashboardViews';

export default async function Page({params}: {params: Promise<{locale: string}>}) {
  const locale = (await params).locale as Locale;
  const [user, hubs] = await Promise.all([getSession(), getHubs(locale)]);
  return user ? <SettingsView user={user} hubs={hubs} /> : null;
}
