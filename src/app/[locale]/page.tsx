import {setRequestLocale} from 'next-intl/server';
import {Nav, Footer} from '@/components/ui/Chrome';
import {SponsorsSection} from '@/components/sections';
import {NextRunStrip} from '@/components/sections/NextRunStrip';
import {DettyDecemberStrip} from '@/components/sections/DettyDecemberStrip';
import {MeetCityzens} from '@/components/sections/MeetCityzens';
import {JoinSteps} from '@/components/sections/JoinSteps';
import {RunsSection, HomeProjectsSection} from '@/components/sections/HomeRunsProjects';
import {Hero} from '@/components/sections/HeroVideo';
import {LivedExperience} from '@/components/sections/LivedExperience';
import {ImpactNumbers} from '@/components/sections/ImpactNumbers';
import {HowWeWork} from '@/components/sections/HowWeWork';
import {HubReach} from '@/components/sections/HubReach';
import {HomeFaq} from '@/components/sections/HomeFaq';
import {UrbanBetterFamily} from '@/components/sections/UrbanBetterFamily';
import {HomeBlogSection} from '@/components/sections/HomeBlog';
import {getPublishedPosts} from '@/lib/blog';
import {
  getCycleStages,
  getHubs,
  getHubStats,
  getActivations
} from '@/lib/content';
import {getPublicProjects} from '@/lib/public-projects';
import {getPublicImpact, toImpactFigures} from '@/lib/public-impact';
import {getPublicPartners} from '@/lib/public-partners';
import {getPublicRuns} from '@/lib/public-runs';
import type {Locale} from '@/i18n/routing';

/*
 * Homepage order: Hero → Next run (only when one is scheduled) → Detty December → Lived experience
 * → Runs → Projects → Meet the Cityzens → Impact numbers → How we work (Precision
 * Advocacy Cycle) → Our reach → From the blog (latest 3 posts) → Join in three
 * steps → Sponsors → FAQ → Part of UrbanBetter (main site and Academy) → Footer.
 * JoinSection (the old "Two ways in" call to action) is replaced by Join in three
 * steps. WhoWeAre, testimonials (ImpactSection) and Goal sections still exist
 * as components but are no longer on the homepage.
 */
export default async function LandingPage({
  params
}: {
  params: Promise<{locale: string}>;
}) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);

  const [stages, hubs, hubStats, impact, projects, runFeed, allActivations, partners, blogPosts] =
    await Promise.all([
      getCycleStages(locale),
      getHubs(locale),
      getHubStats(),
      getPublicImpact(),
      getPublicProjects(4),
      getPublicRuns(),
      getActivations(),
      getPublicPartners(),
      getPublishedPosts(),
    ]);
  // Live runs from the backend: upcoming first, then the most recent past runs.
  const runs = runFeed.all.slice(0, 4);
  // One source for hub and country counts, so "What the streets have added up
  // to" and "Our reach" always agree. Hubs come from the backend (the static
  // list if it's unreachable). Countries come from the curated hub list,
  // because hubs.country is mostly empty in the backend data.
  const reach = {
    ...hubStats,
    live: impact.hubs || hubStats.live,
  };
  const impactStats = toImpactFigures(
    {...impact, hubs: reach.live, countries: reach.countries},
    locale,
  );

  return (
    <>
      <Nav />
      <main>
        <Hero activations={allActivations} />
        <NextRunStrip upcoming={runFeed.upcoming} />
        <DettyDecemberStrip />
        <LivedExperience />
        <RunsSection runs={runs} />
        <HomeProjectsSection projects={projects} />
        <MeetCityzens />
        <ImpactNumbers stats={impactStats} />
        <HowWeWork stages={stages} />
        <HubReach hubs={hubs} stats={reach} />
        <HomeBlogSection posts={blogPosts.slice(0, 3)} />
        <JoinSteps />
        <SponsorsSection partners={partners} />
        <HomeFaq />
        <UrbanBetterFamily />
      </main>
      <Footer />
    </>
  );
}
