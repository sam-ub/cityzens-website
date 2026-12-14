'use client';

import {useEffect, useMemo, useState} from 'react';
import {useLocale, useTranslations} from 'next-intl';
import {
  apiFetch,
  HUBS,
  INSIGHT_BRIEFS,
  isApiError,
  type HubOut,
  type InsightBriefOut,
  type InsightBriefWrite,
  type PresignProjectImageResponse,
} from '@/lib/api';
import {postToS3} from '@/lib/media/direct-upload';
import {formatFileSize, insightBriefHref} from '@/lib/insight-briefs';
import {Card, PageHeader, PrimaryButton} from './DashboardUI';

// Mirrors MAX_INSIGHT_BRIEF_BYTES in the API.
const BRIEF_LIMIT = 30 * 1024 * 1024;

type HubOption = {id: number; label: string};

function hubOptions(rows: HubOut[]): HubOption[] {
  return rows
    .map((hub) => ({id: hub.id ?? hub._id ?? 0, label: hub.hub_city || hub.city || hub.hub_name || hub.name || ''}))
    // Leave out the "No Hub in my city" placeholder the sign-up form uses.
    .filter((hub) => hub.id > 0 && hub.label && hub.label !== 'None')
    .sort((a, b) => a.label.localeCompare(b.label));
}

/** "2nd Quarter Activation Insight Brief .docx.pdf" -> "2nd Quarter Activation Insight Brief" */
function titleFromFileName(name: string): string {
  return name
    .replace(/\.pdf$/i, '')
    .replace(/\.docx?$/i, '')
    .replace(/\s*\(\d+\)\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isPdf(file: File): boolean {
  return file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
}

export function InsightBriefsManagement() {
  const t = useTranslations('Dashboard');
  const locale = useLocale();
  const [hubs, setHubs] = useState<HubOption[]>([]);
  const [briefs, setBriefs] = useState<InsightBriefOut[]>([]);
  const [hubId, setHubId] = useState('');
  const [title, setTitle] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const abort = new AbortController();
    void Promise.all([
      apiFetch<HubOut[]>(HUBS.list, {signal: abort.signal}),
      apiFetch<InsightBriefOut[]>(INSIGHT_BRIEFS.list, {signal: abort.signal}),
    ])
      .then(([hubRows, briefRows]) => {
        setHubs(hubOptions(hubRows));
        setBriefs(briefRows);
      })
      .catch((loadError) => {
        if (abort.signal.aborted) return;
        console.error('[insight-briefs] failed to load', loadError);
        setError(t('insightBriefs.loadFailed'));
      })
      .finally(() => {
        if (!abort.signal.aborted) setLoading(false);
      });
    return () => abort.abort();
  }, [t]);

  // Briefs grouped by hub, in the order the hub page shows them (oldest first).
  const groups = useMemo(() => {
    const byHub = new Map<number, {label: string; briefs: InsightBriefOut[]}>();
    for (const brief of briefs) {
      const label = brief.hub_name ?? hubs.find((hub) => hub.id === brief.hub_id)?.label ?? `#${brief.hub_id}`;
      const group = byHub.get(brief.hub_id) ?? {label, briefs: []};
      group.briefs.push(brief);
      byHub.set(brief.hub_id, group);
    }
    for (const group of byHub.values()) {
      group.briefs.sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id - b.id);
    }
    return [...byHub.entries()].sort((a, b) => a[1].label.localeCompare(b[1].label));
  }, [briefs, hubs]);

  function chooseFile(next: File | null) {
    setFile(next);
    if (next && !title.trim()) setTitle(titleFromFileName(next.name));
  }

  async function uploadBrief(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    const hub = Number(hubId);
    if (!hub) {
      setError(t('insightBriefs.hubRequired'));
      return;
    }
    if (!file) {
      setError(t('insightBriefs.fileRequired'));
      return;
    }
    if (!isPdf(file)) {
      setError(t('insightBriefs.fileType'));
      return;
    }
    if (file.size > BRIEF_LIMIT) {
      setError(t('insightBriefs.fileSize'));
      return;
    }

    setSaving(true);
    try {
      const presigned = await apiFetch<PresignProjectImageResponse>(INSIGHT_BRIEFS.presign, {
        method: 'POST',
        body: {hub_id: hub, file_name: file.name, content_type: 'application/pdf', size_bytes: file.size},
      });
      // The PDF goes straight to S3; the API proxy caps request bodies at 4.5 MB.
      await postToS3(presigned, new Blob([file], {type: 'application/pdf'}));
      const created = await apiFetch<InsightBriefOut>(INSIGHT_BRIEFS.list, {
        method: 'POST',
        body: {
          hub_id: hub,
          title: title.trim() || titleFromFileName(file.name),
          object_key: presigned.object_key,
          file_name: file.name,
        } satisfies InsightBriefWrite,
      });
      setBriefs((current) => [...current, created]);
      setTitle('');
      setFile(null);
      setFormKey((current) => current + 1);
    } catch (saveError) {
      console.error('[insight-briefs] upload failed', saveError);
      setError(isApiError(saveError) && saveError.status === 422 ? t('insightBriefs.fileType') : t('insightBriefs.saveFailed'));
    } finally {
      setSaving(false);
    }
  }

  async function renameBrief(brief: InsightBriefOut) {
    const nextTitle = editTitle.trim();
    if (!nextTitle || nextTitle === brief.title) {
      setEditingId(null);
      return;
    }
    setError('');
    try {
      const updated = await apiFetch<InsightBriefOut>(INSIGHT_BRIEFS.byId(brief.id), {
        method: 'PATCH',
        body: {title: nextTitle},
      });
      setBriefs((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      setEditingId(null);
    } catch (renameError) {
      console.error('[insight-briefs] rename failed', renameError);
      setError(t('insightBriefs.saveFailed'));
    }
  }

  async function removeBrief(brief: InsightBriefOut) {
    if (!window.confirm(t('insightBriefs.confirmRemove', {title: brief.title}))) return;
    setError('');
    try {
      await apiFetch<void>(INSIGHT_BRIEFS.byId(brief.id), {method: 'DELETE'});
      setBriefs((current) => current.filter((item) => item.id !== brief.id));
    } catch (removeError) {
      console.error('[insight-briefs] remove failed', removeError);
      setError(t('insightBriefs.removeFailed'));
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-7">
      <PageHeader title={t('pages.insightBriefsTitle')} body={t('pages.insightBriefsBody')} />
      {error ? <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
      <Card>
        <form className="grid gap-4 md:grid-cols-2" onSubmit={uploadBrief}>
          <label className="block text-xs font-medium text-navy/65">
            {t('insightBriefs.hub')}
            <select required className="input mt-1.5" value={hubId} onChange={(event) => setHubId(event.target.value)}>
              <option value="">{t('insightBriefs.chooseHub')}</option>
              {hubs.map((hub) => (
                <option key={hub.id} value={hub.id}>{hub.label}</option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-medium text-navy/65">
            {t('insightBriefs.title')}
            <input
              required
              maxLength={255}
              className="input mt-1.5"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
            />
          </label>
          <label className="block text-xs font-medium text-navy/65 md:col-span-2">
            {t('insightBriefs.file')}
            <input
              key={formKey}
              required
              type="file"
              accept="application/pdf,.pdf"
              className="mt-1.5 block w-full text-sm text-navy/70"
              onChange={(event) => chooseFile(event.target.files?.[0] ?? null)}
            />
            <span className="mt-1 block text-[11px] font-normal text-navy/45">{t('insightBriefs.fileHint')}</span>
          </label>
          <div className="md:col-span-2">
            <PrimaryButton type="submit" disabled={saving}>
              {saving ? t('insightBriefs.uploading') : t('insightBriefs.upload')}
            </PrimaryButton>
          </div>
        </form>
      </Card>

      {loading ? null : groups.length ? (
        groups.map(([groupHubId, group]) => (
          <Card key={groupHubId}>
            <h3 className="text-lg font-bold text-navy">{group.label}</h3>
            <ul className="mt-3 divide-y divide-navy/10">
              {group.briefs.map((brief) => (
                <li key={brief.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  {editingId === brief.id ? (
                    <input
                      autoFocus
                      maxLength={255}
                      className="input max-w-md flex-1"
                      value={editTitle}
                      aria-label={t('insightBriefs.title')}
                      onChange={(event) => setEditTitle(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') void renameBrief(brief);
                        if (event.key === 'Escape') setEditingId(null);
                      }}
                    />
                  ) : (
                    <div className="min-w-0">
                      <p className="font-semibold text-navy">{brief.title}</p>
                      <p className="truncate text-xs text-navy/50">
                        {brief.file_name} · {formatFileSize(brief.file_size, locale)}
                      </p>
                    </div>
                  )}
                  <div className="flex gap-3 text-xs font-semibold">
                    {editingId === brief.id ? (
                      <>
                        <button type="button" className="text-navy" onClick={() => void renameBrief(brief)}>{t('insightBriefs.save')}</button>
                        <button type="button" className="text-navy/60" onClick={() => setEditingId(null)}>{t('insightBriefs.cancel')}</button>
                      </>
                    ) : (
                      <>
                        <a href={insightBriefHref(brief.id)} target="_blank" rel="noreferrer" className="text-cyan-700 hover:text-navy">
                          {t('insightBriefs.view')}
                        </a>
                        <button
                          type="button"
                          className="text-navy"
                          onClick={() => {
                            setEditingId(brief.id);
                            setEditTitle(brief.title);
                          }}
                        >
                          {t('insightBriefs.rename')}
                        </button>
                        <button type="button" className="text-red-700" onClick={() => void removeBrief(brief)}>{t('insightBriefs.remove')}</button>
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        ))
      ) : (
        <Card>
          <p className="font-semibold text-navy">{t('insightBriefs.empty')}</p>
          <p className="mt-1 text-sm text-navy/55">{t('insightBriefs.emptyBody')}</p>
        </Card>
      )}
    </div>
  );
}
