'use client';

import {useEffect, useId, useState} from 'react';
import {CheckCircle2, ImagePlus, Loader2, Trash2, TriangleAlert} from 'lucide-react';
import {
  apiFetch,
  isApiError,
  RUNS,
  type PresignProjectImageResponse,
  type RunOut,
  type RunStoryOut,
  type StoryPhotoOut,
  type StorySlot,
} from '@/lib/api';
import {isUploadImageType, MAX_UPLOAD_IMAGE_BYTES, postToS3, resizeImageForUpload} from '@/lib/media/direct-upload';
import {cn} from '@/lib/utils';
import {Card} from './DashboardUI';

/* The hub coordinator's upload for a run's story map: the compulsory start and
   end group photos, and optional captioned photos of the data collection. The
   data portal's "Story map" button opens once both group photos are in and the
   run has a GPS track. */

const CAPTION_MAX = 500;

/* `single` slots hold exactly one photo (the story map only ever shows one);
   once filled, the upload box gives way to the photo and its Remove button. */
const SLOTS: Array<{slot: StorySlot; title: string; required: boolean; single: boolean; help: string; captionRequired: boolean}> = [
  {
    slot: 'start_group',
    title: 'Start group photo',
    required: true,
    single: true,
    help: 'Everyone together before setting off. Pinned to the start of the route.',
    captionRequired: false,
  },
  {
    slot: 'process',
    title: 'Data collection photos',
    required: false,
    single: false,
    help: 'Briefing, fitting sensors, logging observations. Each one needs a caption.',
    captionRequired: true,
  },
  {
    slot: 'end_group',
    title: 'End group photo',
    required: true,
    single: true,
    help: 'Everyone together at the finish. Pinned to the end of the route.',
    captionRequired: false,
  },
];

function messageFrom(error: unknown) {
  return isApiError(error) ? error.message : 'Something went wrong. Please try again.';
}

function PhotoRow({
  runId,
  photo,
  captionRequired,
  onChange,
  onError,
}: {
  runId: number;
  photo: StoryPhotoOut;
  captionRequired: boolean;
  onChange: (story: RunStoryOut) => void;
  onError: (message: string) => void;
}) {
  const [caption, setCaption] = useState(photo.caption ?? '');
  const [busy, setBusy] = useState<'save' | 'delete' | null>(null);
  const captionId = useId();
  const dirty = caption.trim() !== (photo.caption ?? '');

  useEffect(() => setCaption(photo.caption ?? ''), [photo.caption]);

  async function save() {
    setBusy('save');
    try {
      onChange(await apiFetch<RunStoryOut>(RUNS.storyPhoto(runId, photo.id), {method: 'PATCH', body: {caption: caption.trim() || null}}));
    } catch (error) {
      onError(messageFrom(error));
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    if (!window.confirm('Remove this photo from the story?')) return;
    setBusy('delete');
    try {
      onChange(await apiFetch<RunStoryOut>(RUNS.storyPhoto(runId, photo.id), {method: 'DELETE'}));
    } catch (error) {
      onError(messageFrom(error));
      setBusy(null);
    }
  }

  return (
    <li className="flex gap-3 rounded-xl border border-navy/10 p-2.5">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={photo.image_url} alt="" className="h-20 w-24 shrink-0 rounded-lg object-cover" />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <label htmlFor={captionId} className="text-[11px] font-semibold text-navy/50">
          Caption{captionRequired ? '' : ' (optional)'}
        </label>
        <textarea
          id={captionId}
          value={caption}
          maxLength={CAPTION_MAX}
          rows={2}
          onChange={(event) => setCaption(event.target.value)}
          className="w-full resize-none rounded-lg border border-navy/12 px-2.5 py-1.5 text-sm text-navy outline-none focus:border-orange/50"
        />
        <div className="flex gap-2">
          {dirty ? (
            <button
              type="button"
              disabled={busy !== null || (captionRequired && !caption.trim())}
              onClick={() => void save()}
              className="rounded-full bg-navy px-3 py-1 text-xs font-semibold text-white disabled:opacity-40"
            >
              {busy === 'save' ? 'Saving…' : 'Save caption'}
            </button>
          ) : null}
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void remove()}
            className="inline-flex items-center gap-1 rounded-full border border-red-200 px-3 py-1 text-xs font-semibold text-red-700 disabled:opacity-40"
          >
            <Trash2 size={12} aria-hidden /> {busy === 'delete' ? 'Removing…' : 'Remove'}
          </button>
        </div>
      </div>
    </li>
  );
}

function AddPhoto({
  runId,
  slot,
  label,
  captionRequired,
  onAdded,
  onError,
}: {
  runId: number;
  slot: StorySlot;
  label: string;
  captionRequired: boolean;
  onAdded: (story: RunStoryOut) => void;
  onError: (message: string) => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [caption, setCaption] = useState('');
  const [busy, setBusy] = useState(false);
  const [inputKey, setInputKey] = useState(0);
  const fileId = useId();
  const captionId = useId();
  const canSubmit = file !== null && (!captionRequired || caption.trim().length > 0) && !busy;

  async function upload() {
    if (!file) return;
    setBusy(true);
    try {
      // Shrink the photo first: a 9 MB phone photo becomes a few hundred KB.
      const image = await resizeImageForUpload(file);
      if (!isUploadImageType(image.type) || image.size > MAX_UPLOAD_IMAGE_BYTES) {
        onError(`“${file.name}” can't be used. Choose a JPG, PNG, WebP or AVIF photo up to 10 MB.`);
        return;
      }
      const presigned = await apiFetch<PresignProjectImageResponse>(RUNS.storyPhotoPresign(runId), {
        method: 'POST',
        body: {content_type: image.type, size_bytes: image.size},
      });
      await postToS3(presigned, image);
      onAdded(
        await apiFetch<RunStoryOut>(RUNS.storyPhotos(runId), {
          method: 'POST',
          body: {slot, caption: caption.trim() || null, object_key: presigned.object_key},
        }),
      );
      setFile(null);
      setCaption('');
      setInputKey((key) => key + 1);
    } catch (error) {
      onError(messageFrom(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-dashed border-navy/20 p-3">
      <label htmlFor={fileId} className="text-xs font-semibold text-navy/60">
        {label}
      </label>
      <input
        key={inputKey}
        id={fileId}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif"
        disabled={busy}
        onChange={(event) => setFile(event.target.files?.[0] ?? null)}
        className="text-sm text-navy file:mr-3 file:rounded-full file:border-0 file:bg-navy/5 file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-navy"
      />
      <label htmlFor={captionId} className="text-xs font-semibold text-navy/60">
        Caption{captionRequired ? '' : ' (optional)'}
      </label>
      <textarea
        id={captionId}
        value={caption}
        maxLength={CAPTION_MAX}
        rows={2}
        disabled={busy}
        placeholder={captionRequired ? 'What does this photo show? e.g. “Fitting the AirBeams before the run.”' : ''}
        onChange={(event) => setCaption(event.target.value)}
        className="w-full resize-none rounded-lg border border-navy/12 px-2.5 py-1.5 text-sm text-navy outline-none focus:border-orange/50"
      />
      <button
        type="button"
        disabled={!canSubmit}
        onClick={() => void upload()}
        className="inline-flex items-center gap-1.5 self-start rounded-full bg-orange px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
      >
        {busy ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <ImagePlus size={15} aria-hidden />}
        {busy ? 'Uploading…' : 'Upload'}
      </button>
    </div>
  );
}

export function StoryPhotosDialog({run, onClose}: {run: RunOut; onClose: () => void}) {
  const [story, setStory] = useState<RunStoryOut | null>(null);
  const [error, setError] = useState('');
  const titleId = useId();

  useEffect(() => {
    const abort = new AbortController();
    apiFetch<RunStoryOut>(RUNS.story(run.id), {signal: abort.signal})
      .then(setStory)
      .catch((loadError) => {
        if (!abort.signal.aborted) setError(messageFrom(loadError));
      });
    return () => abort.abort();
  }, [run.id]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const update = (next: RunStoryOut) => {
    setError('');
    setStory(next);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy/45 p-4" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <Card className="max-h-[90vh] w-full max-w-2xl overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id={titleId} className="text-lg font-semibold text-navy">
              Story photos · {run.run_name || 'Untitled run'}
            </h2>
            <p className="mt-1 text-xs text-navy/50">These photos tell the lived-experience story of the run in the data portal&apos;s story map.</p>
          </div>
          <button type="button" className="rounded-full border border-navy/15 px-3 py-1.5 text-xs font-semibold text-navy" onClick={onClose}>
            Close
          </button>
        </div>

        {error ? (
          <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">
            {error}
          </p>
        ) : null}

        {!story && !error ? (
          <p role="status" className="mt-5 text-sm text-navy/50">
            Loading story photos…
          </p>
        ) : null}

        {story ? (
          <>
            <div
              role="status"
              className={cn(
                'mt-4 flex items-start gap-2 rounded-xl p-3 text-sm',
                story.ready ? 'bg-green-50 text-green-800' : 'bg-amber-50 text-amber-900',
              )}
            >
              {story.ready ? <CheckCircle2 size={17} className="mt-0.5 shrink-0" aria-hidden /> : <TriangleAlert size={17} className="mt-0.5 shrink-0" aria-hidden />}
              <span>
                {story.ready
                  ? 'The story map is live in the data portal.'
                  : [
                      story.missing_slots.length
                        ? `Still needed: ${story.missing_slots.map((slot) => (slot === 'start_group' ? 'start group photo' : 'end group photo')).join(' and ')}.`
                        : null,
                      story.has_gps_track ? null : 'This run has no GPS track yet, so the story map stays closed even with every photo in.',
                    ]
                      .filter(Boolean)
                      .join(' ')}
              </span>
            </div>

            <div className="mt-5 flex flex-col gap-6">
              {SLOTS.map((section) => {
                const photos = story.photos.filter((photo) => photo.slot === section.slot);
                return (
                  <section key={section.slot} className="flex flex-col gap-2.5">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-navy">{section.title}</h3>
                      <span
                        className={cn(
                          'rounded-full px-2 py-0.5 text-[11px] font-semibold',
                          section.required ? (photos.length ? 'bg-green-50 text-green-700' : 'bg-amber-50 text-amber-800') : 'bg-navy/5 text-navy/55',
                        )}
                      >
                        {section.required ? (photos.length ? 'Done' : 'Required') : 'Optional'}
                      </span>
                    </div>
                    <p className="text-xs text-navy/55">{section.help}</p>
                    {photos.length ? (
                      <ul className="flex flex-col gap-2">
                        {photos.map((photo) => (
                          <PhotoRow
                            key={photo.id}
                            runId={run.id}
                            photo={photo}
                            captionRequired={section.captionRequired}
                            onChange={update}
                            onError={setError}
                          />
                        ))}
                      </ul>
                    ) : null}
                    {section.single && photos.length ? (
                      <p className="text-xs text-navy/50">To use a different photo, remove this one first.</p>
                    ) : (
                      <AddPhoto
                        runId={run.id}
                        slot={section.slot}
                        label={section.single ? 'Choose a photo' : photos.length ? 'Add another photo' : 'Add a photo'}
                        captionRequired={section.captionRequired}
                        onAdded={update}
                        onError={setError}
                      />
                    )}
                  </section>
                );
              })}
            </div>
          </>
        ) : null}
      </Card>
    </div>
  );
}
