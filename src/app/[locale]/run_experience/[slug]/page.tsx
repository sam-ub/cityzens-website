import type {Metadata} from 'next';
import {notFound, redirect} from 'next/navigation';
import {setRequestLocale} from 'next-intl/server';
import {Nav, Footer} from '@/components/ui/Chrome';
import {RunExperience} from '@/components/runs/RunExperience';
import {getPublicRunBySlug, getRunExperience} from '@/lib/run-experience';

/* Public page for a completed run: details, lived experiences (photos and
   notes), the route and its air quality, and the way into the data portal.
   Past-run "View evidence" links land here. */

type Props = {
  params: Promise<{locale: string; slug: string}>;
};

export async function generateMetadata({params}: Props): Promise<Metadata> {
  const {slug} = await params;
  const run = await getPublicRunBySlug(slug);
  if (!run) return {};

  return {
    title: `${run.name} — Cityzens`,
    description: run.summary || undefined,
    openGraph: {
      title: run.name,
      description: run.summary || undefined,
      images: run.image ? [run.image] : undefined,
    },
  };
}

export default async function RunExperiencePage({params}: Props) {
  const {locale, slug} = await params;
  setRequestLocale(locale);

  const data = await getRunExperience(slug);
  if (!data) notFound();
  // A run that hasn't happened yet has no experience to show; send people to its join page.
  if (data.run.upcoming) redirect(`/${locale}/run/${data.run.slug}`);

  return (
    <>
      <Nav />
      <RunExperience data={data} />
      <Footer />
    </>
  );
}
