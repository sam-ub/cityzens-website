import {redirect} from 'next/navigation';
import type {Locale} from '@/i18n/routing';

/** Run creation now lives as a tab under Runs & events. */
export default async function Page({params}: {params: Promise<{locale: string}>}) {
  const locale = (await params).locale as Locale;
  redirect(`/${locale}/dashboard/runs?tab=create`);
}
