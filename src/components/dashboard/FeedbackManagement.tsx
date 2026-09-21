'use client';

import {FormEvent, useCallback, useEffect, useState} from 'react';
import {Camera, MessageSquareText, Send} from 'lucide-react';
import {useLocale, useTranslations} from 'next-intl';

import type {SessionUser} from '@/data/types';
import {
  apiFetch,
  FEEDBACK,
  MEDIA,
  type FeedbackCreate,
  type FeedbackOut,
} from '@/lib/api';
import {isApiError} from '@/lib/api/errors';
import {Card, PageHeader, SectionHeading} from './DashboardUI';

function errorMessage(error: unknown, fallback: string): string {
  return isApiError(error) ? error.message : fallback;
}

export function FeedbackManagement({
  user,
  isAdmin,
}: {
  user: SessionUser;
  isAdmin: boolean;
}) {
  const t = useTranslations('Feedback');
  const locale = useLocale();
  const [feedback, setFeedback] = useState<FeedbackOut[]>([]);
  const [loading, setLoading] = useState(isAdmin);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadFeedback = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    try {
      setFeedback(await apiFetch<FeedbackOut[]>(FEEDBACK.list));
    } catch (loadError) {
      setError(errorMessage(loadError, t('loadError')));
    } finally {
      setLoading(false);
    }
  }, [isAdmin, t]);

  useEffect(() => {
    void loadFeedback();
  }, [loadFeedback]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const title = String(data.get('title') ?? '').trim();
    const description = String(data.get('description') ?? '').trim();
    const file = data.get('picture');

    setSubmitting(true);
    setError('');
    setSuccess('');
    try {
      let pictureUrl: string | null = null;
      if (file instanceof File && file.size > 0) {
        const upload = new FormData();
        upload.set('file', file);
        upload.set('title', title);
        const stored = await apiFetch<{file_url: string}>(MEDIA.feedbackImages, {
          method: 'POST',
          body: upload,
        });
        pictureUrl = stored.file_url;
      }

      await apiFetch<FeedbackOut>(FEEDBACK.list, {
        method: 'POST',
        body: {
          title,
          description,
          picture_url: pictureUrl,
        } satisfies FeedbackCreate,
      });
      form.reset();
      setSuccess(t('success'));
      if (isAdmin) await loadFeedback();
    } catch (submitError) {
      setError(errorMessage(submitError, t('submitError')));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        eyebrow={t('eyebrow')}
        title={t('title')}
        body={t('body')}
      />

      <div className={isAdmin ? 'grid gap-6 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]' : 'mx-auto max-w-2xl'}>
        <Card>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 text-orange">
              <MessageSquareText size={20} aria-hidden />
            </span>
            <div>
              <h2 className="font-semibold text-navy">{t('formTitle')}</h2>
              <p className="text-xs text-navy/50">{t('submittedAs', {name: user.name})}</p>
            </div>
          </div>

          {error ? <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
          {success ? <p role="status" className="mt-4 rounded-xl bg-green-50 p-3 text-sm text-green-800">{success}</p> : null}

          <form onSubmit={submit} className="mt-5 space-y-4">
            <label className="block text-sm font-medium text-navy">
              {t('titleLabel')}
              <input
                name="title"
                required
                maxLength={255}
                className="input mt-1 w-full"
                placeholder={t('titlePlaceholder')}
              />
            </label>
            <label className="block text-sm font-medium text-navy">
              {t('descriptionLabel')}
              <textarea
                name="description"
                required
                maxLength={10000}
                rows={7}
                className="input mt-1 w-full resize-y"
                placeholder={t('descriptionPlaceholder')}
              />
            </label>
            <label className="block text-sm font-medium text-navy">
              <span className="flex items-center gap-2">
                <Camera size={16} aria-hidden />
                {t('pictureLabel')}
              </span>
              <input
                name="picture"
                type="file"
                accept="image/jpeg,image/png,image/webp,image/avif"
                className="mt-2 block w-full text-sm text-navy/60"
              />
              <span className="mt-1 block text-xs font-normal text-navy/45">{t('pictureHint')}</span>
            </label>
            <button
              disabled={submitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-orange px-5 py-3 text-sm font-semibold text-white disabled:opacity-50"
            >
              <Send size={16} aria-hidden />
              {submitting ? t('submitting') : t('submit')}
            </button>
          </form>
        </Card>

        {isAdmin ? (
          <div className="space-y-4">
            <SectionHeading title={t('allFeedback')} />
            {loading ? <p role="status" className="text-sm text-navy/50">{t('loading')}</p> : null}
            {!loading && feedback.length === 0 ? (
              <Card><p className="text-sm text-navy/55">{t('empty')}</p></Card>
            ) : null}
            {feedback.map((item) => (
              <Card key={item.id}>
                <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
                  <div>
                    <h3 className="font-semibold text-navy">{item.title}</h3>
                    <p className="mt-1 text-xs text-navy/45">
                      {t('submittedBy', {name: item.user_name, email: item.user_email})}
                    </p>
                  </div>
                  <time className="shrink-0 text-xs text-navy/45" dateTime={item.created_at}>
                    {new Intl.DateTimeFormat(locale, {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    }).format(new Date(item.created_at))}
                  </time>
                </div>
                <p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-navy/70">{item.description}</p>
                {item.picture_url ? (
                  <a href={item.picture_url} target="_blank" rel="noreferrer">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.picture_url}
                      alt={t('pictureAlt', {title: item.title})}
                      className="mt-4 max-h-80 w-full rounded-xl object-cover"
                    />
                  </a>
                ) : null}
              </Card>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
