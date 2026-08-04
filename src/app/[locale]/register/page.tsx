import {getTranslations, setRequestLocale} from 'next-intl/server';
import Image from 'next/image';
import {Link} from '@/i18n/navigation';
import type {Locale} from '@/i18n/routing';
import {getHubs} from '@/lib/content';
import {AuthSplitLayout} from '@/components/auth/AuthSplitLayout';
import {AuthDivider, GoogleAuthButton} from '@/components/auth/GoogleAuthButton';

export default async function RegisterPage({
  params
}: {
  params: Promise<{locale: string}>;
}) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const [t, hubs] = await Promise.all([
    getTranslations('Auth'),
    getHubs(locale)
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
          <GoogleAuthButton label={t('signUpWithGoogle')} />
          <AuthDivider label={t('orContinueWith')} />
        </div>

        <form className="space-y-4" action={`/${locale}/dashboard`}>
          <fieldset className="grid grid-cols-2 gap-2">
            <legend className="mb-2 text-xs text-ink-soft">{t('intent')}</legend>
            <label className="cursor-pointer rounded-lg border border-navy-600 bg-navy-800 p-3 text-center text-sm text-white has-[:checked]:border-orange">
              <input type="radio" name="intent" value="cityzen" defaultChecked className="sr-only" />
              {t('joinRun')}
            </label>
            <label className="cursor-pointer rounded-lg border border-navy-600 bg-navy-800 p-3 text-center text-sm text-white has-[:checked]:border-orange">
              <input type="radio" name="intent" value="host" className="sr-only" />
              {t('hostRun')}
            </label>
          </fieldset>

          <div>
            <label htmlFor="name" className="block text-xs text-ink-soft">{t('fullName')}</label>
            <input id="name" required className="mt-1.5 w-full rounded-lg border border-navy-600 bg-navy-800 px-4 py-3 text-sm text-white" />
          </div>
          <div>
            <label htmlFor="email" className="block text-xs text-ink-soft">{t('email')}</label>
            <input id="email" type="email" required placeholder={t('emailPlaceholder')} className="mt-1.5 w-full rounded-lg border border-navy-600 bg-navy-800 px-4 py-3 text-sm text-white placeholder:text-ink-dim" />
          </div>
          <div>
            <label htmlFor="hub" className="block text-xs text-ink-soft">{t('nearestHub')}</label>
            <select id="hub" className="mt-1.5 w-full rounded-lg border border-navy-600 bg-navy-800 px-4 py-3 text-sm text-white">
              {hubs.filter((hub) => hub.status === 'live').map((hub) => (
                <option key={hub.id} value={hub.id}>{hub.name}</option>
              ))}
              <option value="other">{t('otherHub')}</option>
            </select>
          </div>

          <button type="submit" className="w-full rounded-full bg-orange py-3 text-sm font-medium text-white transition-colors hover:bg-orange-600">
            {t('createAccount')}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-ink-muted">
          {t('hasAccount')} <Link href="/login" className="text-orange">{t('login')}</Link>
        </p>
      </div>
    </AuthSplitLayout>
  );
}
