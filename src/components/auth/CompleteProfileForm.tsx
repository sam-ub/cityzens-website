'use client';

import {useMemo, useState} from 'react';
import {useTranslations} from 'next-intl';
import {useRouter} from '@/i18n/navigation';
import type {Gender} from '@/lib/profile';
import {saveProfile} from '@/lib/profile';

type HubOption = {
  id: string;
  name: string;
  country: string;
};

const inputClass =
  'mt-1.5 w-full rounded-lg border border-navy-600 bg-navy-800 px-4 py-3 text-sm text-white';

const GENDERS: Gender[] = ['woman', 'man', 'nonBinary', 'preferNot'];

export function CompleteProfileForm({hubs}: {hubs: HubOption[]}) {
  const t = useTranslations('Auth');
  const router = useRouter();
  const [phone, setPhone] = useState('');
  const [gender, setGender] = useState<Gender | ''>('');
  const [country, setCountry] = useState('');
  const [hubId, setHubId] = useState('');

  const countries = useMemo(
    () =>
      [...new Set(hubs.map((hub) => hub.country))].sort((a, b) =>
        a.localeCompare(b),
      ),
    [hubs],
  );

  const hubsForCountry = useMemo(() => {
    if (!country || country === 'other') return hubs;
    return hubs.filter((hub) => hub.country === country);
  }, [country, hubs]);

  return (
    <form
      className="mt-8 space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!gender || !country || !hubId) return;
        saveProfile({phone, gender, country, hubId});
        router.push('/dashboard');
      }}
    >
      <div>
        <label htmlFor="phone" className="block text-xs text-ink-soft">
          {t('phone')}
        </label>
        <input
          id="phone"
          type="tel"
          required
          autoComplete="tel"
          placeholder={t('phonePlaceholder')}
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          className={`${inputClass} placeholder:text-ink-dim`}
        />
      </div>

      <div>
        <label htmlFor="gender" className="block text-xs text-ink-soft">
          {t('gender')}
        </label>
        <select
          id="gender"
          required
          value={gender}
          onChange={(event) => setGender(event.target.value as Gender | '')}
          className={inputClass}
        >
          <option value="" disabled>
            {t('selectGender')}
          </option>
          {GENDERS.map((value) => (
            <option key={value} value={value}>
              {t(`genders.${value}`)}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="country" className="block text-xs text-ink-soft">
          {t('country')}
        </label>
        <select
          id="country"
          required
          value={country}
          onChange={(event) => {
            setCountry(event.target.value);
            setHubId('');
          }}
          className={inputClass}
        >
          <option value="" disabled>
            {t('selectCountry')}
          </option>
          {countries.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
          <option value="other">{t('otherCountry')}</option>
        </select>
      </div>

      <div>
        <label htmlFor="hub" className="block text-xs text-ink-soft">
          {t('nearestHub')}
        </label>
        <select
          id="hub"
          required
          value={hubId}
          onChange={(event) => setHubId(event.target.value)}
          className={inputClass}
        >
          <option value="" disabled>
            {t('selectHub')}
          </option>
          {hubsForCountry.map((hub) => (
            <option key={hub.id} value={hub.id}>
              {hub.name}
            </option>
          ))}
          <option value="other">{t('otherHub')}</option>
        </select>
      </div>

      <button
        type="submit"
        className="w-full rounded-full bg-orange py-3 text-sm font-medium text-white transition-colors hover:bg-orange-600"
      >
        {t('saveProfile')}
      </button>
    </form>
  );
}
