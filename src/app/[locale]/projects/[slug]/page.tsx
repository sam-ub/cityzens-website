import type {Metadata} from 'next';
import {notFound} from 'next/navigation';
import {setRequestLocale} from 'next-intl/server';
import {Nav, Footer} from '@/components/ui/Chrome';
import {ProjectDetail} from '@/components/projects/ProjectDetail';
import {getActivations, getHubs} from '@/lib/content';
import {getPublicProject, getPublicProjects} from '@/lib/public-projects';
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

  const [project, activations, hubs] = await Promise.all([
    getPublicProject(slug),
    getActivations(),
    getHubs(locale as Locale),
  ]);

  if (!project) notFound();

  return (
    <>
      <Nav />
      <ProjectDetail project={project} activations={activations} hubs={hubs} />
      <Footer />
    </>
  );
}
