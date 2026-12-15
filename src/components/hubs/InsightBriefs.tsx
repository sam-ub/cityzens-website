/* A hub's insight briefs: PDFs anyone can open or download. Rendered only
   when the hub has at least one. */
import {Download, ExternalLink, FileText} from 'lucide-react';
import {getTranslations} from 'next-intl/server';
import type {InsightBriefOut} from '@/lib/api';
import {formatFileSize, insightBriefHref} from '@/lib/insight-briefs';
import {sectionTitle} from '@/lib/fonts';
import {cn} from '@/lib/utils';

/** Shareable link target: /hubs/lagos_hub#insight_brief */
export const INSIGHT_BRIEFS_ANCHOR = 'insight_brief';

export async function InsightBriefsSection({
  briefs,
  city,
  locale,
  className,
}: {
  briefs: InsightBriefOut[];
  city: string;
  locale: string;
  className?: string;
}) {
  if (!briefs.length) return null;
  const t = await getTranslations('InsightBriefs');

  return (
    <section id={INSIGHT_BRIEFS_ANCHOR} className={cn('scroll-mt-20 py-16 md:py-20', className)}>
      <div className="mx-auto max-w-6xl px-6 md:px-10">
        <div className="mb-10">
          <p className="text-xs font-semibold uppercase tracking-eyebrow text-orange-800">{t('eyebrow')}</p>
          <h2 className={cn(sectionTitle, 'mt-2 text-navy')}>{city ? t('title', {city}) : t('titleNoCity')}</h2>
          <p className="mt-4 max-w-3xl text-lg leading-relaxed text-navy/75">{t('body')}</p>
        </div>
        <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {briefs.map((brief) => (
            <li key={brief.id} className="flex flex-col rounded-2xl border border-navy/10 bg-white p-5">
              <div className="flex items-start gap-4">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-orange-50 text-orange-800">
                  <FileText size={22} aria-hidden />
                </span>
                <div className="min-w-0">
                  <h3 className="font-bold leading-snug text-navy">{brief.title}</h3>
                  <p className="mt-1 text-xs text-navy/55">{t('meta', {size: formatFileSize(brief.file_size, locale)})}</p>
                </div>
              </div>
              <div className="mt-auto flex flex-wrap gap-2 pt-5">
                <a
                  href={insightBriefHref(brief.id)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-cyan-700"
                  aria-label={t('viewLabel', {title: brief.title})}
                >
                  <ExternalLink size={14} aria-hidden /> {t('view')}
                </a>
                <a
                  href={insightBriefHref(brief.id, true)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-navy/20 px-4 py-2 text-sm font-semibold text-navy transition-colors hover:border-navy"
                  aria-label={t('downloadLabel', {title: brief.title})}
                >
                  <Download size={14} aria-hidden /> {t('download')}
                </a>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
