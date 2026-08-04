import Image from 'next/image';
import {getTranslations, setRequestLocale} from 'next-intl/server';
import {Nav, Footer} from '@/components/ui/Chrome';
import {Eyebrow, Section} from '@/components/ui';
import {Link} from '@/i18n/navigation';
import {hubSlug} from '@/data/hubs';
import {getHubs} from '@/lib/content';
import type {Locale} from '@/i18n/routing';

export default async function HubsPage({
  params,
}: {
  params: Promise<{locale: string}>;
}) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);

  const [hubs, t] = await Promise.all([
    getHubs(locale),
    getTranslations('HubsPage'),
  ]);

  return (
    <>
      <Nav />
      <main>
        <section className="bg-navy px-6 pb-16 pt-28 md:px-12 md:pt-32 lg:px-20">
          <div className="mx-auto max-w-6xl">
            <Eyebrow tone="orange">{t('eyebrow')}</Eyebrow>
            <h1 className="display mt-4 text-3xl text-white md:text-5xl">
              {t('title')}
            </h1>
            <p className="mt-4 max-w-2xl text-base text-ink-soft">{t('body')}</p>
          </div>
        </section>

        <Section tone="cream">
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {hubs.map((hub) => {
              const location = [hub.city, hub.country].filter(Boolean).join(', ');
              return (
                <Link
                  key={hub.id}
                  href={`/hubs/${hubSlug(hub.id)}`}
                  className="group block"
                >
                  <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-orange-100">
                    <Image
                      src={hub.image}
                      alt=""
                      fill
                      className="object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  </div>
                  <p className="mt-4 text-[11px] font-medium uppercase tracking-eyebrow text-orange-800">
                    {hub.status === 'live' ? t('live') : t('coming')}
                  </p>
                  <h2 className="mt-2 text-lg font-medium leading-snug text-navy">
                    {hub.name}
                  </h2>
                  {location ? (
                    <p className="mt-1 text-sm text-navy/55">{location}</p>
                  ) : null}
                  <p className="mt-2 text-sm text-orange-900">{hub.summary}</p>
                </Link>
              );
            })}
          </div>
        </Section>
      </main>
      <Footer />
    </>
  );
}
