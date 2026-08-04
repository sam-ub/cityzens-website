import {getTranslations, setRequestLocale} from 'next-intl/server';
import Image from 'next/image';
import {Link} from '@/i18n/navigation';
import type {Locale} from '@/i18n/routing';
import {AuthSplitLayout} from '@/components/auth/AuthSplitLayout';
import {AuthDivider, GoogleAuthButton} from '@/components/auth/GoogleAuthButton';

export default async function LoginPage({
  params
}: {
  params: Promise<{locale: string}>;
}) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const t = await getTranslations('Auth');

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

        <div className="mt-8">
          <GoogleAuthButton label={t('continueWithGoogle')} />
          <AuthDivider label={t('orContinueWith')} />
        </div>

        <form className="space-y-4" action={`/${locale}/dashboard`}>
          <div>
            <label htmlFor="email" className="block text-xs text-ink-soft">
              {t('email')}
            </label>
            <input
              id="email"
              type="email"
              required
              placeholder={t('emailPlaceholder')}
              className="mt-1.5 w-full rounded-lg border border-navy-600 bg-navy-800 px-4 py-3 text-sm text-white placeholder:text-ink-dim"
            />
          </div>
          <div>
            <label htmlFor="password" className="block text-xs text-ink-soft">
              {t('password')}
            </label>
            <input
              id="password"
              type="password"
              required
              className="mt-1.5 w-full rounded-lg border border-navy-600 bg-navy-800 px-4 py-3 text-sm text-white"
            />
          </div>
          <button
            type="submit"
            className="w-full rounded-full bg-orange py-3 text-sm font-medium text-white transition-colors hover:bg-orange-600"
          >
            {t('login')}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-ink-muted">
          {t('noAccount')}{' '}
          <Link href="/register" className="text-orange">
            {t('joinUs')}
          </Link>
        </p>
      </div>
    </AuthSplitLayout>
  );
}
