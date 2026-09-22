import {setRequestLocale} from 'next-intl/server';
import {Nav, Footer} from '@/components/ui/Chrome';
import {Eyebrow, Section} from '@/components/ui';
import {Link} from '@/i18n/navigation';
import {apiFetch, STORIES, type Story} from '@/lib/api';

export const dynamic = 'force-dynamic';

export default async function BlogPage({params, searchParams}: {params: Promise<{locale: string}>; searchParams: Promise<{page?: string}>}) {
  const {locale} = await params;
  setRequestLocale(locale);
  const requestedPage = Number((await searchParams).page || '1');
  const page = Number.isInteger(requestedPage) && requestedPage > 0 && requestedPage <= 1000 ? requestedPage : 1;
  const offset = (page - 1) * 24;
  let stories: Story[] = [];
  let hasNext = false;
  let unavailable = false;
  try {
    stories = await apiFetch<Story[]>(`${STORIES.list}?limit=24&offset=${offset}`);
    if (stories.length === 24) {
      hasNext = (await apiFetch<Story[]>(`${STORIES.list}?limit=1&offset=${offset + 24}`)).length > 0;
    }
  } catch {
    unavailable = true;
  }

  return <><Nav/><main>
    <section className="relative overflow-hidden bg-navy px-6 pb-20 pt-32 md:px-12 lg:px-20">
      <div className="absolute -right-20 top-0 h-72 w-72 rounded-full bg-orange/15 blur-3xl"/>
      <div className="relative mx-auto max-w-6xl"><Eyebrow tone="orange">Community voices</Eyebrow>
        <h1 className="display mt-4 max-w-3xl text-5xl text-white md:text-7xl">Lived experiences</h1>
        <p className="mt-6 max-w-2xl text-lg leading-relaxed text-white/70">Our cities are more than data points. Explore the moments, places and people behind the movement.</p>
        <Link href="/dashboard/blog" className="mt-8 inline-flex rounded-full bg-orange px-6 py-3 text-sm font-semibold text-navy">Share your story</Link>
      </div>
    </section>
    <Section tone="cream"><div className="mx-auto max-w-6xl">
      {unavailable ? <p role="alert" className="rounded-2xl bg-white p-8 text-navy/70">Stories are temporarily unavailable. Please try again soon.</p> :
      stories.length === 0 ? <div className="rounded-3xl bg-white p-10 text-center"><h2 className="text-2xl font-semibold text-navy">Stories are coming soon</h2><p className="mt-2 text-navy/60">Be among the first Cityzens to share a moment from your city.</p></div> :
      <div className="grid gap-7 md:grid-cols-2 lg:grid-cols-3">{stories.map((story) => <Link key={story.id} href={`/blog/${story.slug}`} className="group overflow-hidden rounded-2xl bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-lg">
        <div className="aspect-[4/3] overflow-hidden bg-orange/10">{story.photos[0] && /* eslint-disable-next-line @next/next/no-img-element */ <img src={story.photos[0].url} alt={story.photos[0].alt_text} className="h-full w-full object-cover transition duration-500 group-hover:scale-105"/>}</div>
        <div className="p-6"><p className="text-xs font-semibold uppercase tracking-[.15em] text-orange-800">{story.location || 'Lived experience'} · {story.photos.length} {story.photos.length === 1 ? 'photo' : 'photos'}</p><h2 className="mt-3 text-2xl font-semibold leading-tight text-navy">{story.title}</h2><p className="mt-3 line-clamp-3 text-sm leading-relaxed text-navy/65">{story.body}</p><p className="mt-5 text-xs font-medium text-navy/50">By {story.author_name}</p></div>
      </Link>)}</div>}
      {!unavailable && (page > 1 || hasNext) && <nav aria-label="Story pages" className="mt-10 flex justify-between gap-4 text-sm font-semibold text-orange-800">
        {page > 1 ? <Link href={page === 2 ? '/blog' : `/blog?page=${page - 1}`} className="rounded-full border border-orange/30 px-5 py-3">← Previous stories</Link> : <span/>}
        {hasNext && <Link href={`/blog?page=${page + 1}`} className="rounded-full border border-orange/30 px-5 py-3">More stories →</Link>}
      </nav>}
    </div></Section>
  </main><Footer/></>;
}
