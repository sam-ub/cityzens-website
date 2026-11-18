/* Small pieces shared by the public blog and the dashboard blog. No hooks: usable from server and client components. */
import Image from 'next/image';
import {Link} from '@/i18n/navigation';
import type {BlogPost, BlogStatus} from '@/data/blog';
import {blogAuthor, blogDate, displayImageSrc, hubLabel, parseBlogBody, readMinutes, STATUS_LABEL, type AuthorView, type BlogInline} from '@/lib/blog';
import {canOptimize} from '@/components/runs/RunCard';
import {cn} from '@/lib/utils';

/**
 * A cover or inline photo. Site photos and CDN run photos go through
 * next/image; blog uploads are drawn as-is, because `/api/blog/images/...`
 * answers with a redirect to a short-lived S3 link, which the image optimiser
 * can't cache.
 */
export function BlogCover({src, alt = '', className, priority, sizes = '(min-width: 1024px) 33vw, 100vw'}: {src: string; alt?: string; className?: string; priority?: boolean; sizes?: string}) {
  if (!src) return <div className={cn('absolute inset-0 bg-gradient-to-br from-cyan-100 to-cyan-200', className)} aria-hidden />;
  const shown = displayImageSrc(src);
  if (!shown.startsWith('/api/') && canOptimize(shown)) {
    return <Image src={shown} alt={alt} fill priority={priority} sizes={sizes} className={cn('object-cover', className)} />;
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={shown} alt={alt} loading={priority ? 'eager' : 'lazy'} className={cn('absolute inset-0 h-full w-full object-cover', className)} />;
}

export function BlogAvatar({author, size = 32}: {author: Pick<AuthorView, 'initials' | 'color'>; size?: number}) {
  return (
    <span
      aria-hidden
      className="inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white"
      style={{width: size, height: size, background: author.color, fontSize: Math.round(size * 0.36)}}
    >
      {author.initials}
    </span>
  );
}

const STATUS_STYLE: Record<BlogStatus, string> = {
  draft: 'bg-[#EEF2F7] text-[#41506E]',
  review: 'bg-cyan-50 text-cyan-700',
  changes: 'bg-orange-50 text-[#9C4E0C]',
  published: 'bg-[#E6F6EC] text-[#1E7A45]',
  declined: 'bg-[#FDE8E5] text-[#A52A1C]',
};

export function StatusChip({status, className}: {status: BlogStatus; className?: string}) {
  return (
    <span className={cn('inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold', STATUS_STYLE[status], className)}>
      <i className="block h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
      {STATUS_LABEL[status]}
    </span>
  );
}

export function BlogCard({post, author, href, compact}: {post: BlogPost; author?: AuthorView; href?: string; compact?: boolean}) {
  const who = author ?? blogAuthor(post);
  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-2xl border border-navy/10 bg-white shadow-[0_1px_2px_rgba(1,19,67,0.04)] transition-shadow hover:shadow-[0_14px_30px_-18px_rgba(1,19,67,0.35)]">
      <Link href={href ?? `/blog/${post.slug}`} className="flex h-full flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan">
        <div className={cn('relative overflow-hidden bg-cyan-50', compact ? 'aspect-[16/9]' : 'aspect-[16/10]')}>
          <BlogCover src={post.cover} className="transition-transform duration-500 group-hover:scale-[1.03]" />
        </div>
        <div className="flex flex-1 flex-col gap-2 p-5">
          <p className="text-[11px] font-bold uppercase tracking-eyebrow text-orange">
            {post.category} <span className="font-medium normal-case tracking-normal text-navy/50">· {hubLabel(post.hubId)}</span>
          </p>
          <h3 className="text-lg font-bold leading-snug text-navy">{post.title || 'Untitled'}</h3>
          {!compact && post.summary ? <p className="text-sm leading-6 text-navy/60">{post.summary}</p> : null}
          <div className="mt-auto flex items-center gap-2.5 pt-3 text-[13px] leading-tight">
            <BlogAvatar author={who} size={30} />
            <div className="min-w-0">
              <p className="truncate font-semibold text-navy">{who.name}</p>
              <p className="truncate text-navy/50">
                {blogDate(post.publishedAt)} · {post.readMinutes ?? readMinutes(post.body)} min read
              </p>
            </div>
          </div>
        </div>
      </Link>
    </article>
  );
}

function Inline({parts}: {parts: BlogInline[]}) {
  return (
    <>
      {parts.map((part, i) => {
        if (part.href) {
          // Other sites open in a new tab; nofollow because readers, not us, chose the link.
          const external = !part.href.startsWith('/');
          return (
            <a
              key={i}
              href={part.href}
              {...(external ? {target: '_blank', rel: 'noopener noreferrer nofollow'} : {})}
              className="font-semibold text-cyan-700 underline decoration-cyan-700/40 underline-offset-[3px] hover:decoration-cyan-700"
            >
              {part.text}
            </a>
          );
        }
        if (part.bold) return <strong key={i} className="font-semibold text-navy">{part.text}</strong>;
        if (part.italic) return <em key={i}>{part.text}</em>;
        return <span key={i}>{part.text}</span>;
      })}
    </>
  );
}

/** A post's text, from the simple format in src/data/blog.ts. */
export function BlogBody({body, size = 'lg'}: {body: string; size?: 'lg' | 'md'}) {
  const blocks = parseBlogBody(body);
  const text = size === 'lg' ? 'text-[17px] leading-[1.8] md:text-lg' : 'text-[15px] leading-7';
  return (
    <div className={cn('flex flex-col gap-6 text-[#1d2b4f]', text)}>
      {blocks.map((block, i) => {
        switch (block.kind) {
          case 'h2':
            return <h2 key={i} className="mt-2 text-2xl font-bold leading-tight text-navy">{block.text}</h2>;
          case 'quote':
            return (
              <blockquote key={i} className="border-l-4 border-orange py-1 pl-6 text-2xl font-semibold leading-snug text-navy md:text-[28px]">
                <Inline parts={block.parts} />
              </blockquote>
            );
          case 'list':
            return (
              <ul key={i} className="flex list-disc flex-col gap-2 pl-6 marker:text-orange">
                {block.items.map((item, j) => (
                  <li key={j}>
                    <Inline parts={item} />
                  </li>
                ))}
              </ul>
            );
          case 'olist':
            return (
              <ol key={i} className="flex list-decimal flex-col gap-2 pl-6 marker:font-bold marker:text-orange">
                {block.items.map((item, j) => (
                  <li key={j}>
                    <Inline parts={item} />
                  </li>
                ))}
              </ol>
            );
          case 'image':
            return (
              <figure key={i} className="m-0">
                <div className="relative aspect-[16/10] overflow-hidden rounded-2xl bg-cyan-50">
                  <BlogCover src={block.src} alt={block.caption} sizes="(min-width: 1024px) 720px, 100vw" />
                </div>
                {block.caption ? <figcaption className="mt-2 text-sm text-navy/55">{block.caption}</figcaption> : null}
              </figure>
            );
          default:
            return (
              <p key={i}>
                <Inline parts={block.parts} />
              </p>
            );
        }
      })}
    </div>
  );
}
