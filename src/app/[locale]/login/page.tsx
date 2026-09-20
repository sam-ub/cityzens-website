import {getTranslations, setRequestLocale} from 'next-intl/server';
import Image from 'next/image';
import {Link} from '@/i18n/navigation';
import type {Locale} from '@/i18n/routing';
import {AuthSplitLayout} from '@/components/auth/AuthSplitLayout';
import {AuthDivider, GoogleAuthButton} from '@/components/auth/GoogleAuthButton';
import {LoginForm} from '@/components/auth/LoginForm';

export default async function LoginPage({
  params,
  searchParams
}: {
  params: Promise<{locale: string}>;
  searchParams: Promise<{reset?: string; next?: string}>;
}) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const [t, {reset, next}] = await Promise.all([
    getTranslations('Auth'),
    searchParams
  ]);

  return (
    <AuthSplitLayout image="/hero/02-insight.jpg">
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

        <h1 className="display text-3xl text-white">{t('loginTitle')}</h1>
        <p className="mt-2 text-sm text-ink-muted">{t('loginBody')}</p>

        {reset === 'success' ? (
          <p className="mt-4 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-200">
            {t('resetPasswordSuccessBanner')}
          </p>
        ) : null}

        <div className="mt-8">
          <GoogleAuthButton label={t('continueWithGoogle')} next={next} />
          <AuthDivider label={t('orContinueWith')} />
        </div>

        <LoginForm locale={locale} next={next} />

        <p className="mt-6 text-center text-sm text-ink-muted">
          {t('noAccount')}{' '}
          <Link
            href={next ? `/register?next=${encodeURIComponent(next)}` : '/register'}
            className="text-orange"
          >
            {t('joinUs')}
          </Link>
        </p>
      </div>
    </AuthSplitLayout>
  );
}
