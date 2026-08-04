import {setRequestLocale} from 'next-intl/server';
import {redirect} from '@/i18n/navigation';
import type {Locale} from '@/i18n/routing';

export default async function DashboardDataPage({
  params,
}: {
  params: Promise<{locale: string}>;
}) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  redirect({href: '/data', locale});
}
