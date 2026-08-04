import {getTranslations, setRequestLocale} from 'next-intl/server';
import {Nav, Footer} from '@/components/ui/Chrome';
import {Eyebrow, Section} from '@/components/ui';
import {ProgramCard} from '@/components/sections';
import {getEvents, getHubs} from '@/lib/content';
import type {Locale} from '@/i18n/routing';

export default async function OurProgramsPage({
  params,
}: {
  params: Promise<{locale: string}>;
}) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);

  const [events, hubs, t] = await Promise.all([
    getEvents(locale),
    getHubs(locale),
    getTranslations('ProgramsPage'),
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

        <Section tone="light">
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {events.map((event, i) => (
              <div key={event.id} id={event.id}>
                <ProgramCard event={event} hubs={hubs} index={i} />
              </div>
            ))}
          </div>
        </Section>
      </main>
      <Footer />
    </>
  );
}
