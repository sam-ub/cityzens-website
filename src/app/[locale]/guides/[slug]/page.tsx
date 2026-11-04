import type {Metadata} from 'next';
import {notFound} from 'next/navigation';
import {getTranslations, setRequestLocale} from 'next-intl/server';
import type {Locale} from '@/i18n/routing';
import {GUIDES, getGuide} from '@/data/guides';
import {Footer, Nav} from '@/components/ui/Chrome';
import {GuidePage} from '@/components/guides/GuidePage';

/* The guides that are for everyone, readable without signing in. */
export function generateStaticParams() {
  return GUIDES.filter((guide) => guide.isPublic).map((guide) => ({slug: guide.slug}));
}

export async function generateMetadata({params}: {params: Promise<{locale: string; slug: string}>}): Promise<Metadata> {
  const {locale, slug} = await params;
  const guide = getGuide(slug);
  if (!guide?.isPublic) return {};
  const t = await getTranslations({locale: locale as Locale, namespace: 'Guides'});
  return {title: t(`guides.${guide.slug}.title`), description: t(`guides.${guide.slug}.summary`)};
}

export default async function PublicGuidePage({params}: {params: Promise<{locale: string; slug: string}>}) {
  const {locale, slug} = await params;
  setRequestLocale(locale as Locale);
  const guide = getGuide(slug);
  if (!guide?.isPublic) notFound();
  return (
    <>
      <Nav />
      <main className="relative bg-[#f5f7fb] pt-24 md:pt-28">
        {/* Cyan behind the transparent site nav, like the other public pages. */}
        <div className="absolute inset-x-0 top-0 h-56 bg-cyan md:h-64" aria-hidden />
        <div className="relative">
          <GuidePage guide={guide} where="public" />
        </div>
      </main>
      <Footer />
    </>
  );
}
