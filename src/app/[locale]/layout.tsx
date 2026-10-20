import type {Metadata} from 'next';
import {Inter, JetBrains_Mono} from 'next/font/google';
import {hasLocale, NextIntlClientProvider} from 'next-intl';
import {getMessages, getTranslations, setRequestLocale} from 'next-intl/server';
import {notFound} from 'next/navigation';
import {routing} from '@/i18n/routing';
import {HelpWidget} from '@/components/help/HelpWidget';
import 'leaflet/dist/leaflet.css';
import '../globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-sans',
  display: 'swap'
});

/* Section labels (the small capitals above headings) use this, as in the mockups. */
const mono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['500', '700'],
  variable: '--font-mono',
  display: 'swap'
});

type Props = {
  children: React.ReactNode;
  params: Promise<{locale: string}>;
};

export function generateStaticParams() {
  return routing.locales.map((locale) => ({locale}));
}

export async function generateMetadata({params}: Omit<Props, 'children'>): Promise<Metadata> {
  const {locale} = await params;
  if (!hasLocale(routing.locales, locale)) notFound();

  const t = await getTranslations({locale, namespace: 'Metadata'});

  return {
    title: t('title'),
    description: t('description'),
    alternates: {
      canonical: `/${locale}`,
      languages: Object.fromEntries(
        routing.locales.map((language) => [language, `/${language}`])
      )
    },
    openGraph: {
      title: t('openGraphTitle'),
      description: t('openGraphDescription'),
      locale,
      type: 'website'
    }
  };
}

export default async function LocaleLayout({children, params}: Props) {
  const {locale} = await params;
  if (!hasLocale(routing.locales, locale)) notFound();

  setRequestLocale(locale);
  const messages = await getMessages();

  return (
    <html lang={locale}>
      <body className={`${inter.variable} ${mono.variable} bg-white font-sans antialiased`}>
        <NextIntlClientProvider messages={messages}>
          {children}
          <HelpWidget />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
