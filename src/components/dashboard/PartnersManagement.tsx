'use client';

import {useEffect, useState} from 'react';
import Image from 'next/image';
import {useTranslations} from 'next-intl';
import {apiFetch, isApiError, MEDIA, PARTNERS, type PartnerOut, type PartnerWrite, type ProjectImageUploadResponse} from '@/lib/api';
import {canOptimize} from '@/components/runs/RunCard';
import {Card, PageHeader, PrimaryButton} from './DashboardUI';

const LOGO_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
const LOGO_LIMIT = 5 * 1024 * 1024;

function Logo({src, alt}: {src: string; alt: string}) {
  if (canOptimize(src)) {
    return <Image src={src} alt={alt} width={120} height={48} className="h-12 w-auto max-w-[7.5rem] object-contain" />;
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} className="h-12 w-auto max-w-[7.5rem] object-contain" />
  );
}

export function PartnersManagement() {
  const t = useTranslations('Dashboard');
  const [partners, setPartners] = useState<PartnerOut[]>([]);
  const [name, setName] = useState('');
  const [website, setWebsite] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const abort = new AbortController();
    void apiFetch<PartnerOut[]>(PARTNERS.list, {signal: abort.signal})
      .then((rows) => setPartners(rows))
      .catch((loadError) => {
        if (abort.signal.aborted) return;
        console.error('[partners] failed to load', loadError);
        setError(t('partners.loadFailed'));
      })
      .finally(() => {
        if (!abort.signal.aborted) setLoading(false);
      });
    return () => abort.abort();
  }, [t]);

  function resetForm() {
    setName('');
    setWebsite('');
    setFile(null);
    setEditingId(null);
    setFormKey((current) => current + 1);
  }

  function beginEdit(partner: PartnerOut) {
    setEditingId(partner.id);
    setName(partner.name);
    setWebsite(partner.website_url ?? '');
    setFile(null);
    setError('');
  }

  async function uploadLogo(): Promise<string> {
    if (!file) throw new Error('logo required');
    const body = new FormData();
    body.append('file', file);
    const stored = await apiFetch<ProjectImageUploadResponse>(MEDIA.uploadPartnerLogo, {
      method: 'POST',
      body,
      timeoutMs: 90_000,
    });
    return stored.file_url;
  }

  async function savePartner(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    if (file && file.type && !LOGO_TYPES.includes(file.type) && !/\.(jpe?g|png|webp|avif)$/i.test(file.name)) {
      setError(t('partners.logoType'));
      return;
    }
    if (file && file.size > LOGO_LIMIT) {
      setError(t('partners.logoSize'));
      return;
    }
    if (editingId === null && !file) {
      setError(t('partners.logoRequired'));
      return;
    }

    setSaving(true);
    try {
      const logoUrl = file ? await uploadLogo() : null;
      if (editingId === null) {
        if (!logoUrl) {
          setError(t('partners.logoRequired'));
          return;
        }
        const created = await apiFetch<PartnerOut>(PARTNERS.list, {
          method: 'POST',
          body: {
            name: name.trim(),
            website_url: website.trim() || null,
            logo_url: logoUrl,
          } satisfies PartnerWrite,
        });
        setPartners((current) => [...current, created].sort((a, b) => a.name.localeCompare(b.name)));
      } else {
        const updated = await apiFetch<PartnerOut>(PARTNERS.byId(editingId), {
          method: 'PATCH',
          body: {
            name: name.trim(),
            website_url: website.trim() || null,
            ...(logoUrl ? {logo_url: logoUrl} : {}),
          },
        });
        setPartners((current) =>
          current
            .map((partner) => (partner.id === updated.id ? updated : partner))
            .sort((a, b) => a.name.localeCompare(b.name)),
        );
      }
      resetForm();
    } catch (saveError) {
      console.error('[partners] save failed', saveError);
      setError(isApiError(saveError) && saveError.status === 422 ? t('partners.logoType') : t('partners.saveFailed'));
    } finally {
      setSaving(false);
    }
  }

  async function removePartner(partner: PartnerOut) {
    if (!window.confirm(t('partners.confirmRemove', {name: partner.name}))) return;
    setError('');
    try {
      await apiFetch<void>(PARTNERS.byId(partner.id), {method: 'DELETE'});
      setPartners((current) => current.filter((item) => item.id !== partner.id));
      if (editingId === partner.id) resetForm();
    } catch (removeError) {
      console.error('[partners] remove failed', removeError);
      setError(t('partners.removeFailed'));
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-7">
      <PageHeader title={t('pages.partnersTitle')} body={t('pages.partnersBody')} />
      {error ? <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
      <Card>
        <form className="grid gap-4 md:grid-cols-2" onSubmit={savePartner}>
          <label className="block text-xs font-medium text-navy/65">
            {t('partners.name')}
            <input
              required
              maxLength={255}
              className="input mt-1.5"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <label className="block text-xs font-medium text-navy/65">
            {t('partners.website')}
            <input
              type="url"
              maxLength={2048}
              className="input mt-1.5"
              value={website}
              placeholder="https://"
              onChange={(event) => setWebsite(event.target.value)}
            />
          </label>
          <label className="block text-xs font-medium text-navy/65 md:col-span-2">
            {t('partners.logo')}
            <input
              key={formKey}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif,.jpg,.jpeg,.png,.webp,.avif"
              className="mt-1.5 block w-full text-sm text-navy/70"
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            />
            <span className="mt-1 block text-[11px] font-normal text-navy/45">{t('partners.logoHint')}</span>
          </label>
          <div className="flex items-center gap-3 md:col-span-2">
            <PrimaryButton type="submit" disabled={saving}>
              {saving ? t('partners.saving') : editingId === null ? t('partners.add') : t('partners.save')}
            </PrimaryButton>
            {editingId !== null ? (
              <button type="button" className="text-sm font-semibold text-navy/60" onClick={resetForm}>
                {t('partners.cancel')}
              </button>
            ) : null}
          </div>
        </form>
      </Card>

      {loading ? null : partners.length ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {partners.map((partner) => (
            <Card key={partner.id}>
              <div className="flex h-16 items-center">
                {partner.logo_url ? <Logo src={partner.logo_url} alt="" /> : null}
              </div>
              <h3 className="mt-3 font-semibold text-navy">{partner.name}</h3>
              {partner.website_url ? (
                <a href={partner.website_url} className="mt-1 block truncate text-xs text-cyan-700 hover:text-navy">
                  {partner.website_url}
                </a>
              ) : null}
              <div className="mt-4 flex gap-3 text-xs font-semibold">
                <button type="button" className="text-navy" onClick={() => beginEdit(partner)}>{t('partners.edit')}</button>
                <button type="button" className="text-red-700" onClick={() => void removePartner(partner)}>{t('partners.remove')}</button>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Card>
          <p className="font-semibold text-navy">{t('partners.empty')}</p>
          <p className="mt-1 text-sm text-navy/55">{t('partners.emptyBody')}</p>
        </Card>
      )}
    </div>
  );
}
