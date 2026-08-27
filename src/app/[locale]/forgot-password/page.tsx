import {getTranslations, setRequestLocale} from 'next-intl/server';
import Image from 'next/image';
import {Link} from '@/i18n/navigation';
import type {Locale} from '@/i18n/routing';
import {AuthSplitLayout} from '@/components/auth/AuthSplitLayout';
import {ForgotPasswordForm} from '@/components/auth/ForgotPasswordForm';

export default async function ForgotPasswordPage({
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

        <h1 className="display text-3xl text-white">{t('forgotPasswordTitle')}</h1>
        <p className="mt-2 text-sm text-ink-muted">{t('forgotPasswordBody')}</p>

        <ForgotPasswordForm />
      </div>
    </AuthSplitLayout>
  );
}
