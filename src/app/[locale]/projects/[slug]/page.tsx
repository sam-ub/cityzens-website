import type {Metadata} from 'next';
import {notFound} from 'next/navigation';
import {setRequestLocale} from 'next-intl/server';
import {Nav, Footer} from '@/components/ui/Chrome';
import {ProjectDetail} from '@/components/projects/ProjectDetail';
import {getHubs} from '@/lib/content';
import {getPublicProject, getPublicProjects, projectActivations} from '@/lib/public-projects';
import {getPublicRuns} from '@/lib/public-runs';
import type {Locale} from '@/i18n/routing';

type Props = {
  params: Promise<{locale: string; slug: string}>;
};

export async function generateStaticParams() {
  const projects = await getPublicProjects();
  return projects.map((project) => ({slug: project.slug}));
}

export async function generateMetadata({params}: Props): Promise<Metadata> {
  const {slug} = await params;
  const project = await getPublicProject(slug);
  if (!project) return {};

  return {
    title: `${project.title} — Cityzens`,
    description: project.summary,
    openGraph: {
      title: project.title,
      description: project.summary,
      images: [project.heroImage],
    },
  };
}

export default async function ProjectPage({params}: Props) {
  const {locale, slug} = await params;
  setRequestLocale(locale);

  const [project, runs, hubs] = await Promise.all([
    getPublicProject(slug),
    getPublicRuns(),
    getHubs(locale as Locale),
  ]);

  if (!project) notFound();
  // Runs whose organiser linked them to this project.
  const activations = projectActivations(project, runs.all);

  return (
    <>
      <Nav />
      <ProjectDetail project={project} activations={activations} hubs={hubs} />
      <Footer />
    </>
  );
}
