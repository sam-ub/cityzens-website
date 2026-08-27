'use client';

import {useActionState} from 'react';
import {useTranslations} from 'next-intl';
import {Link} from '@/i18n/navigation';
import type {Locale} from '@/i18n/routing';
import {loginAction} from '@/app/[locale]/login/actions';
import type {LoginActionState} from '@/app/[locale]/login/actions';

// Defined here, not in actions.ts: a 'use server' file may only export
// async functions, so a plain initial-state object can't live there.
const initialLoginState: LoginActionState = {error: null};

export function LoginForm({locale}: {locale: Locale}) {
  const t = useTranslations('Auth');
  const [state, formAction, isPending] = useActionState(
    loginAction.bind(null, locale),
    initialLoginState,
  );

  return (
    <form className="space-y-4" action={formAction}>
      {state.error ? (
        <p role="alert" className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-sm text-red-200">
          {state.error}
        </p>
      ) : null}

      <div>
        <label htmlFor="email" className="block text-xs text-ink-soft">
          {t('email')}
        </label>
        <input
          id="email"
          name="email"
          type="email"
          required
          autoComplete="email"
          placeholder={t('emailPlaceholder')}
          className="mt-1.5 w-full rounded-lg border border-navy-600 bg-navy-800 px-4 py-3 text-sm text-white placeholder:text-ink-dim"
        />
      </div>
      <div>
        <div className="flex items-center justify-between">
          <label htmlFor="password" className="block text-xs text-ink-soft">
            {t('password')}
          </label>
          <Link href="/forgot-password" className="text-xs text-orange">
            {t('forgotPassword')}
          </Link>
        </div>
        <input
          id="password"
          name="password"
          type="password"
          required
          autoComplete="current-password"
          className="mt-1.5 w-full rounded-lg border border-navy-600 bg-navy-800 px-4 py-3 text-sm text-white"
        />
      </div>
      <button
        type="submit"
        disabled={isPending}
        className="w-full rounded-full bg-orange py-3 text-sm font-medium text-white transition-colors hover:bg-orange-600 disabled:opacity-60"
      >
        {isPending ? t('loggingIn') : t('login')}
      </button>
    </form>
  );
}
