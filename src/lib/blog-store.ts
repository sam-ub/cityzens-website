'use client';

/**
 * The dashboard's blog: every read and write goes to the blog API
 * (cityzen_backend app/modules/blog) through the same-origin proxy. The
 * server checks every permission (only the writer edits, only supervisors and
 * admins review, nobody reviews their own post) and sends the notifications.
 */
import {useCallback, useEffect, useState} from 'react';
import type {BlogPost} from '@/data/blog';
import {apiFetch, BLOG, isApiError, type BlogPostCardOut, type BlogPostOut, type BlogPostWrite, type PresignProjectImageResponse} from '@/lib/api';
import {categoryKey, fromApi} from '@/lib/blog';
import {isUploadImageType, MAX_UPLOAD_IMAGE_BYTES, postToS3, resizeImageForUpload} from '@/lib/media/direct-upload';

export function isMine(post: BlogPost, userId: string): boolean {
  return Boolean(post.authorId) && post.authorId === userId;
}

/** A message a writer or reviewer can act on. The backend's 4xx details are written for people. */
export function errorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (isApiError(error)) {
    if (error.status === 0) return 'Can’t reach the server. Check your connection and try again.';
    if (error.status === 401) return 'Your session has ended. Please sign in again.';
    if (error.status === 404) return 'This post isn’t available.';
    if (error.status >= 500) return 'The blog service isn’t responding. Try again in a moment.';
    return error.message || fallback;
  }
  return error instanceof Error && error.message ? error.message : fallback;
}

type Loaded<T> = {data: T | null; error: string; errorStatus: number | null; loading: boolean; reload: () => void};

/** Loads once per `key` (and again on `reload()`); keeps the last data while reloading. */
function useLoad<T>(load: () => Promise<T>, key: string): Loaded<T> {
  const [state, setState] = useState<Omit<Loaded<T>, 'reload'>>({data: null, error: '', errorStatus: null, loading: true});
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setState((s) => ({...s, loading: true, error: '', errorStatus: null}));
    load()
      .then((data) => {
        if (!cancelled) setState({data, error: '', errorStatus: null, loading: false});
      })
      .catch((error: unknown) => {
        if (!cancelled) setState((s) => ({...s, error: errorMessage(error), errorStatus: isApiError(error) ? error.status : null, loading: false}));
      });
    return () => {
      cancelled = true;
    };
    // `load` is a new closure every render; `key` says when it really changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, tick]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  return {...state, reload};
}

export type BlogLists = {published: BlogPost[]; mine: BlogPost[]; review: BlogPost[]};

/** Everything Dashboard > Blog shows: published posts, the viewer's own, and (reviewers only) the review queue. */
export function useBlogDashboard(canReview: boolean): Loaded<BlogLists> {
  return useLoad(async () => {
    const [published, mine, review] = await Promise.all([
      apiFetch<BlogPostCardOut[]>(`${BLOG.published}?limit=100`),
      apiFetch<BlogPostOut[]>(BLOG.mine),
      canReview ? apiFetch<BlogPostOut[]>(BLOG.reviewQueue) : Promise.resolve([] as BlogPostOut[]),
    ]);
    return {published: published.map(fromApi), mine: mine.map(fromApi), review: review.map(fromApi)};
  }, `dashboard:${canReview}`);
}

/** One post the viewer may see (their own at any stage, or one in review for reviewers). `null` id: nothing to load. */
export function useBlogPost(id: string | null): Loaded<BlogPost | null> {
  return useLoad<BlogPost | null>(async () => (id ? fromApi(await apiFetch<BlogPostOut>(BLOG.byId(id))) : null), `post:${id ?? ''}`);
}

// ---------------------------------------------------------------- writing

export type PostDraft = Pick<BlogPost, 'title' | 'body' | 'cover' | 'category' | 'tags' | 'run'>;

function toWrite(draft: PostDraft): BlogPostWrite {
  return {
    title: draft.title,
    body: draft.body,
    cover_url: draft.cover || null,
    category: categoryKey(draft.category),
    tags: draft.tags,
    run_id: draft.run?.id ?? null,
  };
}

/** Creates the draft (no id yet) or saves changes to it, and returns the saved post. */
export async function savePost(id: string | null, draft: PostDraft): Promise<BlogPost> {
  const out = id
    ? await apiFetch<BlogPostOut>(BLOG.byId(id), {method: 'PATCH', body: toWrite(draft)})
    : await apiFetch<BlogPostOut>(BLOG.create, {method: 'POST', body: toWrite(draft)});
  return fromApi(out);
}

/** Sends the post to the reviewers, with the writer's two confirmations from the checklist. */
export async function submitPost(id: string, confirmed: {photoConsent: boolean; noPersonalDetails: boolean}): Promise<BlogPost> {
  return fromApi(
    await apiFetch<BlogPostOut>(BLOG.submit(id), {
      method: 'POST',
      body: {photo_consent: confirmed.photoConsent, no_personal_details: confirmed.noPersonalDetails},
    }),
  );
}

export async function withdrawPost(id: string): Promise<BlogPost> {
  return fromApi(await apiFetch<BlogPostOut>(BLOG.withdraw(id), {method: 'POST'}));
}

export async function deletePost(id: string): Promise<void> {
  await apiFetch<void>(BLOG.byId(id), {method: 'DELETE'});
}

// ---------------------------------------------------------------- reviewing

export async function approvePost(id: string): Promise<BlogPost> {
  return fromApi(await apiFetch<BlogPostOut>(BLOG.approve(id), {method: 'POST'}));
}

export async function requestChanges(id: string, note: string): Promise<BlogPost> {
  return fromApi(await apiFetch<BlogPostOut>(BLOG.requestChanges(id), {method: 'POST', body: {note}}));
}

export async function declinePost(id: string, note: string): Promise<BlogPost> {
  return fromApi(await apiFetch<BlogPostOut>(BLOG.decline(id), {method: 'POST', body: {note}}));
}

// ---------------------------------------------------------------- photos

/**
 * Shrinks a photo, uploads it straight to S3 with a policy from the blog API
 * (like story photos, so big phone photos never pass through the proxy) and
 * returns the address to put in the post.
 */
export async function uploadBlogPhoto(file: File): Promise<string> {
  const image = await resizeImageForUpload(file);
  if (!isUploadImageType(image.type) || image.size > MAX_UPLOAD_IMAGE_BYTES) {
    throw new Error('Choose a JPG, PNG, WebP or AVIF photo up to 10 MB.');
  }
  const presigned = await apiFetch<PresignProjectImageResponse>(BLOG.imagePresign, {
    method: 'POST',
    body: {content_type: image.type, size_bytes: image.size},
  });
  await postToS3(presigned, image);
  return presigned.file_url;
}
