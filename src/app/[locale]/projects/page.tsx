import {setRequestLocale} from 'next-intl/server';
import {Nav, Footer} from '@/components/ui/Chrome';
import {ProjectsIndex} from '@/components/projects/ProjectsIndex';
import {getCycleStages, getHubs} from '@/lib/content';
import {getPublicProjects} from '@/lib/public-projects';
import type {Locale} from '@/i18n/routing';

export default async function ProjectsPage({
  params,
}: {
  params: Promise<{locale: string}>;
}) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);

  const [projects, hubs, stages] = await Promise.all([
    getPublicProjects(),
    getHubs(locale),
    getCycleStages(locale),
  ]);

  return (
    <>
      <Nav />
      <main>
        <ProjectsIndex projects={projects} hubs={hubs} stages={stages} />
      </main>
      <Footer />
    </>
  );
}
