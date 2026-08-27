import {getTranslations, setRequestLocale} from 'next-intl/server';
import {Nav, Footer} from '@/components/ui/Chrome';
import {Eyebrow, Section} from '@/components/ui';
import {ProjectCard} from '@/components/projects/ProjectCards';
import {getHubs, getProjects} from '@/lib/content';
import type {Locale} from '@/i18n/routing';

export default async function ProjectsPage({
  params,
}: {
  params: Promise<{locale: string}>;
}) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);

  const [projects, hubs, t] = await Promise.all([
    getProjects(),
    getHubs(locale),
    getTranslations('ProjectsPage'),
  ]);

  return (
    <>
      <Nav />
      <main>
        <section className="relative overflow-hidden bg-navy px-6 pb-20 pt-32 md:px-12 md:pb-24 lg:px-20">
          <div className="absolute -right-20 top-10 h-72 w-72 rounded-full bg-orange/15 blur-3xl" />
          <div className="absolute -left-20 bottom-0 h-64 w-64 rounded-full bg-cyan/10 blur-3xl" />
          <div className="relative mx-auto max-w-6xl">
            <Eyebrow tone="orange">{t('eyebrow')}</Eyebrow>
            <h1 className="display mt-4 max-w-3xl text-4xl text-white md:text-6xl">
              {t('title')}
            </h1>
            <p className="mt-6 max-w-2xl text-base leading-relaxed text-ink-soft md:text-lg">
              {t('body')}
            </p>
          </div>
        </section>

        <Section tone="light">
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {projects.map((project, index) => (
              <ProjectCard
                key={project.id}
                project={project}
                hubs={hubs}
                index={index}
              />
            ))}
          </div>
        </Section>
      </main>
      <Footer />
    </>
  );
}
