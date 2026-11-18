import {ArrowRight, Map as MapIcon, BarChart3} from 'lucide-react';
import {Link} from '@/i18n/navigation';
import {anton} from '@/lib/fonts';
import {cn} from '@/lib/utils';
import type {BlogPost} from '@/data/blog';
import {blogAuthor, blogDate, hubLabel, readMinutes, type AuthorView} from '@/lib/blog';
import {BlogAvatar, BlogBody, BlogCard, BlogCover} from './BlogParts';
import {ShareButtons} from './ShareButtons';

function RunCard({post}: {post: BlogPost}) {
  const run = post.run;
  if (!run) return null;
  return (
    <div className="overflow-hidden rounded-2xl border border-navy/10 bg-white">
      <div className="bg-cyan px-5 py-4 text-white">
        <p className="text-[11px] font-bold uppercase tracking-eyebrow text-white/80">From the run</p>
        <p className="mt-1 text-lg font-bold leading-snug">{run.title}</p>
        <p className="mt-1 text-sm text-white/85">
          {[
            run.date ? blogDate(`${run.date}T10:00:00Z`) : null,
            `${run.cityzens} Cityzen${run.cityzens === 1 ? '' : 's'}`,
            run.km != null ? `${run.km} km` : null,
            run.hotspots != null ? `${run.hotspots} hotspot${run.hotspots === 1 ? '' : 's'}` : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </div>
      <div className="flex flex-col gap-2 p-4">
        <Link href={`/data/story?run=${run.id}`} className="inline-flex items-center justify-center gap-2 rounded-full bg-orange px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-600">
          <MapIcon size={15} aria-hidden /> Play the story map
        </Link>
        <Link href={`/data?run=${run.id}`} className="inline-flex items-center justify-center gap-2 rounded-full border-[1.5px] border-navy/15 px-4 py-2.5 text-sm font-semibold text-navy hover:border-navy/40">
          <BarChart3 size={15} aria-hidden /> See the data
        </Link>
      </div>
    </div>
  );
}

/** One post. `author` lets the dashboard preview show the signed-in writer. */
export function BlogPostView({post, related = [], author: authorOverride, preview}: {post: BlogPost; related?: BlogPost[]; author?: AuthorView; preview?: boolean}) {
  const author = authorOverride ?? blogAuthor(post);
  const date = post.publishedAt ?? post.updatedAt;

  return (
    <article>
      <header className={cn('relative isolate flex items-end overflow-hidden bg-navy text-white', preview ? 'min-h-[380px] md:min-h-[440px]' : 'min-h-[460px] md:min-h-[560px]')}>
        <BlogCover src={post.cover} priority sizes="100vw" className="-z-20" />
        <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-b from-navy/60 via-navy/35 to-navy/95" />
        <div className={cn('mx-auto w-full max-w-[960px] px-4 pb-10 md:px-8 md:pb-14', preview ? 'pt-16' : 'pt-32')}>
          {!preview ? (
            <nav aria-label="Breadcrumb" className="text-sm text-white/70">
              <Link href="/blog" className="hover:text-white hover:underline">
                Blog
              </Link>{' '}
              › {post.category}
            </nav>
          ) : null}
          <p className="mt-4 text-xs font-bold uppercase tracking-eyebrow text-orange md:text-sm">
            {post.category} · {hubLabel(post.hubId)}
          </p>
          <h1 className={cn(anton.className, 'mt-3 text-[44px] uppercase leading-[0.95] md:text-7xl')}>{post.title || 'Untitled'}</h1>
        </div>
      </header>

      <div className="mx-auto max-w-[960px] px-4 md:px-8">
        <div className="flex flex-col gap-4 border-b border-navy/10 py-6 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3">
            <BlogAvatar author={author} size={46} />
            <div>
              <p className="font-bold text-navy">{author.name}</p>
              <p className="text-sm text-navy/55">
                {author.role} · {hubLabel(post.hubId)} · {blogDate(date)} · {post.readMinutes ?? readMinutes(post.body)} min read
              </p>
            </div>
          </div>
          {!preview ? <ShareButtons title={post.title} /> : null}
        </div>

        <div className="grid gap-10 py-10 lg:grid-cols-[minmax(0,1fr)_260px]">
          <div>
            {/* No summary lead: the summary is the post's own opening words, so it would repeat them. */}
            <BlogBody body={post.body} />
          </div>
          <aside className="flex flex-col gap-4 lg:sticky lg:top-24 lg:self-start">
            <RunCard post={post} />
            {post.tags.length ? (
              <div className="rounded-2xl border border-navy/10 bg-white p-4">
                <p className="text-[11px] font-bold uppercase tracking-eyebrow text-navy/50">Tags</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {post.tags.map((tag) => (
                    <span key={tag} className="rounded-full bg-[#EEF2F7] px-3 py-1 text-xs font-semibold text-navy">
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}
          </aside>
        </div>

        {author.bio ? (
          <div className="flex items-start gap-4 border-t border-navy/10 py-8">
            <BlogAvatar author={author} size={56} />
            <div>
              <p className="font-bold text-navy">{author.name}</p>
              <p className="mt-1 text-sm leading-6 text-navy/60">{author.bio}</p>
            </div>
          </div>
        ) : null}
      </div>

      {related.length ? (
        <section className="bg-[#F7F9FC] py-14">
          <div className="mx-auto max-w-[1440px] px-4 md:px-8 lg:px-20">
            <div className="flex items-end justify-between gap-4">
              <h2 className={cn(anton.className, 'text-3xl uppercase text-navy md:text-4xl')}>
                {post.hubId && related.some((p) => p.hubId === post.hubId) ? `More from ${hubLabel(post.hubId)}` : 'More stories'}
              </h2>
              <Link href="/blog" className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-navy hover:underline">
                All posts <ArrowRight size={14} aria-hidden />
              </Link>
            </div>
            <div className="mt-6 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {related.map((p) => (
                <BlogCard key={p.id} post={p} />
              ))}
            </div>
          </div>
        </section>
      ) : null}
    </article>
  );
}
