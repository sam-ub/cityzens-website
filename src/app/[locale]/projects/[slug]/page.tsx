import type {Metadata} from 'next';
import {notFound} from 'next/navigation';
import {setRequestLocale} from 'next-intl/server';
import {Nav, Footer} from '@/components/ui/Chrome';
import {ProjectEvidencePage} from '@/components/projects/ProjectEvidencePage';
import {getActivations, getHubs, getProject, getProjects} from '@/lib/content';
import type {Locale} from '@/i18n/routing';

type Props = {
  params: Promise<{locale: string; slug: string}>;
};

export async function generateStaticParams() {
  const projects = await getProjects();
  return projects.map((project) => ({slug: project.slug}));
}

export async function generateMetadata({params}: Props): Promise<Metadata> {
  const {slug} = await params;
  const project = await getProject(slug);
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
    getProject(slug),
    getActivations(),
    getHubs(locale as Locale),
  ]);

  if (!project) notFound();

  return (
    <>
      <Nav />
      <ProjectEvidencePage project={project} activations={activations} hubs={hubs} />
      <Footer />
    </>
  );
}
