'use client';

import {ArrowLeft} from 'lucide-react';
import {Link} from '@/i18n/navigation';
import type {SessionUser} from '@/data/types';
import {blogAuthor} from '@/lib/blog';
import {isMine, useBlogPost} from '@/lib/blog-store';
import {StatusChip} from './BlogParts';
import {BlogPostView} from './BlogPostView';

/** A post as it will look on the public blog, inside the dashboard (drafts, posts in review). The API decides who may see it. */
export function BlogPreview({user, postId, canReview}: {user: SessionUser; postId: string; canReview: boolean}) {
  const {data: post, loading, error, errorStatus, reload} = useBlogPost(postId);

  if (loading && !post) {
    return <div className="mx-auto h-96 max-w-4xl animate-pulse rounded-2xl bg-navy/5" aria-busy="true" aria-label="Loading the post" />;
  }
  if (!post) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-navy/10 bg-white p-8 text-center">
        <p className="font-semibold text-navy">{errorStatus === 404 || !error ? 'This post isn’t available.' : error}</p>
        <div className="mt-3 flex justify-center gap-4 text-sm font-semibold">
          {error && errorStatus !== 404 ? (
            <button type="button" onClick={reload} className="text-cyan-700 underline">
              Try again
            </button>
          ) : null}
          <Link href="/dashboard/blog" className="text-cyan-700 underline">
            Back to the blog
          </Link>
        </div>
      </div>
    );
  }

  const mine = isMine(post, user.id);
  const back = post.status === 'review' && canReview && !mine ? '/dashboard/blog?tab=review' : mine ? '/dashboard/blog?tab=mine' : '/dashboard/blog';
  return (
    <div className="-m-4 bg-white md:-m-8">
      <div className="flex items-center justify-between gap-3 border-b border-navy/10 bg-white px-4 py-3 md:px-8">
        <Link href={back} className="inline-flex items-center gap-1.5 text-sm font-semibold text-navy">
          <ArrowLeft size={15} aria-hidden /> Back
        </Link>
        <div className="flex items-center gap-2 text-sm text-navy/60">
          Preview <StatusChip status={post.status} />
        </div>
      </div>
      <BlogPostView preview post={post} author={blogAuthor(post, mine ? user : null)} />
    </div>
  );
}
