'use client';

import {useTranslations} from 'next-intl';

/**
 * Must match RUN_CONSENT_VERSION in the backend (app/modules/runs/schemas.py).
 * Bump both whenever the RunConsent.* wording changes: the backend refuses
 * joins with any other version and stores it on the booking.
 */
export const RUN_CONSENT_VERSION = '2026-10-23';

const SECTIONS = ['media', 'data', 'personal', 'safety', 'withdraw'] as const;

/** Request fields the join and invitation-accept endpoints require. */
export function runConsentBody() {
  return {consent_accepted: true as const, consent_version: RUN_CONSENT_VERSION};
}

/** Participant consent terms plus the mandatory "I agree" checkbox. */
export function RunConsent({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  const t = useTranslations('RunConsent');

  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-semibold text-navy">{t('title')}</legend>
      <div
        className="max-h-56 space-y-3 overflow-y-auto rounded-xl border border-navy/10 bg-navy/[0.02] p-3 text-xs leading-relaxed text-navy/70"
        tabIndex={0}
        aria-label={t('title')}
      >
        <p>{t('intro')}</p>
        {SECTIONS.map((section) => (
          <div key={section}>
            <p className="font-semibold text-navy">{t(`${section}Title`)}</p>
            <p>{t(section)}</p>
          </div>
        ))}
      </div>
      <label className="flex items-start gap-2.5 text-sm text-navy">
        <input
          type="checkbox"
          required
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
          onInvalid={(event) => event.currentTarget.setCustomValidity(t('required'))}
          onInput={(event) => event.currentTarget.setCustomValidity('')}
          className="mt-0.5 h-4 w-4 shrink-0 accent-orange"
        />
        <span>{t('agree')}</span>
      </label>
    </fieldset>
  );
}
