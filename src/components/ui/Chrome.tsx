'use client';

import { useEffect, useRef, useState } from 'react';
import {useLocale, useTranslations} from 'next-intl';
import Image from 'next/image';
import { ArrowUpRight, ChevronDown, Instagram, Youtube, Menu, X } from 'lucide-react';
import {Link, usePathname, useRouter} from '@/i18n/navigation';
import type {Locale} from '@/i18n/routing';
import { hubsAlphabetical, hubSlug } from '@/data/hubs';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui';
import { ACADEMY_URL, URBANBETTER_URL } from '@/lib/urbanbetter';

type NavKey = 'projects' | 'impact' | 'about' | 'dataPortal' | 'dettyDecember' | 'blog' | 'forum' | 'knowledgeHub' | 'hostHub';

// href null renders a non-clickable "coming soon" label.
const NAV_LINKS: ReadonlyArray<{ href: string | null; key: NavKey }> = [
  { href: '/projects', key: 'projects' },
  { href: '/#impact', key: 'impact' },
  { href: '/#about', key: 'about' },
  { href: '/data', key: 'dataPortal' },
  { href: '/detty-december', key: 'dettyDecember' },
  { href: '/blog', key: 'blog' },
  // Hidden until they launch:
  // { href: null, key: 'forum' },
  // { href: null, key: 'knowledgeHub' },
  { href: '/register?intent=host', key: 'hostHub' },
];

export function LanguageSwitcher({
  compact = false,
  tone = 'dark',
}: {
  compact?: boolean;
  tone?: 'dark' | 'light';
}) {
  const t = useTranslations('Nav');
  const locale = useLocale() as Locale;
  const pathname = usePathname();
  const router = useRouter();

  return (
    <label className={cn('relative', compact && 'flex-1')}>
      <span className="sr-only">{t('language')}</span>
      <select
        value={locale}
        onChange={(event) =>
          router.replace(pathname, {locale: event.target.value as Locale})
        }
        aria-label={t('language')}
        className={cn(
          'rounded-full px-3 py-2 text-sm',
          tone === 'dark'
            ? 'border border-white/40 bg-cyan-600 text-white'
            : 'border border-navy/10 bg-white text-navy',
          compact && 'w-full'
        )}
      >
        <option value="en">{t('english')}</option>
        <option value="es">{t('spanish')}</option>
        <option value="fr">{t('french')}</option>
      </select>
    </label>
  );
}

function HubsDropdown({
  onNavigate,
}: {
  onNavigate?: () => void;
}) {
  const t = useTranslations('Nav');
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((value) => !value)}
        className="inline-flex items-center gap-1 text-sm text-white/85 transition-colors hover:text-white"
      >
        {t('hubs')}
        <ChevronDown
          size={14}
          className={cn('transition-transform', open && 'rotate-180')}
          aria-hidden
        />
      </button>
      {open ? (
        <div
          role="menu"
          className="absolute left-0 top-full z-50 mt-3 max-h-80 w-56 overflow-y-auto rounded-xl border border-navy/10 bg-white py-2 shadow-xl"
        >
          <Link
            href="/hubs"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onNavigate?.();
            }}
            className="block px-4 py-2 text-sm font-medium text-orange-800 hover:bg-cyan-50"
          >
            {t('allHubs')}
          </Link>
          <div className="my-1 border-t border-navy/10" />
          {hubsAlphabetical.map((hub) => (
            <Link
              key={hub.id}
              href={`/hubs/${hubSlug(hub.id)}`}
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onNavigate?.();
              }}
              className="block px-4 py-2 text-sm text-navy/70 transition-colors hover:bg-cyan-50 hover:text-navy"
            >
              {hub.name}
            </Link>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function Nav() {
  const t = useTranslations('Nav');
  const [solid, setSolid] = useState(false);
  const [open, setOpen] = useState(false);
  const [hubsOpen, setHubsOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setSolid(window.scrollY > 80);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!open) setHubsOpen(false);
  }, [open]);

  return (
    <header
      className={cn(
        'fixed inset-x-0 top-0 z-50 transition-colors duration-300',
        solid || open ? 'bg-cyan/95 backdrop-blur' : 'bg-transparent',
      )}
    >
      <nav className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-4 py-4 md:px-8 lg:px-20">
        <Link href="/" aria-label="UrbanBetter Cityzens home" className="shrink-0">
          <Image
            src="/logos/cityzens_logo.png"
            alt="UrbanBetter Cityzens"
            width={988}
            height={414}
            priority
            className="h-auto w-24 lg:w-28"
          />
        </Link>

        <ul className="hidden items-center gap-4 lg:flex xl:gap-5">
          <li>
            <HubsDropdown />
          </li>
          {NAV_LINKS.map((link) => (
            <li key={link.key}>
              {link.href ? (
                <Link
                  href={link.href}
                  className="whitespace-nowrap text-sm text-white/85 transition-colors hover:text-white"
                >
                  {t(link.key)}
                </Link>
              ) : (
                <span className="cursor-default whitespace-nowrap text-sm text-white/60">
                  {t(link.key)}
                </span>
              )}
            </li>
          ))}
        </ul>

        <div className="hidden items-center gap-3 lg:flex">
          <LanguageSwitcher />
          <Button href="/register" className="px-5 py-2 text-sm">
            {t('register')}
          </Button>
          <Link href="/login" className="whitespace-nowrap text-sm text-white/85 hover:text-white">
            {t('login')}
          </Link>
        </div>

        <button
          className="text-white lg:hidden"
          onClick={() => setOpen((v) => !v)}
          aria-label={open ? t('closeMenu') : t('openMenu')}
        >
          {open ? <X size={22} /> : <Menu size={22} />}
        </button>
      </nav>

      {open && (
        <div className="max-h-[80vh] overflow-y-auto border-t border-white/25 bg-cyan px-6 py-6 lg:hidden">
          <ul className="space-y-1">
            <li>
              <button
                type="button"
                onClick={() => setHubsOpen((value) => !value)}
                className="flex w-full items-center justify-between py-2 text-base text-white/90"
              >
                {t('hubs')}
                <ChevronDown
                  size={16}
                  className={cn('transition-transform', hubsOpen && 'rotate-180')}
                />
              </button>
              {hubsOpen ? (
                <ul className="mb-2 space-y-1 border-l border-white/25 pl-4">
                  <li>
                    <Link
                      href="/hubs"
                      onClick={() => setOpen(false)}
                      className="block py-1.5 text-sm font-bold text-white"
                    >
                      {t('allHubs')}
                    </Link>
                  </li>
                  {hubsAlphabetical.map((hub) => (
                    <li key={hub.id}>
                      <Link
                        href={`/hubs/${hubSlug(hub.id)}`}
                        onClick={() => setOpen(false)}
                        className="block py-1.5 text-sm text-white/85"
                      >
                        {hub.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
            {NAV_LINKS.map((link) => (
              <li key={link.key}>
                {link.href ? (
                  <Link
                    href={link.href}
                    onClick={() => setOpen(false)}
                    className="block py-2 text-base text-white/90"
                  >
                    {t(link.key)}
                  </Link>
                ) : (
                  <span className="block py-2 text-base text-white/60">
                    {t(link.key)}
                  </span>
                )}
              </li>
            ))}
          </ul>
          <div className="mt-6 flex flex-col gap-3">
            <LanguageSwitcher compact />
            <div className="flex gap-3">
              <Button href="/register" className="flex-1">
                {t('register')}
              </Button>
              <Button href="/login" variant="ghost-light" className="flex-1">
                {t('login')}
              </Button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}

// External links open in a new tab and carry an ↗ so it's clear they leave Cityzens.
const FOOTER_COLUMNS: {
  key: 'explore' | 'getInvolved' | 'about' | 'urbanbetter';
  links: { href: string; key: string; external?: boolean }[];
}[] = [
  {
    key: 'explore',
    links: [
      { href: '/projects', key: 'projects' },
      { href: '/hubs', key: 'hubs' },
      { href: '/#impact', key: 'impact' },
      { href: '/data', key: 'dataPortal' },
      { href: '/detty-december', key: 'dettyDecember' },
      { href: '/blog', key: 'blog' },
    ],
  },
  {
    key: 'getInvolved',
    links: [
      { href: '/register', key: 'becomeCityzen' },
      { href: '/register?intent=host', key: 'hostRun' },
      { href: '/register?intent=host', key: 'hostHub' },
    ],
  },
  {
    key: 'about',
    links: [
      { href: '/#about', key: 'howWeWork' },
      { href: '/impact-report', key: 'impactReport' },
    ],
  },
  {
    key: 'urbanbetter',
    links: [
      { href: URBANBETTER_URL, key: 'mainSite', external: true },
      { href: ACADEMY_URL, key: 'academy', external: true },
    ],
  },
];

export function Footer() {
  const t = useTranslations('Footer');

  return (
    <footer className="bg-cyan px-4 pb-8 pt-16 text-[#04121C] md:px-8 md:pt-20 lg:px-20">
      <div className="mx-auto grid max-w-7xl grid-cols-2 gap-10 md:grid-cols-4 lg:grid-cols-[1.4fr_1fr_1fr_1fr_1fr_1.6fr]">
        <div className="col-span-2 flex flex-col gap-3 md:col-span-4 lg:col-span-1">
          <div className="self-start rounded-xl bg-white px-3.5 py-2.5">
            <Image
              src="/logos/cityzens_logo.png"
              alt="UrbanBetter Cityzens"
              width={988}
              height={414}
              className="h-auto w-36"
            />
          </div>
          <a
            href={URBANBETTER_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="w-fit text-sm font-semibold hover:underline"
          >
            {t('initiative')}
            <span className="sr-only"> {t('newTab')}</span>
          </a>
          <div className="mt-2 flex gap-2.5">
            <a
              href="https://instagram.com"
              aria-label="Instagram"
              className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-[#04121C] transition-colors hover:bg-[#04121C] hover:text-cyan"
            >
              <Instagram size={18} aria-hidden />
            </a>
            <a
              href="https://youtube.com"
              aria-label="YouTube"
              className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-[#04121C] transition-colors hover:bg-[#04121C] hover:text-cyan"
            >
              <Youtube size={18} aria-hidden />
            </a>
          </div>
        </div>

        {FOOTER_COLUMNS.map((col) => (
          <nav key={col.key} aria-label={t(col.key)} className="flex flex-col gap-3 text-[15px]">
            <p className="font-mono text-xs font-bold uppercase tracking-eyebrow">{t(col.key)}</p>
            {col.links.map((l) =>
              l.external ? (
                <a
                  key={l.key}
                  href={l.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex w-fit items-center gap-1 hover:underline"
                >
                  {t(`links.${l.key}`)}
                  <ArrowUpRight size={15} strokeWidth={2.5} aria-hidden />
                  <span className="sr-only">{t('newTab')}</span>
                </a>
              ) : (
                <Link key={l.key} href={l.href} className="w-fit hover:underline">
                  {t(`links.${l.key}`)}
                </Link>
              ),
            )}
          </nav>
        ))}

        <div className="col-span-2 flex flex-col gap-3 md:col-span-4 lg:col-span-1">
          <p className="text-xl font-extrabold leading-tight md:text-2xl">
            {t('inbox')}
          </p>
          <form className="mt-2 flex gap-2">
            <label htmlFor="footer-email" className="sr-only">
              {t('emailLabel')}
            </label>
            <input
              id="footer-email"
              type="email"
              required
              placeholder={t('emailPlaceholder')}
              className="min-h-12 min-w-0 flex-1 rounded-full border-2 border-[#04121C] bg-white px-5 text-[15px] text-[#04121C] placeholder:text-[#04121C]/50"
            />
            <button
              type="submit"
              className="min-h-12 rounded-full bg-orange px-6 text-[15px] font-extrabold text-[#1A0A02] transition-colors hover:bg-orange-600"
            >
              {t('signUp')}
            </button>
          </form>
        </div>
      </div>

      <p className="mx-auto mt-14 max-w-7xl border-t border-[#04121C]/25 pt-5 text-[13px]">
        {t('copyright', {year: new Date().getFullYear()})}
      </p>
    </footer>
  );
}
