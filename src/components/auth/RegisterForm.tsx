'use client';

import {useActionState} from 'react';
import {useTranslations} from 'next-intl';
import type {Locale} from '@/i18n/routing';
import {registerAction} from '@/app/[locale]/register/actions';
import type {RegisterActionState} from '@/app/[locale]/register/actions';

// Defined here, not in actions.ts: a 'use server' file may only export
// async functions, so a plain initial-state object can't live there.
const initialRegisterState: RegisterActionState = {error: null};

const inputClass =
  'mt-1.5 w-full rounded-lg border border-navy-600 bg-navy-800 px-4 py-3 text-sm text-white';

export function RegisterForm({locale}: {locale: Locale}) {
  const t = useTranslations('Auth');
  const [state, formAction, isPending] = useActionState(
    registerAction.bind(null, locale),
    initialRegisterState,
  );

  return (
    <form className="space-y-4" action={formAction}>
      {state.error ? (
        <p role="alert" className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-sm text-red-200">
          {state.error}
        </p>
      ) : null}

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="firstName" className="block text-xs text-ink-soft">
            {t('firstName')}
          </label>
          <input
            id="firstName"
            name="firstName"
            required
            autoComplete="given-name"
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="lastName" className="block text-xs text-ink-soft">
            {t('lastName')}
          </label>
          <input
            id="lastName"
            name="lastName"
            required
            autoComplete="family-name"
            className={inputClass}
          />
        </div>
      </div>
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
          className={`${inputClass} placeholder:text-ink-dim`}
        />
      </div>
      <div>
        <label htmlFor="password" className="block text-xs text-ink-soft">
          {t('password')}
        </label>
        <input
          id="password"
          name="password"
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          className={inputClass}
        />
        <p className="mt-1 text-xs text-ink-dim">{t('passwordMinLengthHint')}</p>
      </div>

      <button
        type="submit"
        disabled={isPending}
        className="w-full rounded-full bg-orange py-3 text-sm font-medium text-white transition-colors hover:bg-orange-600 disabled:opacity-60"
      >
        {isPending ? t('creatingAccount') : t('createAccount')}
      </button>
    </form>
  );
}
