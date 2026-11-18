import {setRequestLocale} from 'next-intl/server';
import type {Locale} from '@/i18n/routing';
import {can, getSession} from '@/lib/auth';
import {BlogDashboard, type BlogTab} from '@/components/blog/BlogDashboard';

export default async function Page({params, searchParams}: {params: Promise<{locale: string}>; searchParams: Promise<{tab?: string}>}) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const [user, {tab}] = await Promise.all([getSession(), searchParams]);
  if (!user) return null;
  const initialTab: BlogTab = tab === 'mine' || tab === 'review' ? tab : 'published';
  return <BlogDashboard user={user} canReview={can(user, 'review-blog')} initialTab={initialTab} />;
}
