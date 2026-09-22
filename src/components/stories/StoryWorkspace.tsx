'use client';

import {useCallback, useEffect, useRef, useState} from 'react';
import {ArrowDown, ArrowUp, Images, Send, Trash2} from 'lucide-react';
import {Link} from '@/i18n/navigation';
import {apiFetch, MEDIA, STORIES, type Story, type StoryImageUpload} from '@/lib/api';

type LocalPhoto = {id: string; file: File; preview: string; alt: string; caption: string};
const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}

export function StoryWorkspace() {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [location, setLocation] = useState('');
  const [photos, setPhotos] = useState<LocalPhoto[]>([]);
  const [consent, setConsent] = useState(false);
  const [mine, setMine] = useState<Story[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [publishedSlug, setPublishedSlug] = useState<string | null>(null);
  const [loadError, setLoadError] = useState('');
  const previews = useRef<string[]>([]);

  const refresh = useCallback(async () => {
    try {
      const myStories = await apiFetch<Story[]>(STORIES.mine);
      setMine(myStories);
      setLoadError('');
    } catch (error) {
      setLoadError(errorMessage(error));
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);
  useEffect(() => () => previews.current.forEach(URL.revokeObjectURL), []);

  function addPhotos(files: FileList | null) {
    if (!files?.length) return;
    const chosen = Array.from(files);
    if (photos.length + chosen.length > 8) {
      setMessage('Choose up to eight photos per story.');
      return;
    }
    if (chosen.some((file) => !ACCEPTED.includes(file.type) || file.size > 10 * 1024 * 1024)) {
      setMessage('Use JPG, PNG, WebP or AVIF photos, up to 10 MB each.');
      return;
    }
    const next = chosen.map((file) => {
      const preview = URL.createObjectURL(file);
      previews.current.push(preview);
      return {id: crypto.randomUUID(), file, preview, alt: '', caption: ''};
    });
    setPhotos((current) => [...current, ...next]);
    setMessage('');
  }

  function updatePhoto(id: string, change: Partial<Pick<LocalPhoto, 'alt' | 'caption'>>) {
    setPhotos((current) => current.map((photo) => photo.id === id ? {...photo, ...change} : photo));
  }

  function removePhoto(id: string) {
    const photo = photos.find((item) => item.id === id);
    if (photo) {
      URL.revokeObjectURL(photo.preview);
      previews.current = previews.current.filter((preview) => preview !== photo.preview);
    }
    setPhotos((current) => current.filter((item) => item.id !== id));
  }

  function movePhoto(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= photos.length) return;
    setPhotos((current) => {
      const copy = [...current];
      [copy[index], copy[target]] = [copy[target], copy[index]];
      return copy;
    });
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!consent || photos.length === 0) {
      setMessage('Add at least one photo and confirm you have permission to share it.');
      return;
    }
    setBusy(true);
    setPublishedSlug(null);
    setMessage('Uploading photos…');
    try {
      const uploaded = [];
      for (const photo of photos) {
        const form = new FormData();
        form.append('file', photo.file);
        const image = await apiFetch<StoryImageUpload>(MEDIA.storyImages, {method: 'POST', body: form, timeoutMs: 120000});
        uploaded.push({object_key: image.object_key, alt_text: photo.alt.trim(), caption: photo.caption.trim() || null});
      }
      setMessage('Submitting your story…');
      const published = await apiFetch<Story>(STORIES.list, {
        method: 'POST',
        body: {title: title.trim(), body: body.trim(), location: location.trim() || null, photo_consent_confirmed: true, photos: uploaded},
      });
      previews.current.forEach(URL.revokeObjectURL);
      previews.current = [];
      setTitle(''); setBody(''); setLocation(''); setPhotos([]); setConsent(false);
      setMessage('Your story is published and visible to everyone.');
      setPublishedSlug(published.slug);
      await refresh();
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-10 text-navy">
      <div className="rounded-[2rem] bg-navy px-7 py-9 text-white md:px-10">
        <p className="text-xs font-semibold uppercase tracking-[.2em] text-orange">Community stories</p>
        <h1 className="display mt-3 text-4xl md:text-5xl">Share a lived experience</h1>
        <p className="mt-3 max-w-2xl leading-relaxed text-white/70">A few photos and a short reflection can show what it feels like to move through your city. Your story goes live as soon as you publish it.</p>
        <Link href="/blog" className="mt-5 inline-block text-sm font-semibold text-orange underline underline-offset-4">Explore public stories</Link>
      </div>

      <form onSubmit={submit} className="space-y-6 rounded-[2rem] border border-navy/10 bg-white p-6 shadow-sm md:p-9">
        <div>
          <h2 className="text-2xl font-semibold">Your story</h2>
          <p className="mt-1 text-sm text-navy/60">Keep it short and personal. Your photos do most of the storytelling.</p>
        </div>
        <label className="block text-sm font-semibold">Title
          <input required minLength={5} maxLength={120} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="A morning walk through Ogudu" className="mt-2 w-full rounded-xl border border-navy/20 px-4 py-3 font-normal outline-none focus:border-orange" />
        </label>
        <label className="block text-sm font-semibold">Your reflection <span className="font-normal text-navy/50">({body.length}/1200)</span>
          <textarea required minLength={20} maxLength={1200} rows={5} value={body} onChange={(event) => setBody(event.target.value)} placeholder="What did you see, feel or learn?" className="mt-2 w-full rounded-xl border border-navy/20 px-4 py-3 font-normal outline-none focus:border-orange" />
        </label>
        <label className="block text-sm font-semibold">Location <span className="font-normal text-navy/50">(optional)</span>
          <input maxLength={120} value={location} onChange={(event) => setLocation(event.target.value)} placeholder="City or neighbourhood" className="mt-2 w-full rounded-xl border border-navy/20 px-4 py-3 font-normal outline-none focus:border-orange" />
        </label>
        <div>
          <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-orange/45 bg-orange/5 px-5 py-8 text-center hover:bg-orange/10">
            <Images className="text-orange-800" size={28} />
            <span className="font-semibold">Choose photos</span>
            <span className="text-sm text-navy/55">1–8 images · JPG, PNG, WebP or AVIF · 10 MB each</span>
            <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple onChange={(event) => {addPhotos(event.target.files); event.target.value = '';}} className="sr-only" />
          </label>
        </div>
        {photos.length > 0 && <div className="grid gap-5 sm:grid-cols-2">{photos.map((photo, index) => (
          <div key={photo.id} className="overflow-hidden rounded-2xl border border-navy/10">
            {/* Blob URLs are local previews, and are revoked when removed or submitted. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo.preview} alt="Selected upload preview" className="aspect-[4/3] w-full object-cover" />
            <div className="space-y-3 p-4">
              <div className="flex items-center justify-between gap-2"><span className="truncate text-xs text-navy/60">{index + 1}. {photo.file.name}</span><div className="flex gap-1">
                <button type="button" onClick={() => movePhoto(index, -1)} disabled={index === 0} aria-label="Move photo earlier" className="rounded-lg p-2 hover:bg-navy/5 disabled:opacity-30"><ArrowUp size={16}/></button>
                <button type="button" onClick={() => movePhoto(index, 1)} disabled={index === photos.length - 1} aria-label="Move photo later" className="rounded-lg p-2 hover:bg-navy/5 disabled:opacity-30"><ArrowDown size={16}/></button>
                <button type="button" onClick={() => removePhoto(photo.id)} aria-label="Remove photo" className="rounded-lg p-2 text-red-700 hover:bg-red-50"><Trash2 size={16}/></button>
              </div></div>
              <label className="block text-xs font-semibold">Describe this photo for accessibility
                <input required minLength={3} maxLength={240} value={photo.alt} onChange={(event) => updatePhoto(photo.id, {alt: event.target.value})} className="mt-1 w-full rounded-lg border border-navy/20 px-3 py-2 font-normal" />
              </label>
              <label className="block text-xs font-semibold">Caption (optional)
                <input maxLength={240} value={photo.caption} onChange={(event) => updatePhoto(photo.id, {caption: event.target.value})} className="mt-1 w-full rounded-lg border border-navy/20 px-3 py-2 font-normal" />
              </label>
            </div>
          </div>
        ))}</div>}
        <label className="flex items-start gap-3 text-sm leading-relaxed text-navy/75"><input required type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} className="mt-1 accent-orange" />I have permission to share these photos, including from any people shown in them, and understand that this story and my name will be visible to everyone immediately.</label>
        {message && <p role="status" aria-live="polite" className="rounded-xl bg-orange/10 px-4 py-3 text-sm text-navy">{message}{publishedSlug && <Link href={`/blog/${publishedSlug}`} className="ml-2 font-semibold underline underline-offset-2">View your story</Link>}</p>}
        <button disabled={busy} type="submit" className="inline-flex items-center gap-2 rounded-full bg-orange px-6 py-3 font-semibold text-navy transition hover:brightness-95 disabled:opacity-50"><Send size={17}/>{busy ? 'Working…' : 'Publish story'}</button>
      </form>

      <section aria-labelledby="my-stories-heading"><h2 id="my-stories-heading" className="mb-4 text-2xl font-semibold">My stories</h2>
        {loadError && <p className="mb-4 text-sm text-red-700">Could not load stories: {loadError} <button onClick={() => void refresh()} className="underline">Retry</button></p>}
        {mine.length === 0 && !loadError ? <p className="rounded-2xl bg-white p-6 text-navy/60">No stories submitted yet.</p> : <div className="grid gap-4 sm:grid-cols-2">{mine.map((story) => <StoryRow key={story.id} story={story}/>)}</div>}
      </section>
    </div>
  );
}

function StoryRow({story}: {story: Story}) {
  return <div className="flex gap-4 rounded-2xl bg-white p-4"><div className="h-20 w-24 shrink-0 overflow-hidden rounded-xl bg-orange/10">{story.photos[0] && /* eslint-disable-next-line @next/next/no-img-element */ <img src={story.photos[0].url} alt={story.photos[0].alt_text} className="h-full w-full object-cover"/>}</div><div className="min-w-0"><p className="font-semibold">{story.title}</p><p className="mt-1 text-xs text-navy/55">By {story.author_name} · {story.photos.length} photos</p>{story.status === 'published' && <Link href={`/blog/${story.slug}`} className="mt-2 inline-block text-xs font-semibold underline">View story</Link>}</div></div>;
}
