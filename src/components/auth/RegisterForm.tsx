'use client';

import {useActionState, useState} from 'react';
import {Eye, EyeOff} from 'lucide-react';
import {useTranslations} from 'next-intl';
import type {Locale} from '@/i18n/routing';
import {registerAction} from '@/app/[locale]/register/actions';
import type {RegisterActionState} from '@/app/[locale]/register/actions';
import type {HubOut} from '@/lib/api';

// Defined here, not in actions.ts: a 'use server' file may only export
// async functions, so a plain initial-state object can't live there.
const initialRegisterState: RegisterActionState = {error: null};

const inputClass =
  'mt-1.5 w-full rounded-lg border border-navy-600 bg-navy-800 px-4 py-3 text-sm text-white';

function hubId(hub: HubOut): number | null {
  return hub.id ?? hub._id ?? null;
}

function hubLabel(hub: HubOut): string {
  const name = hub.hub_name ?? hub.name;
  const city = hub.hub_city ?? hub.city;
  const place = [city, hub.country].filter(Boolean).join(', ');

  if (name && place) return `${name} — ${place}`;
  return name ?? place ?? `Hub ${hubId(hub) ?? ''}`;
}

export function RegisterForm({
  locale,
  hubs,
  next,
}: {
  locale: Locale;
  hubs: HubOut[];
  next?: string;
}) {
  const t = useTranslations('Auth');
  const [showPassword, setShowPassword] = useState(false);
  const [state, formAction, isPending] = useActionState(
    registerAction.bind(null, locale),
    initialRegisterState,
  );

  return (
    <form className="space-y-4" action={formAction}>
      <input type="hidden" name="next" value={next ?? ''} />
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
        <label htmlFor="hubId" className="block text-xs text-ink-soft">
          {t('nearestHub')}
        </label>
        <select
          id="hubId"
          name="hubId"
          defaultValue=""
          className={inputClass}
          required
        >
          <option value="" disabled>{t('chooseHub')}</option>
          {hubs.map((hub) => {
            const id = hubId(hub);
            return id === null ? null : (
              <option key={id} value={id}>
                {hubLabel(hub)}
              </option>
            );
          })}
        </select>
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
        <div className="relative">
          <input
            id="password"
            name="password"
            type={showPassword ? 'text' : 'password'}
            required
            minLength={8}
            autoComplete="new-password"
            className={`${inputClass} pr-12`}
          />
          <button
            type="button"
            onClick={() => setShowPassword((value) => !value)}
            className="absolute inset-y-0 right-0 top-1.5 flex w-12 items-center justify-center text-ink-muted hover:text-white"
            aria-label={showPassword ? t('hidePassword') : t('showPassword')}
            aria-pressed={showPassword}
          >
            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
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
