'use client';

import {useEffect, useState} from 'react';
import {useTranslations} from 'next-intl';
import {
  apiFetch,
  RUNS,
  isApiError,
  type JoinRunOut,
  type RunInvitationDetails,
} from '@/lib/api';
import {RunConsent, runConsentBody} from './RunConsent';

const SHIRT_SIZES = ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL'];

function isBangkokRun(invitation: RunInvitationDetails) {
  return invitation.run.city?.trim().toLowerCase() === 'bangkok';
}

export function InvitationAcceptance({token}: {token: string}) {
  const t = useTranslations('RunInvitations');
  const [invitation, setInvitation] = useState<RunInvitationDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [shirtSize, setShirtSize] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [consented, setConsented] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [whatsappGroupLink, setWhatsappGroupLink] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const abort = new AbortController();
    void apiFetch<RunInvitationDetails>(RUNS.invitation(token), {signal: abort.signal})
      .then(setInvitation)
      .catch((loadError) => {
        if (!abort.signal.aborted) {
          setError(isApiError(loadError) ? loadError.message : 'This invitation could not be loaded.');
        }
      })
      .finally(() => {
        if (!abort.signal.aborted) setLoading(false);
      });
    return () => abort.abort();
  }, [token]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!consented) return;
    setSubmitting(true);
    setError('');
    try {
      const result = await apiFetch<JoinRunOut>(RUNS.acceptInvitation(token), {
        method: 'POST',
        body: {
          shirt_size: invitation && isBangkokRun(invitation) ? null : shirtSize,
          whatsapp_number: whatsapp,
          ...runConsentBody(),
        },
      });
      setWhatsappGroupLink(result.whatsapp_group_chat_link);
    } catch (acceptError) {
      setError(isApiError(acceptError) ? acceptError.message : 'The invitation could not be accepted.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#f7f8fb] px-4 py-16">
      <div className="mx-auto max-w-lg rounded-2xl border border-navy/10 bg-white p-6 shadow-sm md:p-8">
        <p className="text-xs font-semibold uppercase tracking-eyebrow text-orange">{t('eyebrow')}</p>
        {loading ? <p role="status" className="mt-6 text-sm text-navy/55">{t('loading')}</p> : null}
        {error ? <p role="alert" className="mt-6 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
        {whatsappGroupLink ? (
          <>
            <h1 className="mt-4 text-2xl font-semibold text-navy">{t('accepted')}</h1>
            <p className="mt-2 text-sm text-navy/60">Your participant details have been saved.</p>
            <a
              href={whatsappGroupLink}
              target="_blank"
              rel="noreferrer"
              className="mt-6 inline-flex rounded-full bg-[#25D366] px-5 py-3 text-sm font-semibold text-white"
            >
              Join WhatsApp group
            </a>
          </>
        ) : invitation ? (
          <>
            <h1 className="mt-4 text-2xl font-semibold text-navy">{invitation.run.run_name || 'Join this run'}</h1>
            <p className="mt-2 text-sm text-navy/60">
              {invitation.run.date} {invitation.run.starting_time?.slice(0, 5)} · {invitation.run.starting_address}
            </p>
            <p className="mt-2 text-sm text-navy/60">{invitation.run.run_description}</p>
            <form className="mt-6 space-y-4" onSubmit={submit}>
              {!isBangkokRun(invitation) ? (
                <label className="block text-xs font-medium text-navy/65">
                  {t('shirtSize')}
                  <select className="input mt-1.5" required value={shirtSize} onChange={(event) => setShirtSize(event.target.value)}>
                    <option value="">Select size</option>
                    {SHIRT_SIZES.map((size) => <option key={size}>{size}</option>)}
                  </select>
                </label>
              ) : null}
              <label className="block text-xs font-medium text-navy/65">
                {t('whatsapp')}
                <input className="input mt-1.5" type="tel" required value={whatsapp} onChange={(event) => setWhatsapp(event.target.value)} placeholder="+234…" />
              </label>
              <RunConsent checked={consented} onChange={setConsented} />
              <button type="submit" disabled={submitting || !consented} className="w-full rounded-full bg-orange px-4 py-3 text-sm font-semibold text-white disabled:opacity-40">
                {submitting ? `${t('accept')}…` : t('accept')}
              </button>
            </form>
          </>
        ) : null}
      </div>
    </main>
  );
}
