import {getTranslations, setRequestLocale} from 'next-intl/server';
import Image from 'next/image';
import {Link} from '@/i18n/navigation';
import type {Locale} from '@/i18n/routing';
import {AuthSplitLayout} from '@/components/auth/AuthSplitLayout';
import {AuthDivider, GoogleAuthButton} from '@/components/auth/GoogleAuthButton';
import {RegisterForm} from '@/components/auth/RegisterForm';
import {apiFetch, HUBS} from '@/lib/api';
import type {HubOut} from '@/lib/api';

export default async function RegisterPage({
  params,
  searchParams,
}: {
  params: Promise<{locale: string}>;
  searchParams: Promise<{next?: string}>;
}) {
  const locale = (await params).locale as Locale;
  const {next} = await searchParams;
  setRequestLocale(locale);
  const [t, tg, hubs] = await Promise.all([
    getTranslations('Auth'),
    getTranslations('Guides'),
    apiFetch<HubOut[]>(HUBS.list).catch(() => []),
  ]);

  return (
    <AuthSplitLayout image="/hero/01-run.jpg">
      <div>
        <Link
          href="/"
          aria-label="UrbanBetter Cityzens home"
          className="mb-10 block w-fit"
        >
          <Image
            src="/logos/cityzens_logo.png"
            alt="UrbanBetter Cityzens"
            width={988}
            height={414}
            priority
            className="h-auto w-40"
          />
        </Link>

        <h1 className="display text-3xl text-white">{t('registerTitle')}</h1>
        <p className="mt-2 text-sm text-ink-muted">{t('registerBody')}</p>

        <div className="mt-8">
          <GoogleAuthButton label={t('signUpWithGoogle')} next={next} />
          <AuthDivider label={t('orContinueWith')} />
        </div>

        <RegisterForm locale={locale} hubs={hubs} next={next} />

        <p className="mt-6 text-center text-sm text-ink-muted">
          {t('hasAccount')}{' '}
          <Link
            href={next ? `/login?next=${encodeURIComponent(next)}` : '/login'}
            className="text-orange"
          >
            {t('login')}
          </Link>
        </p>

        <p className="mt-3 text-center text-sm">
          <Link href="/guides/join-a-run" className="text-ink-muted underline-offset-2 transition hover:text-white hover:underline">
            {tg('links.register')}
          </Link>
        </p>
      </div>
    </AuthSplitLayout>
  );
}
