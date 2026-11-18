import {getTranslations} from 'next-intl/server';
import {ArrowRight, PenLine} from 'lucide-react';
import {Link} from '@/i18n/navigation';
import {cn} from '@/lib/utils';
import {sectionTitle} from '@/lib/fonts';
import {BlogCard} from '@/components/blog/BlogParts';
import type {BlogPost} from '@/data/blog';

/* "From the blog": the newest published posts, under "Our reach", and a
   "Write a post" button. The page passes the first few from getPublishedPosts.
   Before any post is published the section still shows, inviting the first. */
export async function HomeBlogSection({posts}: {posts: BlogPost[]}) {
  const t = await getTranslations('Landing');
  // /write sends signed-in Cityzens to the editor and everyone else to log in first.
  const writeButton = (
    <Link
      href="/write"
      className="inline-flex min-h-11 items-center gap-2 self-start rounded-full bg-orange px-6 text-base font-extrabold text-white transition-colors hover:bg-orange-600 md:self-auto"
    >
      <PenLine size={16} aria-hidden />
      {t('writePost')}
    </Link>
  );

  return (
    <section id="blog" className="scroll-mt-20 bg-white py-20 md:py-28">
      <div className="mx-auto max-w-[1440px] px-4 md:px-8 lg:px-20">
        <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="font-mono text-xs font-bold uppercase tracking-eyebrow text-cyan-600 md:text-sm">{t('blog')}</p>
            <h2 className={cn(sectionTitle, 'mt-2 max-w-[16ch] text-navy')}>{t('blogTitle')}</h2>
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            {posts.length ? (
              <Link
                href="/blog"
                className="inline-flex min-h-11 items-center gap-2 text-base font-extrabold text-cyan-600 transition-colors hover:text-navy"
              >
                {t('allPosts')}
                <ArrowRight size={16} aria-hidden />
              </Link>
            ) : null}
            {writeButton}
          </div>
        </div>

        {posts.length ? (
          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {posts.map((post) => (
              <BlogCard key={post.id} post={post} />
            ))}
          </div>
        ) : (
          <p className="mt-10 rounded-2xl border border-dashed border-navy/20 bg-[#F7F9FC] p-8 text-center text-base text-ink-body">{t('blogEmpty')}</p>
        )}
      </div>
    </section>
  );
}
