import {setRequestLocale} from 'next-intl/server';
import {Nav, Footer} from '@/components/ui/Chrome';
import {
  Hero,
  ImpactSection,
  BlogSection,
  // PeopleSection,
  SponsorsSection,
  GoalSection,
  JoinSection
} from '@/components/sections';
import {
  ActivationsSection,
  ProjectsSection,
} from '@/components/projects/ProjectCards';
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
  getProjects,
  getActivations,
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
    projects,
    activations,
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
    getProjects(4),
    getActivations(4),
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
        <ProjectsSection projects={projects} hubs={hubs} />
        <ActivationsSection activations={activations} projects={projects} />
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
