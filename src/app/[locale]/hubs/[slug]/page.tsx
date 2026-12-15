import type {Metadata} from 'next';
import Image from 'next/image';
import {notFound} from 'next/navigation';
import {getTranslations, setRequestLocale} from 'next-intl/server';
import {Nav, Footer} from '@/components/ui/Chrome';
import {Button, Eyebrow} from '@/components/ui';
import {Link} from '@/i18n/navigation';
import {HubPageView} from '@/components/hubs/HubPageView';
import {INSIGHT_BRIEFS_ANCHOR, InsightBriefsSection} from '@/components/hubs/InsightBriefs';
import {hubs, hubBySlug, hubSlug} from '@/data/hubs';
import {getHubs} from '@/lib/content';
import {getHubPage} from '@/lib/hub-page';
import {getInsightBriefs} from '@/lib/insight-briefs';
import type {Locale} from '@/i18n/routing';

/* A hub with a published page (written by its coordinators in the dashboard)
   gets the full page; the others keep the short summary below. Pages are
   fetched again every two minutes, so edits show up without a deploy. */
export const revalidate = 120;

export function generateStaticParams() {
  return hubs.map((hub) => ({slug: hubSlug(hub.id)}));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{locale: string; slug: string}>;
}): Promise<Metadata> {
  const {slug} = await params;
  const base = hubBySlug(slug);
  if (!base) return {};
  const page = await getHubPage(base.id);
  const description = page?.content.intro || page?.content.mission || base.summary;
  const image = page?.content.hero_images[0] ?? base.image;
  return {
    title: `${base.name} — Cityzens`,
    description,
    openGraph: {title: base.name, description, images: image ? [image] : []},
  };
}

export default async function HubDetailPage({
  params,
}: {
  params: Promise<{locale: string; slug: string}>;
}) {
  const {locale: localeParam, slug} = await params;
  const locale = localeParam as Locale;
  setRequestLocale(locale);

  const base = hubBySlug(slug);
  if (!base) notFound();

  const [localizedHubs, t, tBriefs, page, briefs] = await Promise.all([
    getHubs(locale),
    getTranslations('HubDetail'),
    getTranslations('InsightBriefs'),
    getHubPage(base.id),
    getInsightBriefs(base.id),
  ]);
  const hub = localizedHubs.find((item) => item.id === base.id) ?? base;

  if (page) {
    return (
      <>
        <Nav />
        <main>
          <HubPageView page={page} locale={locale} fallbackImage={base.image} fallbackHost={base.host?.name ?? null} briefs={briefs} />
        </main>
        <Footer />
      </>
    );
  }

  const location = [hub.city, hub.country].filter(Boolean).join(', ');

  return (
    <>
      <Nav />
      <main>
        <section className="relative min-h-[50vh] overflow-hidden bg-cyan">
          <Image
            src={hub.image}
            alt=""
            fill
            priority
            className="object-cover opacity-70"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-cyan-800/90 via-cyan-700/55 to-cyan/25" />
          <div className="relative mx-auto flex min-h-[50vh] max-w-6xl flex-col justify-end px-6 pb-14 pt-28 md:px-12 lg:px-20">
            <Link
              href="/hubs"
              className="mb-6 w-fit text-sm text-white/85 transition-colors hover:text-white"
            >
              {t('back')}
            </Link>
            <Eyebrow tone="white">{location || t('hub')}</Eyebrow>
            <h1 className="display mt-3 text-4xl text-white md:text-6xl">
              {hub.name}
            </h1>
          </div>
        </section>

        <section className="bg-white px-6 py-16 md:px-12 lg:px-20">
          <div className="mx-auto max-w-3xl">
            <p className="text-lg leading-relaxed text-navy/80">{hub.summary}</p>
            <div className="mt-10 flex flex-wrap gap-3">
              <Button href="/register" className="px-8 py-4 text-base">
                {t('join')}
              </Button>
              <Button href="/projects" variant="ghost-dark" className="px-8 py-4 text-base">
                {t('programs')}
              </Button>
              {briefs.length ? (
                // A plain link: Button would add the locale and leave the page.
                <a
                  href={`#${INSIGHT_BRIEFS_ANCHOR}`}
                  className="inline-flex items-center justify-center rounded-full border border-navy/25 px-8 py-4 text-base font-medium text-navy transition-colors duration-200 hover:bg-navy/5"
                >
                  {tBriefs('eyebrow')}
                </a>
              ) : null}
            </div>
          </div>
        </section>
        <InsightBriefsSection briefs={briefs} city={hub.city ?? ''} locale={locale} className="bg-cyan-50" />
      </main>
      <Footer />
    </>
  );
}
