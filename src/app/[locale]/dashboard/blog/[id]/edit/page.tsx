import {getSession} from '@/lib/auth';
import {BlogEditor} from '@/components/blog/BlogEditor';

export default async function Page({params}: {params: Promise<{id: string}>}) {
  const [{id}, user] = await Promise.all([params, getSession()]);
  return user ? <BlogEditor user={user} postId={id} /> : null;
}
