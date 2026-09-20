'use client';

import {useActionState} from 'react';
import {useTranslations} from 'next-intl';
import type {Locale} from '@/i18n/routing';
import {chooseHubAction, type ChooseHubState} from '@/app/[locale]/choose-hub/actions';
import type {HubOut} from '@/lib/api';

const initialState: ChooseHubState = {error: null};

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

export function ChooseHubForm({
  locale,
  hubs,
  next,
}: {
  locale: Locale;
  hubs: HubOut[];
  next?: string;
}) {
  const t = useTranslations('Auth');
  const [state, formAction, isPending] = useActionState(
    chooseHubAction.bind(null, locale),
    initialState,
  );

  return (
    <form className="mt-8 space-y-4" action={formAction}>
      <input type="hidden" name="next" value={next ?? ''} />
      {state.error ? (
        <p role="alert" className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-sm text-red-200">
          {state.error}
        </p>
      ) : null}
      <div>
        <label htmlFor="hubId" className="block text-xs text-ink-soft">
          {t('nearestHub')}
        </label>
        <select id="hubId" name="hubId" required defaultValue="" className={inputClass}>
          <option value="" disabled>
            {t('chooseHub')}
          </option>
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
      <button
        type="submit"
        disabled={isPending || !hubs.length}
        className="w-full rounded-full bg-orange py-3 text-sm font-medium text-white transition-colors hover:bg-orange-600 disabled:opacity-60"
      >
        {isPending ? t('savingHub') : t('saveHub')}
      </button>
    </form>
  );
}
