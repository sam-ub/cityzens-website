import {getTranslations, setRequestLocale} from 'next-intl/server';
import Image from 'next/image';
import {Link, redirect} from '@/i18n/navigation';
import type {Locale} from '@/i18n/routing';
import {AuthSplitLayout} from '@/components/auth/AuthSplitLayout';
import {ChooseHubForm} from '@/components/auth/ChooseHubForm';
import {logoutAction} from '@/lib/session-actions';
import {apiFetch, HUBS, type HubOut} from '@/lib/api';
import {getSession, needsHub, chooseHubPath} from '@/lib/auth';
import {safeRedirectPath} from '@/lib/safe-redirect';

export default async function ChooseHubPage({
  params,
  searchParams,
}: {
  params: Promise<{locale: string}>;
  searchParams: Promise<{next?: string}>;
}) {
  const locale = (await params).locale as Locale;
  const {next: rawNext} = await searchParams;
  setRequestLocale(locale);
  const next = safeRedirectPath(rawNext);

  const user = await getSession();
  if (!user) {
    redirect({href: `/login?next=${encodeURIComponent(chooseHubPath(next))}`, locale});
    return null;
  }
  if (!needsHub(user)) {
    redirect({href: next, locale});
    return null;
  }

  const [t, hubs] = await Promise.all([
    getTranslations('Auth'),
    apiFetch<HubOut[]>(HUBS.list).catch(() => []),
  ]);

  return (
    <AuthSplitLayout image="/hero/01-run.jpg">
      <div>
        <Link href="/" aria-label="UrbanBetter Cityzens home" className="mb-10 block w-fit">
          <Image
            src="/logos/cityzens_logo.png"
            alt="UrbanBetter Cityzens"
            width={988}
            height={414}
            priority
            className="h-auto w-40"
          />
        </Link>
        <h1 className="display text-3xl text-white">{t('chooseHubTitle')}</h1>
        <p className="mt-2 text-sm text-ink-muted">{t('chooseHubBody')}</p>
        <ChooseHubForm locale={locale} hubs={hubs} next={next} />
        <form action={logoutAction.bind(null, locale)} className="mt-6 text-center">
          <button type="submit" className="text-sm text-ink-muted hover:text-white">
            {t('signOut')}
          </button>
        </form>
      </div>
    </AuthSplitLayout>
  );
}
