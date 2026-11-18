import type {Metadata} from 'next';
import {setRequestLocale} from 'next-intl/server';
import {Nav, Footer} from '@/components/ui/Chrome';
import {BlogIndex} from '@/components/blog/BlogIndex';
import {getPublishedPosts} from '@/lib/blog';

export const metadata: Metadata = {
  title: 'Blog — Cityzens',
  description: 'Stories from the streets, written by Cityzens: what we walked, breathed, saw and changed.',
};

export default async function BlogPage({params}: {params: Promise<{locale: string}>}) {
  const {locale} = await params;
  setRequestLocale(locale);
  const posts = await getPublishedPosts();

  return (
    <>
      <Nav />
      <main>
        <BlogIndex posts={posts} />
      </main>
      <Footer />
    </>
  );
}
