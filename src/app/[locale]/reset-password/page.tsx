import {getTranslations, setRequestLocale} from 'next-intl/server';
import Image from 'next/image';
import {Link} from '@/i18n/navigation';
import type {Locale} from '@/i18n/routing';
import {AuthSplitLayout} from '@/components/auth/AuthSplitLayout';
import {ResetPasswordForm} from '@/components/auth/ResetPasswordForm';

export default async function ResetPasswordPage({
  params,
  searchParams
}: {
  params: Promise<{locale: string}>;
  searchParams: Promise<{token?: string}>;
}) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const [t, {token}] = await Promise.all([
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

        <h1 className="display text-3xl text-white">{t('resetPasswordTitle')}</h1>

        {token ? (
          <>
            <p className="mt-2 text-sm text-ink-muted">{t('resetPasswordBody')}</p>
            <ResetPasswordForm locale={locale} token={token} />
          </>
        ) : (
          <>
            <p className="mt-2 text-sm text-ink-muted">{t('invalidResetLink')}</p>
            <Link
              href="/forgot-password"
              className="mt-6 block w-full rounded-full bg-orange py-3 text-center text-sm font-medium text-white transition-colors hover:bg-orange-600"
            >
              {t('requestNewLink')}
            </Link>
          </>
        )}
      </div>
    </AuthSplitLayout>
  );
}
