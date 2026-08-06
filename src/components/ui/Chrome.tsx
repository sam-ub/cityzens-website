'use client';

import { useEffect, useRef, useState } from 'react';
import {useLocale, useTranslations} from 'next-intl';
import Image from 'next/image';
import { ChevronDown, Instagram, Youtube, Menu, X } from 'lucide-react';
import {Link, usePathname, useRouter} from '@/i18n/navigation';
import type {Locale} from '@/i18n/routing';
import { hubsAlphabetical, hubSlug } from '@/data/hubs';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui';

const NAV_LINKS = [
  { href: '/our_programs', key: 'programs' },
  { href: '/#impact', key: 'impact' },
  { href: '/#about', key: 'about' },
  { href: '/data', key: 'dataPortal' },
  { href: null, key: 'forum' },
  { href: null, key: 'knowledgeHub' },
  { href: '/register?intent=host', key: 'hostHub' },
] as const;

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
            ? 'border border-white/30 bg-navy text-white'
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
        className="inline-flex items-center gap-1 text-sm text-ink-soft transition-colors hover:text-white"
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
          className="absolute left-0 top-full z-50 mt-3 max-h-80 w-56 overflow-y-auto rounded-xl border border-white/10 bg-navy py-2 shadow-xl"
        >
          <Link
            href="/hubs"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onNavigate?.();
            }}
            className="block px-4 py-2 text-sm font-medium text-orange hover:bg-white/5"
          >
            {t('allHubs')}
          </Link>
          <div className="my-1 border-t border-white/10" />
          {hubsAlphabetical.map((hub) => (
            <Link
              key={hub.id}
              href={`/hubs/${hubSlug(hub.id)}`}
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onNavigate?.();
              }}
              className="block px-4 py-2 text-sm text-ink-soft transition-colors hover:bg-white/5 hover:text-white"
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
        solid || open ? 'bg-navy/95 backdrop-blur' : 'bg-transparent',
      )}
    >
      <nav className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-4 md:px-8 lg:px-12">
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
                  className="whitespace-nowrap text-sm text-ink-soft transition-colors hover:text-white"
                >
                  {t(link.key)}
                </Link>
              ) : (
                <span className="cursor-default whitespace-nowrap text-sm text-ink-soft">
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
          <Link href="/login" className="whitespace-nowrap text-sm text-ink-soft hover:text-white">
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
        <div className="max-h-[80vh] overflow-y-auto border-t border-navy-600 bg-navy px-6 py-6 lg:hidden">
          <ul className="space-y-1">
            <li>
              <button
                type="button"
                onClick={() => setHubsOpen((value) => !value)}
                className="flex w-full items-center justify-between py-2 text-base text-ink-soft"
              >
                {t('hubs')}
                <ChevronDown
                  size={16}
                  className={cn('transition-transform', hubsOpen && 'rotate-180')}
                />
              </button>
              {hubsOpen ? (
                <ul className="mb-2 space-y-1 border-l border-white/10 pl-4">
                  <li>
                    <Link
                      href="/hubs"
                      onClick={() => setOpen(false)}
                      className="block py-1.5 text-sm font-medium text-orange"
                    >
                      {t('allHubs')}
                    </Link>
                  </li>
                  {hubsAlphabetical.map((hub) => (
                    <li key={hub.id}>
                      <Link
                        href={`/hubs/${hubSlug(hub.id)}`}
                        onClick={() => setOpen(false)}
                        className="block py-1.5 text-sm text-ink-soft"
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
                    className="block py-2 text-base text-ink-soft"
                  >
                    {t(link.key)}
                  </Link>
                ) : (
                  <span className="block py-2 text-base text-ink-soft">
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

export function Footer() {
  const t = useTranslations('Footer');

  return (
    <footer className="bg-navy px-6 py-12 md:px-12 lg:px-20">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 md:flex-row md:items-start md:justify-between">
        <div>
          <Image
            src="/logos/cityzens_logo.png"
            alt="UrbanBetter Cityzens"
            width={988}
            height={414}
            className="h-auto w-36"
          />
          <p className="mt-1 text-xs text-ink-dim">{t('initiative')}</p>
        </div>

        <div className="max-w-sm">
          <p className="text-sm text-ink-soft">
            {t('inbox')}
          </p>
          <form className="mt-3 flex gap-2">
            <input
              type="email"
              required
              placeholder={t('emailPlaceholder')}
              className="min-w-0 flex-1 rounded-full border border-navy-600 bg-navy-800 px-4 py-2 text-sm text-white placeholder:text-ink-dim"
            />
            <button
              type="submit"
              className="rounded-full bg-orange px-5 py-2 text-sm font-medium text-white"
            >
              {t('signUp')}
            </button>
          </form>
        </div>

        <div className="flex gap-4 text-ink-muted">
          <a href="https://instagram.com" aria-label="Instagram">
            <Instagram size={18} />
          </a>
          <a href="https://youtube.com" aria-label="YouTube">
            <Youtube size={18} />
          </a>
        </div>
      </div>

      <p className="mx-auto mt-10 max-w-6xl text-[11px] text-ink-dim">
        {t('copyright', {year: new Date().getFullYear()})}
      </p>
    </footer>
  );
}
