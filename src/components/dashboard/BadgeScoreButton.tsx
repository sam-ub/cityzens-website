'use client';

import {useEffect, useId, useRef, useState} from 'react';
import {Award} from 'lucide-react';
import {useTranslations} from 'next-intl';
import {BADGE_TIERS, POINT_WEIGHTS, badgeForPoints, scorePoints} from '@/data/dashboard';
import {useDashboardStore} from '@/lib/dashboard-store';

export function BadgeScoreButton() {
  const t = useTranslations('Dashboard');
  const {state} = useDashboardStore();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  const counts = {
    tutorials: state.completedTrainingItems.length || state.completedModules.length,
    runsAttended: 2 + state.joinedRuns.length,
    blogs: state.blogsCreated,
    invites: state.invites.length,
    runsCreated: state.runsCreated,
  };
  const points = scorePoints(counts);
  const badge = badgeForPoints(points);
  const nextTier = BADGE_TIERS.find((tier) => tier.minPoints > points);
  const toNext = nextTier ? nextTier.minPoints - points : 0;

  useEffect(() => {
    if (!open) return;

    function onPointerDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        className="relative rounded-full border border-navy/10 p-2 text-navy transition hover:border-orange/30 hover:bg-orange-50 hover:text-orange"
        aria-label={t('badges.title')}
        aria-expanded={open}
        aria-controls={panelId}
        title={t('badges.title')}
      >
        <Award size={18} />
        <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-cyan px-1 text-center text-[9px] font-semibold text-white">
          {points}
        </span>
      </button>

      {open ? (
        <div
          id={panelId}
          role="tooltip"
          className="fixed inset-x-4 top-20 z-40 rounded-2xl border border-navy/10 bg-white p-4 shadow-lg sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-72"
        >
          <p className="text-[10px] font-semibold uppercase tracking-eyebrow text-orange">{t('badges.title')}</p>
          <p className="mt-2 text-lg font-semibold text-navy">{t(`badges.tiers.${badge}`)}</p>
          <p className="mt-1 text-sm text-navy/60">{t('badges.score', {points})}</p>
          <p className="mt-1 text-xs text-navy/50">
            {nextTier
              ? t('badges.next', {tier: t(`badges.tiers.${nextTier.id}`), points: toNext})
              : t('badges.max')}
          </p>

          <div className="mt-4 space-y-2 border-t border-navy/10 pt-3 text-xs">
            <p className="font-semibold text-navy">{t('badges.breakdown')}</p>
            <div className="flex justify-between text-navy/65">
              <span>{t('badges.tutorials')}</span>
              <span>+{POINT_WEIGHTS.tutorial} · {counts.tutorials}</span>
            </div>
            <div className="flex justify-between text-navy/65">
              <span>{t('badges.runs')}</span>
              <span>+{POINT_WEIGHTS.runAttended} · {counts.runsAttended}</span>
            </div>
            <div className="flex justify-between text-navy/65">
              <span>{t('badges.blogs')}</span>
              <span>+{POINT_WEIGHTS.blog} · {counts.blogs}</span>
            </div>
            <div className="flex justify-between text-navy/65">
              <span>{t('badges.invites')}</span>
              <span>+{POINT_WEIGHTS.invite} · {counts.invites}</span>
            </div>
            <div className="flex justify-between text-navy/65">
              <span>{t('badges.created')}</span>
              <span>+{POINT_WEIGHTS.runCreated} · {counts.runsCreated}</span>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
