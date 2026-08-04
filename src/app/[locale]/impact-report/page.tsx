import {getTranslations, setRequestLocale} from 'next-intl/server';
import type {Locale} from '@/i18n/routing';

export default async function ImpactReportPage({
  params
}: {
  params: Promise<{locale: string}>;
}) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const t = await getTranslations('Landing');

  return (
    <main className="flex h-screen flex-col bg-navy">
      <div className="flex items-center justify-between px-6 py-4">
        <p className="text-sm font-medium text-white">{t('impactReport')}</p>
        <a
          href="/pdfs/1.pdf"
          download
          className="text-sm text-ink-soft transition-colors hover:text-white"
        >
          {t('downloadReport')}
        </a>
      </div>
      <iframe
        title={t('impactReport')}
        src="/pdfs/1.pdf#toolbar=1&navpanes=0"
        className="h-full w-full border-0 bg-white"
      />
    </main>
  );
}
