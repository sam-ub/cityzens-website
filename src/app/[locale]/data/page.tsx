import {setRequestLocale} from 'next-intl/server';
import type {Locale} from '@/i18n/routing';
import {DataPortal} from '@/components/data-portal/DataPortal';

export default async function DataPortalPage({
  params,
}: {
  params: Promise<{locale: string}>;
}) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);

  return <DataPortal />;
}
