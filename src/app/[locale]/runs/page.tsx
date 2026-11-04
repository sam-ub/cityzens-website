import {getTranslations, setRequestLocale} from 'next-intl/server';
import {Nav, Footer} from '@/components/ui/Chrome';
import {Eyebrow, Section} from '@/components/ui';
import {RunCard} from '@/components/runs/RunCard';
import {getPublicRuns} from '@/lib/public-runs';
import {Link} from '@/i18n/navigation';
import type {PublicRun} from '@/lib/public-runs';
import type {Locale} from '@/i18n/routing';

/* Public list of every published run from the backend. Mirrors /projects:
   upcoming runs first (join), then past runs (view evidence). */
export default async function RunsPage({
  params,
}: {
  params: Promise<{locale: string}>;
}) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);

  const [feed, t, tg] = await Promise.all([
    getPublicRuns(),
    getTranslations('RunsPage'),
    getTranslations('Guides'),
  ]);

  return (
    <>
      <Nav />
      <main>
        <section className="relative overflow-hidden bg-cyan px-6 pb-20 pt-32 md:px-12 md:pb-24 lg:px-20">
          <div className="absolute -right-20 top-10 h-72 w-72 rounded-full bg-orange/25 blur-3xl" />
          <div className="absolute -left-20 bottom-0 h-64 w-64 rounded-full bg-white/20 blur-3xl" />
          <div className="relative mx-auto max-w-6xl">
            <Eyebrow tone="white">{t('eyebrow')}</Eyebrow>
            <h1 className="display mt-4 max-w-3xl text-4xl text-white md:text-6xl">
              {t('title')}
            </h1>
            <p className="mt-6 max-w-2xl text-base leading-relaxed text-white/90 md:text-lg">
              {t('body')}
            </p>
            <p className="mt-6">
              <Link
                href="/guides/join-a-run"
                className="inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-2 text-sm font-semibold text-white transition hover:bg-white/25"
              >
                {tg('links.runsPage')} →
              </Link>
            </p>
          </div>
        </section>

        <Section tone="light">
          <RunGroup
            title={t('upcoming')}
            count={t('count', {count: feed.upcoming.length})}
            runs={feed.upcoming}
            empty={t('noUpcoming')}
          />
        </Section>

        <Section tone="cyan-soft">
          <RunGroup
            title={t('past')}
            count={t('count', {count: feed.past.length})}
            runs={feed.past}
            empty={t('noPast')}
          />
        </Section>
      </main>
      <Footer />
    </>
  );
}

function RunGroup({
  title,
  count,
  runs,
  empty,
}: {
  title: string;
  count: string;
  runs: PublicRun[];
  empty: string;
}) {
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="display text-3xl text-navy md:text-4xl">{title}</h2>
        <p className="font-mono text-xs font-bold uppercase tracking-eyebrow text-cyan-600">{count}</p>
      </div>
      {runs.length ? (
        <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {runs.map((run) => (
            <RunCard key={run.id} run={run} />
          ))}
        </div>
      ) : (
        <p className="mt-8 rounded-2xl bg-white/70 p-8 text-center text-sm text-ink-body">{empty}</p>
      )}
    </div>
  );
}
