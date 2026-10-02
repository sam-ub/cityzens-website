'use client';

import {Link} from '@/i18n/navigation';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { reveal } from '@/lib/motion';
import type { ReactNode } from 'react';

/* ─────────────────────────  Button  ───────────────────────── */

type ButtonVariant =
  | 'primary'
  | 'ghost-light'
  | 'ghost-dark'
  | 'on-orange'
  | 'on-cyan';

const BUTTON_STYLES: Record<ButtonVariant, string> = {
  primary: 'bg-orange text-white hover:bg-orange-600',
  'ghost-light': 'border border-white/40 text-white hover:bg-white/10',
  'ghost-dark': 'border border-navy/25 text-navy hover:bg-navy/5',
  'on-orange': 'bg-white text-orange-800 hover:bg-orange-50',
  'on-cyan': 'bg-white text-cyan-700 hover:bg-cyan-50',
};

export function Button({
  href,
  variant = 'primary',
  children,
  className,
}: {
  href: string;
  variant?: ButtonVariant;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        'inline-flex items-center justify-center rounded-full px-6 py-3',
        'text-sm font-medium transition-colors duration-200',
        BUTTON_STYLES[variant],
        className,
      )}
    >
      {children}
    </Link>
  );
}

/* ─────────────────────────  Eyebrow  ───────────────────────── */

export function Eyebrow({
  children,
  tone = 'cyan',
  className,
}: {
  children: ReactNode;
  tone?: 'cyan' | 'cyan-dark' | 'orange' | 'orange-dark' | 'white';
  className?: string;
}) {
  const tones = {
    cyan: 'text-cyan',
    'cyan-dark': 'text-cyan-700',
    orange: 'text-orange',
    'orange-dark': 'text-orange-800',
    white: 'text-white/80',
  };
  return <p className={cn('eyebrow', tones[tone], className)}>{children}</p>;
}

/* ─────────────────────────  Section  ───────────────────────── */

export function Section({
  id,
  tone = 'light',
  className,
  animate = true,
  children,
}: {
  id?: string;
  tone?:
    | 'light'
    | 'cyan'
    | 'cyan-soft'
    | 'navy'
    | 'navy-deep'
    | 'orange'
    | 'cream';
  className?: string;
  /** Fade/slide-in on scroll. Off for hero / reach / banner-style bands. */
  animate?: boolean;
  children: ReactNode;
}) {
  const tones = {
    light: 'bg-white text-navy',
    // The brand blue band. Carries the public site's coloured sections.
    cyan: 'bg-cyan text-white',
    'cyan-soft': 'bg-cyan-50 text-navy',
    navy: 'bg-navy text-white',
    'navy-deep': 'bg-navy-800 text-white',
    orange: 'bg-orange text-white',
    cream: 'bg-orange-50 text-navy',
  };
  return (
    <section
      id={id}
      className={cn('px-6 py-20 md:px-12 lg:px-20', tones[tone], className)}
    >
      {animate ? (
        <motion.div {...reveal} className="mx-auto max-w-6xl">
          {children}
        </motion.div>
      ) : (
        <div className="mx-auto max-w-6xl">{children}</div>
      )}
    </section>
  );
}

/* ─────────────────────────  Stat  ───────────────────────── */

export function Stat({
  value,
  label,
  tone = 'orange',
}: {
  value: string;
  label: string;
  tone?: 'orange' | 'cyan';
}) {
  return (
    <div className="text-center">
      <p
        className={cn(
          'text-3xl font-medium md:text-4xl',
          tone === 'orange' ? 'text-orange' : 'text-cyan-600',
        )}
      >
        {value}
      </p>
      <p className="mt-1 text-xs text-navy/60">{label}</p>
    </div>
  );
}
