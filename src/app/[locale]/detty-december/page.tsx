import type {Metadata} from 'next';
import {getTranslations, setRequestLocale} from 'next-intl/server';
import type {Locale} from '@/i18n/routing';
import {Explorer} from '@/components/detty-december/Explorer';
import {areaFromParams} from '@/lib/detty-december';

export async function generateMetadata({params}: {params: Promise<{locale: string}>}): Promise<Metadata> {
  const {locale} = await params;
  const t = await getTranslations({locale, namespace: 'DettyDecember.meta'});
  return {
    title: t('title'),
    description: t('description'),
    openGraph: {title: t('title'), description: t('description'), locale, type: 'website'},
  };
}

/* Detty December: a public explorer of heat and air quality across Lagos.
   `/detty-december?lga=ikeja` (or site=, place=, at=lat,lon) opens straight
   on that area's report. */
export default async function DettyDecemberPage({
  params,
  searchParams,
}: {
  params: Promise<{locale: string}>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const raw = await searchParams;
  const single = Object.fromEntries(Object.entries(raw).map(([key, value]) => [key, Array.isArray(value) ? value[0] : value]));
  return <Explorer initialArea={areaFromParams(single)} />;
}
