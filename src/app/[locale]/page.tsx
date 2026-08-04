import {setRequestLocale} from 'next-intl/server';
import {Nav, Footer} from '@/components/ui/Chrome';
import {
  Hero,
  ImpactSection,
  EventsSection,
  BlogSection,
  // PeopleSection,
  SponsorsSection,
  GoalSection,
  JoinSection
} from '@/components/sections';
import {WhoWeAreSection} from '@/components/sections/WhoWeAreSection';
import {CycleSection} from '@/components/sections/CycleSection';
import {MapSection} from '@/components/sections/MapSection';
import {
  getHeroBeats,
  getCycleStages,
  getWhoWeAreStatement,
  getWhoWeAreSlides,
  getHubs,
  getHubStats,
  getImpactStats,
  getTestimonials,
  getUpcomingEvents,
  // getPeople,
  getPosts
} from '@/lib/content';
import type {Locale} from '@/i18n/routing';

export default async function LandingPage({
  params
}: {
  params: Promise<{locale: string}>;
}) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);

  const [
    beats,
    stages,
    statement,
    slides,
    hubs,
    hubStats,
    impact,
    voices,
    events,
    // people,
    posts
  ] = await Promise.all([
    getHeroBeats(locale),
    getCycleStages(locale),
    getWhoWeAreStatement(locale),
    getWhoWeAreSlides(locale),
    getHubs(locale),
    getHubStats(),
    getImpactStats(locale),
    getTestimonials(locale),
    getUpcomingEvents(locale),
    // getPeople(locale),
    getPosts(locale)
  ]);

  return (
    <>
      <Nav />
      <main>
        <Hero beats={beats} />
        <WhoWeAreSection statement={statement} items={slides} />
        <div id="cycle">
          <CycleSection stages={stages} />
        </div>
        <ImpactSection stats={impact} testimonials={voices} />
        <MapSection hubs={hubs} stats={hubStats} />
        <EventsSection events={events} hubs={hubs} />
        <JoinSection />
        <SponsorsSection />
        <GoalSection live={hubStats.live} goal={hubStats.goal} />
        <BlogSection posts={posts} />
        {/* <PeopleSection people={people} /> */}
      </main>
      <Footer />
    </>
  );
}
