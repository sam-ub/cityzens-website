'use client';

import {useEffect, useMemo, useState} from 'react';
import {Check, Eye, PenLine, Plus, RotateCcw, Undo2, X} from 'lucide-react';
import {Link} from '@/i18n/navigation';
import {cn} from '@/lib/utils';
import type {SessionUser} from '@/data/types';
import type {BlogPost, BlogStatus} from '@/data/blog';
import {blogAuthor, blogDate, hubLabel, timeAgo, wordCount} from '@/lib/blog';
import {approvePost, declinePost, errorMessage, isMine, requestChanges, useBlogDashboard, withdrawPost} from '@/lib/blog-store';
import {PageHeader} from '@/components/dashboard/DashboardUI';
import {BlogAvatar, BlogBody, BlogCard, BlogCover, StatusChip} from './BlogParts';

export type BlogTab = 'published' | 'mine' | 'review';
const POINTS_PER_POST = 40;

/** Where a published post opens: its page on the public blog. */
export function blogHref(post: BlogPost): string {
  return `/blog/${post.slug}`;
}

function ErrorNote({message, onRetry}: {message: string; onRetry?: () => void}) {
  return (
    <p role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#FDE8E5] px-4 py-2.5 text-sm text-[#A52A1C]">
      {message}
      {onRetry ? (
        <button type="button" onClick={onRetry} className="font-semibold underline">
          Try again
        </button>
      ) : null}
    </p>
  );
}

function Tabs({tab, setTab, mineCount, reviewCount, canReview}: {tab: BlogTab; setTab: (t: BlogTab) => void; mineCount: number; reviewCount: number; canReview: boolean}) {
  const items: Array<{key: BlogTab; label: string; count?: number; tone?: string}> = [
    {key: 'published', label: 'Published'},
    {key: 'mine', label: 'My posts', count: mineCount, tone: 'bg-navy'},
    ...(canReview ? [{key: 'review' as const, label: 'To review', count: reviewCount, tone: 'bg-orange'}] : []),
  ];
  return (
    <div role="tablist" aria-label="Blog" className="no-scrollbar flex gap-1 overflow-x-auto border-b border-navy/10">
      {items.map((item) => (
        <button
          key={item.key}
          role="tab"
          type="button"
          aria-selected={tab === item.key}
          onClick={() => setTab(item.key)}
          className={cn(
            '-mb-px inline-flex shrink-0 items-center gap-2 border-b-[2.5px] px-4 py-2.5 text-sm font-semibold transition-colors',
            tab === item.key ? 'border-orange text-navy' : 'border-transparent text-navy/50 hover:text-navy',
          )}
        >
          {item.label}
          {item.count ? <span className={cn('rounded-full px-1.5 text-[11px] text-white', item.tone)}>{item.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- my posts

const MINE_META: Record<BlogStatus, (p: BlogPost) => string> = {
  draft: (p) => `Last saved ${timeAgo(p.updatedAt)} · ${p.wordCount ?? wordCount(p.body)} words`,
  review: (p) => `Submitted ${timeAgo(p.submittedAt)} · waiting for a supervisor`,
  changes: (p) => `Reviewed by ${p.reviewerName ?? 'a supervisor'} · ${timeAgo(p.reviewedAt)}`,
  published: (p) => `Published ${blogDate(p.publishedAt)}${p.reads != null ? ` · ${p.reads} reads` : ''}`,
  declined: (p) => `Declined by ${p.reviewerName ?? 'a supervisor'} · ${timeAgo(p.reviewedAt)}`,
};

function MyPostRow({post, onChanged, onError}: {post: BlogPost; onChanged: () => void; onError: (message: string) => void}) {
  const button = 'inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold';
  const [busy, setBusy] = useState(false);
  const withdraw = async () => {
    setBusy(true);
    try {
      await withdrawPost(post.id);
      onChanged();
    } catch (error) {
      onError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="rounded-2xl border border-navy/10 bg-white p-4 shadow-[0_1px_2px_rgba(1,19,67,0.04)]">
      <div className="flex gap-4">
        <div className="relative h-16 w-24 shrink-0 overflow-hidden rounded-xl bg-cyan-50">
          <BlogCover src={post.cover} sizes="96px" />
        </div>
        <div className="min-w-0 flex-1">
          <p className={cn('truncate font-bold', post.title ? 'text-navy' : 'text-navy/45')}>{post.title || 'Untitled draft'}</p>
          <p className="mt-1 text-[13px] text-navy/55">{MINE_META[post.status](post)}</p>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <StatusChip status={post.status} />
            <div className="flex flex-wrap gap-2">
              {post.status === 'draft' ? (
                <Link href={`/dashboard/blog/${post.id}/edit`} className={cn(button, 'bg-navy text-white hover:bg-navy-800')}>
                  <PenLine size={14} aria-hidden /> Continue writing
                </Link>
              ) : null}
              {post.status === 'changes' ? (
                <Link href={`/dashboard/blog/${post.id}/edit`} className={cn(button, 'bg-orange text-white hover:bg-orange-600')}>
                  <PenLine size={14} aria-hidden /> Edit and resubmit
                </Link>
              ) : null}
              {post.status === 'review' ? (
                <>
                  <Link href={`/dashboard/blog/${post.id}`} className={cn(button, 'border-[1.5px] border-navy/15 text-navy hover:border-navy/40')}>
                    <Eye size={14} aria-hidden /> Preview
                  </Link>
                  <button type="button" onClick={withdraw} disabled={busy} className={cn(button, 'border-[1.5px] border-navy/15 text-navy hover:border-navy/40 disabled:opacity-60')}>
                    <Undo2 size={14} aria-hidden /> {busy ? 'Withdrawing…' : 'Withdraw'}
                  </button>
                </>
              ) : null}
              {post.status === 'published' ? (
                <Link href={blogHref(post)} className={cn(button, 'border-[1.5px] border-navy/15 text-navy hover:border-navy/40')}>
                  <Eye size={14} aria-hidden /> View
                </Link>
              ) : null}
              {post.status === 'declined' ? (
                <Link href={`/dashboard/blog/${post.id}/edit`} className={cn(button, 'border-[1.5px] border-navy/15 text-navy hover:border-navy/40')}>
                  <PenLine size={14} aria-hidden /> Rework it
                </Link>
              ) : null}
            </div>
          </div>
        </div>
      </div>
      {post.reviewNote && (post.status === 'changes' || post.status === 'declined') ? (
        <div className={cn('mt-3 flex flex-col gap-1 rounded-xl px-4 py-3 text-[13.5px] leading-relaxed sm:flex-row sm:gap-3', post.status === 'changes' ? 'bg-orange-50 text-[#5b2d07]' : 'bg-[#FDE8E5] text-[#6b1d14]')}>
          <b className="shrink-0">{post.status === 'changes' ? 'Supervisor note' : 'Why it was declined'}</b>
          <p>{post.reviewNote}</p>
        </div>
      ) : null}
    </div>
  );
}

function HowItWorks({published}: {published: number}) {
  const steps = [
    {n: 1, tone: 'bg-[#41506E]', title: 'Write', body: 'Save it as a draft as often as you like.'},
    {n: 2, tone: 'bg-cyan', title: 'Submit for review', body: 'A supervisor or admin reads it.'},
    {n: 3, tone: 'bg-orange', title: 'Changes, if needed', body: 'You get a note, edit and resubmit.'},
    {n: 4, tone: 'bg-[#2E8B57]', title: 'Published', body: `It appears on the public blog. You earn ${POINTS_PER_POST} points.`},
  ];
  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-2xl border border-navy/10 bg-white p-5">
        <p className="font-bold text-navy">How a post goes live</p>
        <ol className="mt-4 flex flex-col gap-3">
          {steps.map((s) => (
            <li key={s.n} className="flex gap-3">
              <span className={cn('flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white', s.tone)}>{s.n}</span>
              <div>
                <p className="text-sm font-semibold text-navy">{s.title}</p>
                <p className="text-[12.5px] leading-snug text-navy/55">{s.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
      <div className="flex items-center gap-4 rounded-2xl border border-navy/10 bg-white p-5">
        <span className="text-4xl font-bold tabular-nums text-cyan">{published}</span>
        <div>
          <p className="text-sm font-semibold text-navy">post{published === 1 ? '' : 's'} published</p>
          <p className="text-[12.5px] text-navy/55">+{published * POINTS_PER_POST} points so far</p>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- review

function ReviewQueue({posts, user, onChanged}: {posts: BlogPost[]; user: SessionUser; onChanged: () => void}) {
  const hubs = useMemo(() => [...new Set(posts.map((p) => p.hubId ?? 'network'))], [posts]);
  const [hub, setHub] = useState('all');
  const queue = useMemo(
    () => posts.filter((p) => hub === 'all' || (p.hubId ?? 'network') === hub).sort((a, b) => (a.submittedAt ?? '').localeCompare(b.submittedAt ?? '')),
    [posts, hub],
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = queue.find((p) => p.id === selectedId) ?? queue[0] ?? null;
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [busy, setBusy] = useState<'approve' | 'changes' | 'decline' | null>(null);

  useEffect(() => {
    setNote('');
    setError('');
  }, [selected?.id]);

  if (!selected) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-navy/20 bg-white p-12 text-center">
        <Check className="text-[#2E8B57]" aria-hidden />
        <p className="font-semibold text-navy">Nothing waiting for review</p>
        {done ? <p className="text-sm text-navy/55">{done}</p> : null}
      </div>
    );
  }

  const author = blogAuthor(selected, isMine(selected, user.id) ? user : null);
  const waitingDays = selected.submittedAt ? (Date.now() - new Date(selected.submittedAt).getTime()) / 86400000 : 0;
  const act = async (kind: 'approve' | 'changes' | 'decline') => {
    if (kind === 'changes' && !note.trim()) {
      setError('Add a note so the writer knows what to change.');
      return;
    }
    setBusy(kind);
    setError('');
    try {
      if (kind === 'approve') await approvePost(selected.id);
      if (kind === 'changes') await requestChanges(selected.id, note);
      if (kind === 'decline') await declinePost(selected.id, note);
      setDone(`“${selected.title}” ${kind === 'approve' ? 'is published' : kind === 'changes' ? 'went back to the writer with your note' : 'was declined'}. The writer has been told.`);
      setSelectedId(null);
      onChanged();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {done ? (
        <p role="status" className="flex items-center justify-between gap-3 rounded-xl bg-[#E6F6EC] px-4 py-2.5 text-sm text-[#1E7A45]">
          {done}
          <button type="button" aria-label="Dismiss" onClick={() => setDone('')}>
            <X size={15} aria-hidden />
          </button>
        </p>
      ) : null}
      <div className="grid gap-5 xl:grid-cols-[320px_minmax(0,1fr)]">
        <div className="flex flex-col gap-2.5">
          <select value={hub} onChange={(e) => setHub(e.target.value)} aria-label="Hub" className="h-10 rounded-xl border-[1.5px] border-navy/15 bg-white px-3 text-sm text-navy">
            <option value="all">All my hubs</option>
            {hubs.map((id) => (
              <option key={id} value={id}>
                {id === 'network' ? 'Network-wide' : hubLabel(id)}
              </option>
            ))}
          </select>
          {queue.map((post) => {
            const a = blogAuthor(post, isMine(post, user.id) ? user : null);
            const on = post.id === selected.id;
            return (
              <button
                key={post.id}
                type="button"
                onClick={() => setSelectedId(post.id)}
                aria-pressed={on}
                className={cn('flex gap-3 rounded-2xl bg-white p-3 text-left transition-colors', on ? 'border-2 border-cyan' : 'border border-navy/10 hover:border-navy/25')}
              >
                <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-cyan-50">
                  <BlogCover src={post.cover} sizes="64px" />
                </div>
                <div className="min-w-0">
                  <p className="line-clamp-2 text-sm font-bold leading-snug text-navy">{post.title || 'Untitled'}</p>
                  <p className="mt-1 text-xs text-navy/55">
                    {a.name} · {hubLabel(post.hubId)}
                  </p>
                  <p className="text-xs text-navy/45">{timeAgo(post.submittedAt)}</p>
                </div>
              </button>
            );
          })}
          <p className="px-1 text-xs leading-relaxed text-navy/45">Oldest first. Posts waiting more than 3 days are flagged to admins.</p>
        </div>

        <div className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-navy/10 bg-white">
          <div className="relative aspect-[16/6] bg-cyan-50">
            <BlogCover src={selected.cover} sizes="(min-width: 1024px) 60vw, 100vw" />
          </div>
          <div className="flex flex-col gap-3 p-5 md:p-7">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-[11px] font-bold uppercase tracking-eyebrow text-orange">
                {selected.category} · {hubLabel(selected.hubId)}
              </span>
              <StatusChip status="review" />
              {waitingDays > 3 ? <span className="rounded-full bg-[#FDE8E5] px-3 py-1 text-xs font-semibold text-[#A52A1C]">Waiting {Math.floor(waitingDays)} days</span> : null}
            </div>
            <h2 className="text-2xl font-bold leading-tight text-navy md:text-3xl">{selected.title || 'Untitled'}</h2>
            <div className="flex flex-wrap items-center gap-2 text-[13px]">
              <BlogAvatar author={author} size={30} />
              <span className="font-semibold text-navy">{author.name}</span>
              <span className="text-navy/55">
                · {author.role} · {wordCount(selected.body)} words
              </span>
            </div>
            <div className="max-h-[360px] overflow-y-auto rounded-xl bg-[#FAFBFD] p-4">
              <BlogBody body={selected.body} size="md" />
            </div>
            <div className="flex flex-wrap gap-2 text-xs font-semibold">
              <span className={cn('rounded-full px-3 py-1', selected.cover ? 'bg-[#E6F6EC] text-[#1E7A45]' : 'bg-[#FFF6D6] text-[#7A5A00]')}>{selected.cover ? '✓ Cover photo' : '! No cover photo'}</span>
              {selected.consentConfirmedAt ? (
                <span className="rounded-full bg-[#E6F6EC] px-3 py-1 text-[#1E7A45]" title={`Confirmed ${timeAgo(selected.consentConfirmedAt)}`}>
                  ✓ Writer confirmed photo consent and no personal details
                </span>
              ) : (
                <span className="rounded-full bg-[#FFF6D6] px-3 py-1 text-[#7A5A00]">! Consent not confirmed</span>
              )}
              {selected.run ? <span className="rounded-full bg-[#E6F6EC] px-3 py-1 text-[#1E7A45]">✓ Linked run: {selected.run.title}</span> : null}
              <Link href={`/dashboard/blog/${selected.id}`} className="rounded-full bg-cyan-50 px-3 py-1 text-cyan-700 hover:underline">
                Open the full preview ›
              </Link>
            </div>
          </div>
          <div className="mt-auto flex flex-col gap-3 border-t border-navy/10 bg-[#FAFBFD] p-5 md:px-7">
            <label htmlFor="review-note" className="text-sm font-semibold text-navy">
              Note to the writer <span className="font-normal text-navy/50">(needed when asking for changes)</span>
            </label>
            <textarea
              id="review-note"
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                setError('');
              }}
              rows={3}
              placeholder="e.g. Please blur the face in the third photo, then resubmit."
              className="rounded-xl border-[1.5px] border-navy/15 bg-white px-3.5 py-2.5 text-sm text-navy placeholder:text-navy/40"
            />
            {error ? <p className="text-sm text-[#A52A1C]">{error}</p> : null}
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => act('decline')} disabled={busy !== null} className="inline-flex h-10 items-center rounded-full border-[1.5px] border-[#A52A1C]/30 px-4 text-sm font-semibold text-[#A52A1C] hover:border-[#A52A1C] disabled:opacity-60">
                {busy === 'decline' ? 'Declining…' : 'Decline'}
              </button>
              <button type="button" onClick={() => act('changes')} disabled={busy !== null} className="inline-flex h-10 items-center gap-1.5 rounded-full border-[1.5px] border-navy/15 px-4 text-sm font-semibold text-navy hover:border-navy/40 disabled:opacity-60">
                <RotateCcw size={14} aria-hidden /> {busy === 'changes' ? 'Sending…' : 'Request changes'}
              </button>
              <button type="button" onClick={() => act('approve')} disabled={busy !== null} className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#2E8B57] px-5 text-sm font-semibold text-white hover:bg-[#25744a] disabled:opacity-60">
                <Check size={15} aria-hidden /> {busy === 'approve' ? 'Publishing…' : 'Approve and publish'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- page

export function BlogDashboard({user, canReview, initialTab}: {user: SessionUser; canReview: boolean; initialTab: BlogTab}) {
  const lists = useBlogDashboard(canReview);
  const [actionError, setActionError] = useState('');
  const [tab, setTabState] = useState<BlogTab>(initialTab === 'review' && !canReview ? 'published' : initialTab);

  const setTab = (next: BlogTab) => {
    setTabState(next);
    const url = new URL(window.location.href);
    if (next === 'published') url.searchParams.delete('tab');
    else url.searchParams.set('tab', next);
    window.history.replaceState(null, '', url);
  };

  // The API sends each list already filtered and sorted (the review queue never holds the viewer's own posts).
  const published = lists.data?.published ?? [];
  const mine = lists.data?.mine ?? [];
  const toReview = lists.data?.review ?? [];
  const firstLoad = lists.loading && !lists.data;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        eyebrow="Blog"
        title="Blog"
        body="Stories, field notes and evidence from the Cityzens network."
        action={
          <Link href="/dashboard/blog/new" className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-orange px-5 text-sm font-semibold text-white hover:bg-orange-600 sm:w-auto">
            <Plus size={16} aria-hidden /> Write a post
          </Link>
        }
      />
      {lists.error ? <ErrorNote message={lists.error} onRetry={lists.reload} /> : null}
      {actionError ? <ErrorNote message={actionError} /> : null}
      <Tabs tab={tab} setTab={setTab} mineCount={mine.length} reviewCount={toReview.length} canReview={canReview} />

      {firstLoad ? (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3" aria-busy="true" aria-label="Loading posts">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-64 animate-pulse rounded-2xl bg-navy/5" />
          ))}
        </div>
      ) : null}

      {!firstLoad && tab === 'published' ? (
        published.length ? (
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {published.map((post) => (
              <BlogCard key={post.id} post={post} author={blogAuthor(post, isMine(post, user.id) ? user : null)} href={blogHref(post)} compact />
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-navy/20 bg-white p-10 text-center">
            <p className="font-semibold text-navy">No posts published yet</p>
            <p className="mt-1 text-sm text-navy/55">Write the first one: a walk, a hotspot, a conversation on the street.</p>
            <Link href="/dashboard/blog/new" className="mt-4 inline-flex h-10 items-center gap-2 rounded-full bg-orange px-5 text-sm font-semibold text-white hover:bg-orange-600">
              <Plus size={15} aria-hidden /> Write a post
            </Link>
          </div>
        )
      ) : null}

      {!firstLoad && tab === 'mine' ? (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
          <div className="flex flex-col gap-3">
            {mine.length ? (
              mine.map((post) => (
                <MyPostRow
                  key={post.id}
                  post={post}
                  onChanged={() => {
                    setActionError('');
                    lists.reload();
                  }}
                  onError={setActionError}
                />
              ))
            ) : (
              <div className="rounded-2xl border border-dashed border-navy/20 bg-white p-10 text-center">
                <p className="font-semibold text-navy">You haven’t written a post yet</p>
                <p className="mt-1 text-sm text-navy/55">Start with something you saw on a walk.</p>
              </div>
            )}
          </div>
          <HowItWorks published={mine.filter((p) => p.status === 'published').length} />
        </div>
      ) : null}

      {!firstLoad && tab === 'review' && canReview ? <ReviewQueue posts={toReview} user={user} onChanged={lists.reload} /> : null}
    </div>
  );
}
