import {can, getSession} from '@/lib/auth';
import {BlogPreview} from '@/components/blog/BlogPreview';

export default async function Page({params}: {params: Promise<{id: string}>}) {
  const [{id}, user] = await Promise.all([params, getSession()]);
  return user ? <BlogPreview user={user} postId={id} canReview={can(user, 'review-blog')} /> : null;
}
