import {setRequestLocale} from 'next-intl/server';
import {Nav, Footer} from '@/components/ui/Chrome';
import {JoinSection, SponsorsSection} from '@/components/sections';
import {RunsSection, HomeProjectsSection} from '@/components/sections/HomeRunsProjects';
import {Hero} from '@/components/sections/HeroVideo';
import {LivedExperience} from '@/components/sections/LivedExperience';
import {ImpactNumbers} from '@/components/sections/ImpactNumbers';
import {HowWeWork} from '@/components/sections/HowWeWork';
import {MapSection} from '@/components/sections/MapSection';
import {
  getCycleStages,
  getHubs,
  getHubStats,
  getProjects,
  getActivations
} from '@/lib/content';
import {getPublicImpact, toImpactFigures} from '@/lib/public-impact';
import {getPublicPartners} from '@/lib/public-partners';
import {getPublicRuns} from '@/lib/public-runs';
import type {Locale} from '@/i18n/routing';

/*
 * Homepage order: Hero → Lived experience → Runs → Projects → Impact numbers
 * → How we work (Precision Advocacy Cycle) → Our reach → CTA → Sponsors → Footer.
 * WhoWeAre, testimonials (ImpactSection), Goal and Blog sections still exist
 * as components but are no longer on the homepage.
 */
export default async function LandingPage({
  params
}: {
  params: Promise<{locale: string}>;
}) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);

  const [stages, hubs, hubStats, impact, projects, runFeed, allActivations, partners] =
    await Promise.all([
      getCycleStages(locale),
      getHubs(locale),
      getHubStats(),
      getPublicImpact(),
      getProjects(4),
      getPublicRuns(),
      getActivations(),
      getPublicPartners(),
    ]);
  // Live runs from the backend: upcoming first, then the most recent past runs.
  const runs = runFeed.all.slice(0, 4);
  const impactStats = toImpactFigures(impact, locale);

  return (
    <>
      <Nav />
      <main>
        <Hero activations={allActivations} />
        <LivedExperience />
        <RunsSection runs={runs} />
        <HomeProjectsSection projects={projects} />
        <ImpactNumbers stats={impactStats} />
        <HowWeWork stages={stages} />
        <MapSection hubs={hubs} stats={hubStats} />
        <JoinSection />
        <SponsorsSection partners={partners} />
      </main>
      <Footer />
    </>
  );
}
