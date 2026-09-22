import {notFound} from 'next/navigation';
import type {Metadata} from 'next';
import {cache} from 'react';
import {setRequestLocale} from 'next-intl/server';
import {Nav, Footer} from '@/components/ui/Chrome';
import {Eyebrow, Section} from '@/components/ui';
import {Link} from '@/i18n/navigation';
import {apiFetch, ApiError, STORIES, type Story} from '@/lib/api';
import {StoryGallery} from '@/components/stories/StoryGallery';

export const dynamic = 'force-dynamic';

const loadStory = cache((slug: string) => apiFetch<Story>(STORIES.bySlug(slug)));

export async function generateMetadata({params}: {params: Promise<{locale: string; slug: string}>}): Promise<Metadata> {
  const {slug} = await params;
  try {
    const story = await loadStory(slug);
    return {
      title: `${story.title} | Cityzens`,
      description: story.body.slice(0, 155),
      openGraph: {
        title: story.title,
        description: story.body.slice(0, 155),
        type: 'article',
        images: story.photos[0] ? [{url: story.photos[0].url, alt: story.photos[0].alt_text}] : [],
      },
    };
  } catch {
    return {title: 'Lived Experience | Cityzens'};
  }
}

export default async function StoryPage({params}: {params: Promise<{locale: string; slug: string}>}) {
  const {locale, slug} = await params;
  setRequestLocale(locale);
  let story: Story;
  try {
    story = await loadStory(slug);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    return <><Nav/><main className="min-h-[70vh] bg-cream px-6 pb-20 pt-32"><div className="mx-auto max-w-4xl rounded-2xl bg-white p-8 text-navy">This story is temporarily unavailable. Please try again soon.</div></main><Footer/></>;
  }

  return <><Nav/><main>
    <section className="bg-navy px-6 pb-16 pt-32 md:px-12 lg:px-20"><div className="mx-auto max-w-5xl"><Link href="/blog" className="text-sm text-orange hover:underline">← All stories</Link><div className="mt-9"><Eyebrow tone="orange">Lived experience</Eyebrow></div><h1 className="display mt-4 max-w-4xl text-5xl text-white md:text-7xl">{story.title}</h1><p className="mt-6 text-sm text-white/60">By {story.author_name}{story.location ? ` · ${story.location}` : ''}{story.published_at ? ` · ${new Date(story.published_at).toLocaleDateString(locale, {year: 'numeric', month: 'long', day: 'numeric'})}` : ''}</p></div></section>
    <Section tone="cream"><article className="mx-auto max-w-5xl"><StoryGallery photos={story.photos}/><p className="mx-auto mt-12 max-w-3xl whitespace-pre-wrap text-lg leading-8 text-navy/80">{story.body}</p><div className="mx-auto mt-14 max-w-3xl border-t border-navy/10 pt-8"><Link href="/blog" className="text-sm font-semibold text-orange-800 underline underline-offset-4">Explore more stories</Link></div></article></Section>
  </main><Footer/></>;
}
