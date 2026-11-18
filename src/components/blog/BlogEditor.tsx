'use client';

import {useEffect, useState} from 'react';
import {ArrowLeft, Check, Eye, ImagePlus, Upload, X} from 'lucide-react';
import {Link, useRouter} from '@/i18n/navigation';
import {cn} from '@/lib/utils';
import type {SessionUser} from '@/data/types';
import {hubs as LOCAL_HUBS} from '@/data/hubs';
import {apiFetch, HUBS, RUNS, type HubOut, type RunOut} from '@/lib/api';
import {BLOG_CATEGORIES, type BlogCategory, type BlogPost, type BlogRunLink} from '@/data/blog';
import {excerpt, hubLabel, timeAgo, wordCount} from '@/lib/blog';
import {errorMessage, isMine, savePost, submitPost, uploadBlogPhoto, useBlogPost, type PostDraft} from '@/lib/blog-store';
import {BlogCover, StatusChip} from './BlogParts';
import {BlogPostView} from './BlogPostView';
import {RichTextEditor} from './RichTextEditor';

const MIN_WORDS = 200;
/** Same limits as the backend (app/modules/blog/schemas.py). */
const TAGS_MAX = 10;
const TAG_MAX_LENGTH = 40;

/** Cityzens photos a writer can use without uploading one. */
const PHOTO_LIBRARY = [
  '/lived/group-walking.jpg',
  '/lived/street-walk.jpg',
  '/lived/talking-to-traders.jpg',
  '/lived/lagos-road-sprint.jpg',
  '/lived/lagos-water-break.jpg',
  '/lived/placards-corner.jpg',
  '/lived/run-leaders-sensors.jpg',
  '/lived/stay-air-aware.jpg',
  '/lived/nairobi-street-walk.jpg',
  '/lived/community-day-group.jpg',
  '/lived/kit-handout.jpg',
  '/lived/lagos-mural-bridge.jpg',
];

/** How many of the hub's runs the "Link a run" list offers, newest first. */
const RUN_OPTIONS_MAX = 40;

function runLink(run: RunOut): BlogRunLink {
  return {id: run.id, title: run.run_name ?? `Run ${run.id}`, date: run.date ?? '', cityzens: run.participant_count ?? 0, km: run.run_distance};
}

function PhotoPicker({onPick, onClose, title}: {onPick: (src: string) => void; onClose: () => void; title: string}) {
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-navy/50 p-0 sm:items-center sm:p-6" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} className="max-h-[90dvh] w-full max-w-3xl overflow-y-auto rounded-t-3xl bg-white p-5 sm:rounded-3xl sm:p-7" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-navy">{title}</h3>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-full p-2 text-navy/60 hover:bg-navy/5">
            <X size={18} aria-hidden />
          </button>
        </div>
        <label
          className={cn(
            'mt-4 flex items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-navy/20 p-5 text-sm font-semibold text-navy',
            uploading ? 'cursor-wait opacity-70' : 'cursor-pointer hover:border-cyan',
          )}
        >
          <Upload size={16} aria-hidden /> {uploading ? 'Uploading your photo…' : 'Upload from your device'}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/avif"
            className="sr-only"
            disabled={uploading}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (!file) return;
              setUploading(true);
              setError('');
              try {
                onPick(await uploadBlogPhoto(file));
              } catch (failure) {
                setError(errorMessage(failure, 'That photo couldn’t be uploaded. Try a JPG or PNG up to 10 MB.'));
              } finally {
                setUploading(false);
              }
            }}
          />
        </label>
        {error ? <p className="mt-2 text-sm text-[#A52A1C]">{error}</p> : null}
        <p className="mt-5 text-sm font-semibold text-navy">Or pick a photo from Cityzens runs</p>
        <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
          {PHOTO_LIBRARY.map((src) => (
            <button key={src} type="button" onClick={() => onPick(src)} className="relative aspect-[4/3] overflow-hidden rounded-xl bg-cyan-50 ring-cyan hover:ring-2">
              <BlogCover src={src} sizes="200px" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function BlogEditor({user, postId}: {user: SessionUser; postId: string | null}) {
  const router = useRouter();
  const loadedPost = useBlogPost(postId);
  const [saved, setSaved] = useState<BlogPost | null>(null);
  // The latest version from the server: what was loaded, or what the last save returned.
  const existing: BlogPost | null = saved ?? loadedPost.data;
  const [loaded, setLoaded] = useState(!postId);

  const [id, setId] = useState<string | null>(postId);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [cover, setCover] = useState('');
  const [category, setCategory] = useState<BlogCategory>('Lived experience');
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [tagNote, setTagNote] = useState('');
  const [run, setRun] = useState<BlogRunLink | null>(null);
  const [consent, setConsent] = useState(false);
  const [noPersonal, setNoPersonal] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [picker, setPicker] = useState<'cover' | 'inline' | null>(null);
  // Set while the photo picker is open for a photo in the text: puts the chosen photo at the cursor.
  const [insertPhoto, setInsertPhoto] = useState<((src: string) => void) | null>(null);
  const [preview, setPreview] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState<'save' | 'submit' | null>(null);
  const [runOptions, setRunOptions] = useState<BlogRunLink[]>([]);
  // The signed-in user's hub as the blog names hubs (the city). Session hub ids are the backend's numbers.
  const [hubId, setHubId] = useState<string | null>(null);
  useEffect(() => {
    if (!user.hubId) return;
    const abort = new AbortController();
    apiFetch<HubOut[]>(HUBS.list, {signal: abort.signal})
      .then((list) => {
        const hub = list.find((h) => String(h.id ?? h._id) === user.hubId);
        const city = hub?.hub_city ?? hub?.city ?? null;
        const name = (hub?.name ?? hub?.hub_name ?? '').toLowerCase();
        const local = LOCAL_HUBS.find((h) => (city && h.city.toLowerCase() === city.toLowerCase()) || h.name.toLowerCase() === name);
        setHubId(local?.id ?? city ?? hub?.name ?? hub?.hub_name ?? null);
      })
      .catch(() => undefined);
    return () => abort.abort();
  }, [user.hubId]);

  // The runs a writer can link: their hub's runs (every hub's for staff without one), newest first.
  useEffect(() => {
    let cancelled = false;
    const query = new URLSearchParams({upcoming: 'false'});
    if (user.hubId) query.set('hub_id', user.hubId);
    apiFetch<RunOut[]>(`${RUNS.list}?${query}`)
      .then((runs) => {
        if (cancelled) return;
        const sorted = [...runs].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '')).slice(0, RUN_OPTIONS_MAX);
        setRunOptions(sorted.map(runLink));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [user.hubId]);

  // Fill the form once the post has loaded from the server.
  useEffect(() => {
    if (loaded || !existing) return;
    setTitle(existing.title);
    setBody(existing.body);
    setCover(existing.cover);
    setCategory(existing.category);
    setTags(existing.tags);
    setRun(existing.run);
    setSavedAt(existing.updatedAt);
    setLoaded(true);
  }, [existing, loaded]);

  if (postId && !existing && loadedPost.loading) {
    return <div className="mx-auto h-96 max-w-6xl animate-pulse rounded-2xl bg-navy/5" aria-busy="true" aria-label="Loading your post" />;
  }
  if (postId && !existing) {
    const missing = loadedPost.errorStatus === 404 || !loadedPost.error;
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-navy/10 bg-white p-8 text-center">
        <p className="font-semibold text-navy">{missing ? 'This post isn’t in your drafts.' : loadedPost.error}</p>
        <div className="mt-3 flex justify-center gap-4 text-sm font-semibold">
          {!missing ? (
            <button type="button" onClick={loadedPost.reload} className="text-cyan-700 underline">
              Try again
            </button>
          ) : null}
          <Link href="/dashboard/blog?tab=mine" className="text-cyan-700 underline">
            Back to my posts
          </Link>
        </div>
      </div>
    );
  }
  if (existing && !isMine(existing, user.id)) {
    return <p className="mx-auto max-w-xl rounded-2xl border border-navy/10 bg-white p-8 text-center text-navy">You can only edit your own posts.</p>;
  }
  if (existing && (existing.status === 'review' || existing.status === 'published')) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-navy/10 bg-white p-8 text-center">
        <StatusChip status={existing.status} />
        <p className="mt-3 font-semibold text-navy">
          {existing.status === 'review' ? 'This post is with a supervisor. Withdraw it from My posts to edit it again.' : 'Published posts can’t be edited yet.'}
        </p>
        <Link href="/dashboard/blog?tab=mine" className="mt-3 inline-block text-sm font-semibold text-cyan-700 underline">
          Back to my posts
        </Link>
      </div>
    );
  }

  // Words a reader reads: formatting marks and photos don't count.
  const words = wordCount(excerpt(body, Number.MAX_SAFE_INTEGER));
  const draft: PostDraft = {title: title.trim(), body, cover, category, tags, run};
  const checks = [
    {ok: Boolean(title.trim()), label: 'A title'},
    {ok: Boolean(cover), label: 'A cover photo'},
    {ok: words >= MIN_WORDS, label: `At least ${MIN_WORDS} words (${words} so far)`},
  ];
  const ready = checks.every((c) => c.ok) && consent && noPersonal;

  /** Saves to the server and returns the post's id, or null if it couldn't be saved (the message says why). */
  const persist = async (): Promise<string | null> => {
    try {
      const post = await savePost(id, draft);
      setSaved(post);
      setSavedAt(post.updatedAt || new Date().toISOString());
      setMessage('');
      if (!id) {
        setId(post.id);
        window.history.replaceState(null, '', window.location.pathname.replace(/\/new$/, `/${post.id}/edit`));
      }
      return post.id;
    } catch (failure) {
      setMessage(errorMessage(failure, 'Your draft couldn’t be saved. Please try again.'));
      return null;
    }
  };

  const save = async () => {
    setBusy('save');
    await persist();
    setBusy(null);
  };

  const submit = async () => {
    if (!ready) {
      setMessage('Finish the checklist before you submit.');
      return;
    }
    setBusy('submit');
    const savedId = await persist();
    if (!savedId) {
      setBusy(null);
      return;
    }
    try {
      await submitPost(savedId, {photoConsent: consent, noPersonalDetails: noPersonal});
      router.push('/dashboard/blog?tab=mine');
    } catch (failure) {
      setMessage(errorMessage(failure, 'Your post couldn’t be sent for review. Please try again.'));
      setBusy(null);
    }
  };

  if (preview) {
    return (
      <div className="-m-4 bg-white md:-m-8">
        <div className="flex items-center justify-between gap-3 border-b border-navy/10 bg-white px-4 py-3 md:px-8">
          <p className="text-sm font-semibold text-navy">Preview: how the post will look once it’s published</p>
          <button type="button" onClick={() => setPreview(false)} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-navy px-4 text-sm font-semibold text-white">
            <ArrowLeft size={15} aria-hidden /> Back to editing
          </button>
        </div>
        <BlogPostView
          preview
          post={{
            ...(existing ?? ({} as BlogPost)),
            ...draft,
            summary: excerpt(body),
            hubId: existing?.hubId ?? hubId,
            readMinutes: undefined,
            id: id ?? 'preview',
            slug: 'preview',
            authorId: user.id,
            status: existing?.status ?? 'draft',
            createdAt: '',
            updatedAt: new Date().toISOString(),
            submittedAt: null,
            reviewedAt: null,
            publishedAt: null,
            reviewNote: null,
            reviewerName: null,
          }}
          author={{name: user.name, initials: user.initials, role: 'Cityzen', color: '#25A9E0', bio: ''}}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <Link href="/dashboard/blog?tab=mine" className="inline-flex items-center gap-1 text-sm font-semibold text-navy/60 hover:text-navy">
            <ArrowLeft size={14} aria-hidden /> My posts
          </Link>
          <h2 className="mt-1 text-xl font-semibold tracking-tight text-navy sm:text-2xl">{existing ? 'Edit your post' : 'Write a post'}</h2>
          <p className="mt-1 text-sm text-navy/55">{busy === 'save' ? 'Saving…' : savedAt ? `Draft saved ${timeAgo(savedAt)}` : 'Not saved yet'}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setPreview(true)} className="inline-flex h-11 items-center gap-1.5 rounded-full border-[1.5px] border-navy/15 bg-white px-5 text-sm font-semibold text-navy hover:border-navy/40">
            <Eye size={15} aria-hidden /> Preview
          </button>
          <button
            type="button"
            onClick={save}
            disabled={busy !== null}
            className="inline-flex h-11 items-center rounded-full border-[1.5px] border-navy/15 bg-white px-5 text-sm font-semibold text-navy hover:border-navy/40 disabled:opacity-60"
          >
            {busy === 'save' ? 'Saving…' : 'Save draft'}
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={busy !== null}
            aria-disabled={!ready || busy !== null}
            className={cn('inline-flex h-11 items-center rounded-full px-5 text-sm font-semibold text-white disabled:opacity-60', ready ? 'bg-orange hover:bg-orange-600' : 'bg-orange/50')}
          >
            {busy === 'submit' ? 'Sending…' : 'Submit for review'}
          </button>
        </div>
      </div>

      {existing?.reviewNote && (existing.status === 'changes' || existing.status === 'declined') ? (
        <div className="flex flex-col gap-1 rounded-2xl bg-orange-50 px-5 py-4 text-[#5b2d07] sm:flex-row sm:gap-3">
          <b className="shrink-0">Note from {existing.reviewerName ?? 'the supervisor'}</b>
          <p>{existing.reviewNote}</p>
        </div>
      ) : null}
      {message ? (
        <p role="alert" className="rounded-xl bg-[#FDE8E5] px-4 py-2.5 text-sm text-[#A52A1C]">
          {message}
        </p>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex flex-col gap-5 rounded-2xl border border-navy/10 bg-white p-4 md:p-6">
          <button
            type="button"
            onClick={() => setPicker('cover')}
            className={cn('group relative flex aspect-[16/6] items-center justify-center overflow-hidden rounded-2xl', cover ? 'bg-cyan-50' : 'border-2 border-dashed border-navy/20 bg-[#FAFBFD] hover:border-cyan')}
          >
            {cover ? (
              <>
                <BlogCover src={cover} sizes="(min-width: 1024px) 60vw, 100vw" />
                <span className="absolute bottom-3 right-3 rounded-full bg-white px-4 py-2 text-[13px] font-semibold text-navy shadow">Change cover photo</span>
              </>
            ) : (
              <span className="flex flex-col items-center gap-2 text-sm font-semibold text-navy/60">
                <ImagePlus size={22} aria-hidden /> Add a cover photo
              </span>
            )}
          </button>

          <label className="sr-only" htmlFor="post-title">
            Title
          </label>
          <input
            id="post-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Your title"
            maxLength={120}
            className="border-b-[1.5px] border-navy/10 pb-3 text-2xl font-bold text-navy placeholder:text-navy/30 focus:border-cyan focus:outline-none md:text-[32px]"
          />

          {/* Mounted once the post's text has loaded: the editor reads its starting text only once. */}
          {loaded ? (
            <RichTextEditor
              initialBody={body}
              onChange={setBody}
              onPhotoButton={(insert) => {
                setInsertPhoto(() => insert);
                setPicker('inline');
              }}
              footer={
                <>
                  <span>
                    {words} words · about {Math.max(1, Math.round(words / 200))} min read
                  </span>
                  <span>Paste or drag photos straight into your story</span>
                </>
              }
            />
          ) : (
            <div className="h-[520px] animate-pulse rounded-2xl border-[1.5px] border-navy/15 bg-[#FAFBFD]" aria-busy="true" />
          )}
        </div>

        <aside className="flex flex-col gap-4">
          <div className="flex flex-col gap-4 rounded-2xl border border-navy/10 bg-white p-5">
            <div>
              <label htmlFor="post-category" className="text-sm font-semibold text-navy">
                Category
              </label>
              <select id="post-category" value={category} onChange={(e) => setCategory(e.target.value as BlogCategory)} className="mt-1.5 h-11 w-full rounded-xl border-[1.5px] border-navy/15 bg-white px-3 text-sm text-navy">
                {BLOG_CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <p className="text-sm font-semibold text-navy">Hub</p>
              <p className="mt-1.5 flex h-11 items-center justify-between rounded-xl border-[1.5px] border-navy/10 bg-[#FAFBFD] px-3 text-sm text-navy">
                {(existing?.hubId ?? hubId) ? hubLabel(existing?.hubId ?? hubId) : 'Your hub'} <span className="text-xs text-navy/45">from your profile</span>
              </p>
            </div>
            <div>
              <label htmlFor="post-run" className="text-sm font-semibold text-navy">
                Link a run <span className="font-normal text-navy/50">(optional)</span>
              </label>
              <select
                id="post-run"
                value={run?.id ?? ''}
                onChange={(e) => setRun(runOptions.find((r) => String(r.id) === e.target.value) ?? (run && String(run.id) === e.target.value ? run : null))}
                className="mt-1.5 h-11 w-full rounded-xl border-[1.5px] border-navy/15 bg-white px-3 text-sm text-navy"
              >
                <option value="">No run</option>
                {/* The linked run stays selectable even if it's no longer in the hub's list. */}
                {run && !runOptions.some((r) => r.id === run.id) ? <option value={run.id}>{run.title}</option> : null}
                {runOptions.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title}
                    {r.date ? ` · ${r.date}` : ''}
                  </option>
                ))}
              </select>
              <p className="mt-1.5 text-xs leading-relaxed text-navy/50">Adds a “From the run” card with the story map and data under your post.</p>
            </div>
            <div>
              <label htmlFor="post-tags" className="flex items-baseline justify-between text-sm font-semibold text-navy">
                Tags
                <span className={cn('text-xs font-normal', tags.length >= TAGS_MAX ? 'text-orange-800' : 'text-navy/50')}>
                  {tags.length}/{TAGS_MAX}
                </span>
              </label>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {tags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => {
                      setTags(tags.filter((t) => t !== tag));
                      setTagNote('');
                    }}
                    className="inline-flex items-center gap-1 rounded-full bg-[#EEF2F7] px-3 py-1 text-xs font-semibold text-navy"
                    aria-label={`Remove ${tag}`}
                  >
                    {tag} <X size={12} aria-hidden />
                  </button>
                ))}
              </div>
              <input
                id="post-tags"
                value={tagInput}
                maxLength={TAG_MAX_LENGTH}
                disabled={tags.length >= TAGS_MAX}
                aria-describedby="post-tags-note"
                onChange={(e) => {
                  setTagInput(e.target.value);
                  setTagNote('');
                }}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter' && e.key !== ',') return;
                  e.preventDefault();
                  const tag = tagInput.trim().replace(/,$/, '').replace(/\s+/g, ' ');
                  if (!tag) return;
                  if (tags.some((t) => t.toLowerCase() === tag.toLowerCase())) {
                    setTagNote(`“${tag}” is already a tag.`);
                  } else {
                    setTags([...tags, tag]);
                    setTagNote('');
                  }
                  setTagInput('');
                }}
                placeholder={tags.length >= TAGS_MAX ? `That’s the maximum of ${TAGS_MAX}. Remove one to add another.` : 'Type a tag and press Enter'}
                className="mt-2 h-10 w-full rounded-xl border-[1.5px] border-navy/15 px-3 text-sm text-navy placeholder:text-navy/40 disabled:cursor-not-allowed disabled:bg-[#FAFBFD]"
              />
              <p id="post-tags-note" role="status" className="mt-1 min-h-4 text-xs text-orange-800">
                {tagNote}
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-navy/10 bg-white p-5">
            <p className="font-bold text-navy">Before you submit</p>
            <ul className="mt-3 flex flex-col gap-2.5 text-[13.5px]">
              {checks.map((c) => (
                <li key={c.label} className="flex items-start gap-2.5">
                  <span className={cn('mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-[1.5px]', c.ok ? 'border-[#2E8B57] bg-[#2E8B57] text-white' : 'border-navy/25')}>
                    {c.ok ? <Check size={12} aria-hidden /> : null}
                  </span>
                  <span className={c.ok ? 'text-navy' : 'text-navy/60'}>{c.label}</span>
                </li>
              ))}
              <li>
                <label className="flex cursor-pointer items-start gap-2.5">
                  <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 h-5 w-5 accent-[#2E8B57]" />
                  <span className="text-navy">Everyone recognisable in my photos agreed to be shown</span>
                </label>
              </li>
              <li>
                <label className="flex cursor-pointer items-start gap-2.5">
                  <input type="checkbox" checked={noPersonal} onChange={(e) => setNoPersonal(e.target.checked)} className="mt-0.5 h-5 w-5 accent-[#2E8B57]" />
                  <span className="text-navy">No home addresses, phone numbers or other personal details</span>
                </label>
              </li>
            </ul>
            <p className="mt-4 text-xs leading-relaxed text-navy/50">A supervisor or admin reads every post before it goes public. You’ll be told either way.</p>
          </div>
        </aside>
      </div>

      {picker ? (
        <PhotoPicker
          title={picker === 'cover' ? 'Choose a cover photo' : 'Add a photo to your post'}
          onClose={() => {
            setPicker(null);
            setInsertPhoto(null);
          }}
          onPick={(src) => {
            if (picker === 'cover') setCover(src);
            else insertPhoto?.(src);
            setPicker(null);
            setInsertPhoto(null);
          }}
        />
      ) : null}
    </div>
  );
}
