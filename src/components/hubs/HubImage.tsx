/* A hub-page photo. Site files and our CDN go through next/image; links a
   coordinator pasted from elsewhere are drawn as-is. No hooks: server-safe. */
import Image from 'next/image';
import {canOptimize} from '@/components/runs/RunCard';
import {cn} from '@/lib/utils';

export function HubImage({
  src,
  alt = '',
  className,
  sizes = '(min-width: 1024px) 33vw, 100vw',
  priority,
  fit = 'cover',
}: {
  src: string;
  alt?: string;
  className?: string;
  sizes?: string;
  priority?: boolean;
  fit?: 'cover' | 'contain';
}) {
  const objectFit = fit === 'cover' ? 'object-cover' : 'object-contain';
  // /api/... answers with a redirect to a short-lived S3 link, which the optimiser can't cache.
  if (!src.startsWith('/api/') && canOptimize(src)) {
    return <Image src={src} alt={alt} fill sizes={sizes} priority={priority} className={cn(objectFit, className)} />;
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      loading={priority ? 'eager' : 'lazy'}
      className={cn('absolute inset-0 h-full w-full', objectFit, className)}
    />
  );
}

export function PersonPhoto({
  src,
  initials,
  className,
}: {
  src: string | null;
  initials: string;
  className?: string;
}) {
  return (
    <div className={cn('relative shrink-0 overflow-hidden rounded-full bg-cyan-100', className)}>
      {src ? (
        <HubImage src={src} sizes="160px" />
      ) : (
        <span aria-hidden className="absolute inset-0 flex items-center justify-center font-bold text-cyan-700">
          {initials}
        </span>
      )}
    </div>
  );
}
