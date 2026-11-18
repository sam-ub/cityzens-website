'use client';

import {useMemo, useState} from 'react';
import {ArrowRight, PenLine, Search} from 'lucide-react';
import {Link} from '@/i18n/navigation';
import {anton} from '@/lib/fonts';
import {cn} from '@/lib/utils';
import {BLOG_CATEGORIES, type BlogPost} from '@/data/blog';
import {blogAuthor, blogDate, hubLabel, readMinutes} from '@/lib/blog';
import {BlogAvatar, BlogCard, BlogCover} from './BlogParts';

const PAGE = 9;

export function BlogIndex({posts}: {posts: BlogPost[]}) {
  const [category, setCategory] = useState<string>('All');
  const [hub, setHub] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [shown, setShown] = useState(PAGE);

  const featured = posts.find((p) => p.featured) ?? posts[0];
  const hubs = useMemo(() => {
    const ids = [...new Set(posts.map((p) => p.hubId ?? 'network'))];
    return ids.map((id) => ({id, label: id === 'network' ? 'Network-wide' : hubLabel(id)})).sort((a, b) => a.label.localeCompare(b.label));
  }, [posts]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return posts.filter((p) => {
      if (p === featured && category === 'All' && hub === 'all' && !q) return false;
      if (category !== 'All' && p.category !== category) return false;
      if (hub !== 'all' && (p.hubId ?? 'network') !== hub) return false;
      if (q && !`${p.title} ${p.summary} ${p.tags.join(' ')} ${blogAuthor(p).name}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [posts, featured, category, hub, query]);

  const author = featured ? blogAuthor(featured) : null;

  return (
    <>
      <section className="relative isolate overflow-hidden bg-cyan text-white">
        <div className="mx-auto max-w-[1440px] px-4 pb-14 pt-32 md:px-8 md:pb-16 lg:px-20 lg:pt-40">
          <p className="font-mono text-xs font-bold uppercase tracking-eyebrow text-navy md:text-sm">The Cityzens blog</p>
          <h1 className={cn(anton.className, 'mt-3 text-5xl uppercase leading-[0.92] md:text-6xl lg:text-[76px]')}>
            Stories from <span className="text-navy">the streets</span>
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-white md:text-lg">
            Written by Cityzens across our hubs: what we walked, breathed, saw and changed. A supervisor reads every post before it goes live.
          </p>
        </div>
      </section>

      <div className="bg-[#F7F9FC] pb-20">
        <div className="mx-auto max-w-[1440px] px-4 md:px-8 lg:px-20">
          {featured && author ? (
            <Link
              href={`/blog/${featured.slug}`}
              className="group relative mt-10 flex flex-col overflow-hidden rounded-3xl bg-navy text-white shadow-[0_30px_60px_-30px_rgba(1,19,67,0.6)] lg:flex-row"
            >
              <div className="relative aspect-[16/10] lg:aspect-auto lg:min-h-[440px] lg:w-[56%]">
                <BlogCover src={featured.cover} priority sizes="(min-width: 1024px) 56vw, 100vw" className="transition-transform duration-700 group-hover:scale-[1.02]" />
              </div>
              <div className="flex flex-1 flex-col gap-4 p-6 md:p-10">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="rounded-full bg-orange px-3 py-1 text-xs font-semibold">Featured</span>
                  <span className="text-[11px] font-bold uppercase tracking-eyebrow text-cyan-200">
                    {featured.category} · {hubLabel(featured.hubId)}
                  </span>
                </div>
                <h2 className={cn(anton.className, 'text-4xl uppercase leading-[0.98] md:text-5xl')}>{featured.title}</h2>
                <p className="text-base leading-relaxed text-white/80">{featured.summary}</p>
                <div className="flex items-center gap-3">
                  <BlogAvatar author={author} size={36} />
                  <div className="text-sm">
                    <p className="font-semibold">{author.name}</p>
                    <p className="text-white/60">
                      {hubLabel(featured.hubId)} · {blogDate(featured.publishedAt)} · {featured.readMinutes ?? readMinutes(featured.body)} min read
                    </p>
                  </div>
                </div>
                <span className="mt-auto inline-flex w-fit items-center gap-2 rounded-full bg-orange px-5 py-3 text-sm font-semibold">
                  Read the story <ArrowRight size={16} aria-hidden />
                </span>
              </div>
            </Link>
          ) : null}

          <div className="mt-12 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0" role="group" aria-label="Category">
              {['All', ...BLOG_CATEGORIES].map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-pressed={category === c}
                  onClick={() => {
                    setCategory(c);
                    setShown(PAGE);
                  }}
                  className={cn(
                    'shrink-0 rounded-full border-[1.5px] px-4 py-2 text-sm font-semibold transition-colors',
                    category === c ? 'border-navy bg-navy text-white' : 'border-navy/15 bg-white text-navy hover:border-navy/40',
                  )}
                >
                  {c}
                </button>
              ))}
            </div>
            <div className="flex gap-2.5">
              <label className="sr-only" htmlFor="blog-hub">
                Hub
              </label>
              <select
                id="blog-hub"
                value={hub}
                onChange={(e) => {
                  setHub(e.target.value);
                  setShown(PAGE);
                }}
                className="h-11 rounded-xl border-[1.5px] border-navy/15 bg-white px-3 text-sm text-navy"
              >
                <option value="all">All hubs</option>
                {hubs.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.label}
                  </option>
                ))}
              </select>
              <label className="relative flex-1 lg:w-64 lg:flex-none">
                <span className="sr-only">Search posts</span>
                <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-navy/40" aria-hidden />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setShown(PAGE);
                  }}
                  placeholder="Search posts"
                  className="h-11 w-full rounded-xl border-[1.5px] border-navy/15 bg-white pl-9 pr-3 text-sm text-navy placeholder:text-navy/40"
                />
              </label>
            </div>
          </div>

          {filtered.length ? (
            <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3 lg:gap-7">
              {filtered.slice(0, shown).map((post) => (
                <BlogCard key={post.id} post={post} />
              ))}
            </div>
          ) : (
            <p className="mt-10 rounded-2xl border border-dashed border-navy/20 bg-white p-10 text-center text-navy/60">
              {posts.length ? 'No posts match yet. Try another category or hub.' : 'No stories yet. The first ones are being written now.'}
            </p>
          )}
          {filtered.length > shown ? (
            <div className="mt-10 flex justify-center">
              <button type="button" onClick={() => setShown((n) => n + PAGE)} className="rounded-full border-[1.5px] border-navy/15 bg-white px-6 py-3 text-sm font-semibold text-navy hover:border-navy/40">
                Load more posts
              </button>
            </div>
          ) : null}

          <div className="mt-14 flex flex-col gap-5 rounded-3xl bg-cyan p-7 text-white md:flex-row md:items-center md:justify-between md:p-12">
            <div>
              <h2 className={cn(anton.className, 'text-3xl uppercase md:text-4xl')}>Got a story from your walk?</h2>
              <p className="mt-2 max-w-xl text-white/90">Any registered Cityzen can write for the blog. Sign in, write it up, and a supervisor will review it.</p>
            </div>
            <Link href="/write" className="inline-flex w-fit shrink-0 items-center gap-2 rounded-full bg-navy px-6 py-3.5 text-sm font-semibold text-white hover:bg-navy-800">
              <PenLine size={16} aria-hidden /> Write a post
            </Link>
          </div>
        </div>
      </div>
    </>
  );
}
