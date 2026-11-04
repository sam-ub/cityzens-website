import type {Metadata} from 'next';
import {setRequestLocale} from 'next-intl/server';
import {redirect} from '@/i18n/navigation';
import type {Locale} from '@/i18n/routing';
import {can, getSession} from '@/lib/auth';
import {RunStoryMap} from '@/components/story/RunStoryMap';

/* The lived-experience story map for one organised run, opened from the data
   portal's "Story map" button (`/data/story?run=<id>`). Run leaders and staff
   only, the same people who see the button. */

export const metadata: Metadata = {
  title: 'Story map — Cityzens',
  robots: {index: false},
};

export default async function StoryMapPage({
  params,
  searchParams,
}: {
  params: Promise<{locale: string}>;
  searchParams: Promise<{run?: string}>;
}) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const {run} = await searchParams;
  const runId = run && /^\d+$/.test(run) ? Number(run) : null;

  const user = await getSession();
  if (!user) {
    const next = runId != null ? `/data/story?run=${runId}` : '/data';
    redirect({href: `/login?next=${encodeURIComponent(next)}`, locale});
    return null;
  }
  if (runId == null || !can(user, 'view-story-map')) {
    redirect({href: runId != null ? `/data?run=${runId}` : '/data', locale});
    return null;
  }

  return <RunStoryMap runId={runId} />;
}
