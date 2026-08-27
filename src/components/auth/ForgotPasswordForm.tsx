'use client';

import {useActionState} from 'react';
import {useTranslations} from 'next-intl';
import {Link} from '@/i18n/navigation';
import {forgotPasswordAction} from '@/app/[locale]/forgot-password/actions';
import type {ForgotPasswordActionState} from '@/app/[locale]/forgot-password/actions';

// Defined here, not in actions.ts: a 'use server' file may only export
// async functions, so a plain initial-state object can't live there.
const initialForgotPasswordState: ForgotPasswordActionState = {
  status: 'idle',
  error: null,
};

export function ForgotPasswordForm() {
  const t = useTranslations('Auth');
  const [state, formAction, isPending] = useActionState(
    forgotPasswordAction,
    initialForgotPasswordState,
  );

  if (state.status === 'sent') {
    return (
      <div className="mt-8 space-y-4">
        <p className="rounded-lg border border-white/15 bg-navy-800 px-4 py-3 text-sm text-ink-muted">
          {t('resetLinkSentBody')}
        </p>
        <Link href="/login" className="block text-center text-sm text-orange">
          {t('backToLogin')}
        </Link>
      </div>
    );
  }

  return (
    <form className="mt-8 space-y-4" action={formAction}>
      {state.status === 'error' && state.error ? (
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

      <button
        type="submit"
        disabled={isPending}
        className="w-full rounded-full bg-orange py-3 text-sm font-medium text-white transition-colors hover:bg-orange-600 disabled:opacity-60"
      >
        {isPending ? t('sending') : t('sendResetLink')}
      </button>

      <Link href="/login" className="block text-center text-sm text-orange">
        {t('backToLogin')}
      </Link>
    </form>
  );
}
