import {getSession} from '@/lib/auth';
import {BlogEditor} from '@/components/blog/BlogEditor';

export default async function Page() {
  const user = await getSession();
  return user ? <BlogEditor user={user} postId={null} /> : null;
}
