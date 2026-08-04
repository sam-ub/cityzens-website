import {getTranslations} from 'next-intl/server';

type PageKey = 'runs' | 'training' | 'host' | 'data' | 'settings';

export async function DashboardPlaceholder({page}: {page: PageKey}) {
  const t = await getTranslations('Dashboard');

  return (
    <div className="mx-auto max-w-4xl">
      <h2 className="text-lg font-medium text-navy">
        {t(`pages.${page}Title`)}
      </h2>
      <p className="mt-2 text-sm text-navy/60">
        {t(`pages.${page}Body`)}
      </p>
      <div className="mt-8 rounded-lg border border-dashed border-navy/20 p-12 text-center">
        <p className="text-sm text-navy/50">{t('notBuilt')}</p>
      </div>
    </div>
  );
}
