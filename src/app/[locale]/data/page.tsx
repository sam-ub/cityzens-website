import {setRequestLocale} from 'next-intl/server';
import type {Locale} from '@/i18n/routing';
import {DataPortalShell} from '@/components/data-portal/DataPortalShell';

export default async function DataPortalPage({
  params,
}: {
  params: Promise<{locale: string}>;
}) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);

  return <DataPortalShell />;
}
