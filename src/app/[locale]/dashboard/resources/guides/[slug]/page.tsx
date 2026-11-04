import type {Metadata} from 'next';
import {notFound} from 'next/navigation';
import {getTranslations, setRequestLocale} from 'next-intl/server';
import type {Locale} from '@/i18n/routing';
import {GUIDES, getGuide} from '@/data/guides';
import {getSession, hasLevel} from '@/lib/auth';
import {GuidePage} from '@/components/guides/GuidePage';

export function generateStaticParams() {
  return GUIDES.map((guide) => ({slug: guide.slug}));
}

export async function generateMetadata({params}: {params: Promise<{locale: string; slug: string}>}): Promise<Metadata> {
  const {locale, slug} = await params;
  const guide = getGuide(slug);
  if (!guide) return {};
  const t = await getTranslations({locale: locale as Locale, namespace: 'Guides'});
  return {title: t(`guides.${guide.slug}.title`)};
}

export default async function Page({params}: {params: Promise<{locale: string; slug: string}>}) {
  const {locale, slug} = await params;
  setRequestLocale(locale as Locale);
  const guide = getGuide(slug);
  if (!guide) notFound();
  const user = await getSession();
  if (!user) return null;
  // Anyone can read every guide; a leaders' guide says how to get there.
  const staff = user.staffRoles.length > 0;
  const showLeaderNote = guide.audience === 'leaders' && !staff && !hasLevel(user, 'run-leader');
  return <GuidePage guide={guide} where="dashboard" showLeaderNote={showLeaderNote} />;
}
