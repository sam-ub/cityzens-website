import {setRequestLocale} from 'next-intl/server';
import type {Locale} from '@/i18n/routing';
import {BlogView} from '@/components/dashboard/DashboardViews';
import {getPosts} from '@/lib/content';

export default async function Page({params}: {params: Promise<{locale: string}>}) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const posts = await getPosts(locale, 12);
  return <BlogView posts={posts} />;
}
