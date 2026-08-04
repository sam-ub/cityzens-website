import {getTranslations, setRequestLocale} from 'next-intl/server';
import Image from 'next/image';
import {Link} from '@/i18n/navigation';
import type {Locale} from '@/i18n/routing';
import {getHubs} from '@/lib/content';
import {AuthSplitLayout} from '@/components/auth/AuthSplitLayout';
import {CompleteProfileForm} from '@/components/auth/CompleteProfileForm';

export default async function CompleteProfilePage({
  params
}: {
  params: Promise<{locale: string}>;
}) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const [t, hubs] = await Promise.all([
    getTranslations('Auth'),
    getHubs(locale)
  ]);

  const liveHubs = hubs
    .filter((hub) => hub.status === 'live')
    .map((hub) => ({
      id: hub.id,
      name: hub.name,
      country: hub.country
    }));

  return (
    <AuthSplitLayout image="/hero/03-decisions.jpg">
      <div>
        <Link
          href="/"
          aria-label="UrbanBetter Cityzens home"
          className="mb-10 block w-fit"
        >
          <Image
            src="/logos/cityzens_logo.png"
            alt="UrbanBetter Cityzens"
            width={988}
            height={414}
            priority
            className="h-auto w-40"
          />
        </Link>

        <h1 className="display text-3xl text-white">{t('completeTitle')}</h1>
        <p className="mt-2 text-sm text-ink-muted">{t('completeBody')}</p>

        <CompleteProfileForm hubs={liveHubs} />
      </div>
    </AuthSplitLayout>
  );
}
