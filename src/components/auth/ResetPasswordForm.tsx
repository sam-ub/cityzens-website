'use client';

import {useActionState, useState} from 'react';
import {useTranslations} from 'next-intl';
import {Link} from '@/i18n/navigation';
import type {Locale} from '@/i18n/routing';
import {resetPasswordAction} from '@/app/[locale]/reset-password/actions';
import type {ResetPasswordActionState} from '@/app/[locale]/reset-password/actions';

// Defined here, not in actions.ts: a 'use server' file may only export
// async functions, so a plain initial-state object can't live there.
const initialResetPasswordState: ResetPasswordActionState = {error: null};

export function ResetPasswordForm({locale, token}: {locale: Locale; token: string}) {
  const t = useTranslations('Auth');
  const [state, formAction, isPending] = useActionState(
    resetPasswordAction.bind(null, locale, token),
    initialResetPasswordState,
  );
  const [mismatch, setMismatch] = useState(false);

  return (
    <form
      className="mt-8 space-y-4"
      action={formAction}
      onSubmit={(event) => {
        const form = event.currentTarget;
        const newPassword = (form.elements.namedItem('newPassword') as HTMLInputElement).value;
        const confirmPassword = (form.elements.namedItem('confirmPassword') as HTMLInputElement).value;
        if (newPassword !== confirmPassword) {
          event.preventDefault();
          setMismatch(true);
        } else {
          setMismatch(false);
        }
      }}
    >
      {mismatch ? (
        <p role="alert" className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-sm text-red-200">
          {t('passwordMismatch')}
        </p>
      ) : state.error ? (
        <p role="alert" className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-sm text-red-200">
          {state.error}
        </p>
      ) : null}

      <div>
        <label htmlFor="newPassword" className="block text-xs text-ink-soft">
          {t('newPassword')}
        </label>
        <input
          id="newPassword"
          name="newPassword"
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          className="mt-1.5 w-full rounded-lg border border-navy-600 bg-navy-800 px-4 py-3 text-sm text-white"
        />
        <p className="mt-1 text-xs text-ink-dim">{t('passwordMinLengthHint')}</p>
      </div>
      <div>
        <label htmlFor="confirmPassword" className="block text-xs text-ink-soft">
          {t('confirmPassword')}
        </label>
        <input
          id="confirmPassword"
          name="confirmPassword"
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          className="mt-1.5 w-full rounded-lg border border-navy-600 bg-navy-800 px-4 py-3 text-sm text-white"
        />
      </div>

      <button
        type="submit"
        disabled={isPending}
        className="w-full rounded-full bg-orange py-3 text-sm font-medium text-white transition-colors hover:bg-orange-600 disabled:opacity-60"
      >
        {isPending ? t('savingPassword') : t('resetPasswordSubmit')}
      </button>

      <Link href="/login" className="block text-center text-sm text-orange">
        {t('backToLogin')}
      </Link>
    </form>
  );
}
