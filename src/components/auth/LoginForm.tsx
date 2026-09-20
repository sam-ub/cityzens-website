'use client';

import {useActionState, useState} from 'react';
import {Eye, EyeOff} from 'lucide-react';
import {useTranslations} from 'next-intl';
import {Link} from '@/i18n/navigation';
import type {Locale} from '@/i18n/routing';
import {loginAction} from '@/app/[locale]/login/actions';
import type {LoginActionState} from '@/app/[locale]/login/actions';

// Defined here, not in actions.ts: a 'use server' file may only export
// async functions, so a plain initial-state object can't live there.
const initialLoginState: LoginActionState = {error: null};

export function LoginForm({locale, next}: {locale: Locale; next?: string}) {
  const t = useTranslations('Auth');
  const [showPassword, setShowPassword] = useState(false);
  const [state, formAction, isPending] = useActionState(
    loginAction.bind(null, locale),
    initialLoginState,
  );

  return (
    <form className="space-y-4" action={formAction}>
      <input type="hidden" name="next" value={next ?? ''} />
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
        <div className="relative mt-1.5">
          <input
            id="password"
            name="password"
            type={showPassword ? 'text' : 'password'}
            required
            autoComplete="current-password"
            className="w-full rounded-lg border border-navy-600 bg-navy-800 px-4 py-3 pr-12 text-sm text-white"
          />
          <button
            type="button"
            onClick={() => setShowPassword((value) => !value)}
            className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-ink-muted hover:text-white"
            aria-label={showPassword ? t('hidePassword') : t('showPassword')}
            aria-pressed={showPassword}
          >
            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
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
