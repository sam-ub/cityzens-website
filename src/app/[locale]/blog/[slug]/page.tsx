import type {Metadata} from 'next';
import {notFound} from 'next/navigation';
import {setRequestLocale} from 'next-intl/server';
import {Nav, Footer} from '@/components/ui/Chrome';
import {BlogPostView} from '@/components/blog/BlogPostView';
import {getPublishedPost, getPublishedPosts, relatedPosts} from '@/lib/blog';

type Props = {params: Promise<{locale: string; slug: string}>};

export async function generateStaticParams() {
  const posts = await getPublishedPosts();
  return posts.map((post) => ({slug: post.slug}));
}

export async function generateMetadata({params}: Props): Promise<Metadata> {
  const {slug} = await params;
  const post = await getPublishedPost(slug);
  if (!post) return {};
  return {
    title: `${post.title} — Cityzens blog`,
    description: post.summary,
    openGraph: {title: post.title, description: post.summary, type: 'article', images: post.cover ? [post.cover] : []},
  };
}

export default async function BlogPostPage({params}: Props) {
  const {locale, slug} = await params;
  setRequestLocale(locale);
  const [post, all] = await Promise.all([getPublishedPost(slug), getPublishedPosts()]);
  if (!post) notFound();

  return (
    <>
      <Nav />
      <main>
        <BlogPostView post={post} related={relatedPosts(post, all)} />
      </main>
      <Footer />
    </>
  );
}
